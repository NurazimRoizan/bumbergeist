/**
 * The audio engine (themed-audio design section 4): turns catalog recipes into Web Audio nodes.
 *
 *   voices -> sfx bus -> compressor -> master -> destination
 *   ambience -> ambience bus ------------^
 *
 * Nothing happens before `unlock()` (called from a user gesture): `play` is a silent no-op with no queue. When
 * Web Audio is missing or the context cannot be created, the engine stays silent for good. Each played cue is
 * one "voice" for the limiter (cap 12, steal oldest of the same cue, per-cue gap); its nodes are disconnected
 * when the last of its sources ends. Hidden tab suspends the context; showing it again resumes it unless muted.
 */
import type { ThemeId } from '../ui/theme/themes';
import { DEFAULT_THEME_ID } from '../ui/theme/themes';
import { getRecipe } from './catalog';
import type { CueName } from './catalog';
import type {
  AudioContextLike,
  AudioEngine,
  BufferLike,
  GainLike,
  NodeLike,
  ParamLike,
  PlayOptions,
  SourceLike,
  VisibilitySource,
} from './engineTypes';
import { DEFAULT_GAP_MS, EXP_FLOOR, voiceEnd } from './recipes';
import type { Envelope, Recipe, Voice } from './recipes';
import { createVoiceLimiter } from './voiceLimiter';

export const MAX_VOICES = 12;
/** +-3 % pitch (requirement 2.8). */
export const PITCH_VARIATION = 0.06;
export const DEFAULT_MASTER_GAIN = 0.5;
/** How fast mute, steal and cancel fade a sound out, in seconds (short enough to feel instant, long enough not to click). */
export const FADE_S = 0.015;
const DUCK_LEVEL = 0.5; // about -6 dB
const DUCK_ATTACK_S = 0.04;
const DUCK_RELEASE_S = 0.4;

/** What the ambience module plugs into (task 5.2). The engine owns the bus; the ambience owns its notes. */
export interface AmbienceHost {
  readonly ctx: AudioContextLike;
  readonly bus: GainLike;
  readonly rng: () => number;
}

export interface AmbiencePlayer {
  start(theme: ThemeId): void;
  setTheme(theme: ThemeId): void;
  stop(): void;
}

export interface EngineOptions {
  /** Returns a new context, or null when Web Audio is not available. Called at most once, on the first unlock. */
  readonly createContext?: () => AudioContextLike | null;
  readonly rng?: () => number;
  readonly visibility?: VisibilitySource | null;
  readonly theme?: ThemeId;
  readonly createAmbience?: (host: AmbienceHost) => AmbiencePlayer;
}

/** Diagnostics for tests and the browser console. */
export interface EngineStats {
  readonly unlocked: boolean;
  readonly available: boolean;
  readonly voices: number;
  /** Nodes that belong to voices and are still connected (0 when everything has ended). */
  readonly voiceNodes: number;
  readonly contextState: AudioContextState | 'none';
}

export interface DebugEngine extends AudioEngine {
  stats(): EngineStats;
}

type WindowWithAudio = { AudioContext?: new () => AudioContext; webkitAudioContext?: new () => AudioContext };

/** The browser's context (with Safari's prefixed fallback), or null. The return type checks that a real one fits. */
export const createBrowserContext = (): AudioContextLike | null => {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as WindowWithAudio;
  const Ctor = w.AudioContext ?? w.webkitAudioContext;
  if (!Ctor) return null;
  try {
    const ctx: AudioContextLike = new Ctor();
    return ctx;
  } catch {
    return null;
  }
};

export const documentVisibility = (): VisibilitySource | null => {
  if (typeof document === 'undefined') return null;
  return {
    isHidden: () => document.visibilityState === 'hidden',
    subscribe(listener) {
      document.addEventListener('visibilitychange', listener);
      return () => document.removeEventListener('visibilitychange', listener);
    },
  };
};

/** Writes an envelope onto a parameter, starting at `start` (seconds, context time), with every value times `scale`. */
export const applyEnvelope = (param: ParamLike, envelope: Envelope, start: number, scale = 1): void => {
  const [first, ...rest] = envelope.points;
  if (!first) return;
  const exp = envelope.curve === 'exp';
  const value = (v: number): number => (exp ? Math.max(EXP_FLOOR, v * scale) : v * scale);
  param.setValueAtTime(value(first.v), start + first.t);
  for (const point of rest) {
    if (exp) param.exponentialRampToValueAtTime(value(point.v), start + point.t);
    else param.linearRampToValueAtTime(value(point.v), start + point.t);
  }
};

interface Playing {
  readonly id: number;
  readonly cue: CueName;
  readonly sources: SourceLike[];
  readonly nodes: NodeLike[];
  readonly gains: GainLike[];
  remaining: number;
  done: boolean;
}

const NOISE_SECONDS = 1;

export const createAudioEngine = (options: EngineOptions = {}): DebugEngine => {
  const createContext = options.createContext ?? createBrowserContext;
  const rng = options.rng ?? Math.random;
  const visibility = options.visibility === undefined ? documentVisibility() : options.visibility;

  let theme: ThemeId = options.theme ?? DEFAULT_THEME_ID;
  let muted = false;
  let volume = DEFAULT_MASTER_GAIN;
  let ambienceOn = false;
  let disposed = false;
  /** False once creating a context failed: silence for the rest of the session. */
  let available = true;

  let ctx: AudioContextLike | null = null;
  let master: GainLike | null = null;
  let sfx: GainLike | null = null;
  let ambienceBus: GainLike | null = null;
  let compressorNode: NodeLike | null = null;
  let noise: BufferLike | null = null;
  let ambience: AmbiencePlayer | null = null;

  const limiter = createVoiceLimiter({ maxVoices: MAX_VOICES, defaultGapMs: DEFAULT_GAP_MS });
  const playing = new Map<number, Playing>();
  let nextId = 1;

  const hidden = (): boolean => visibility?.isHidden() ?? false;
  const masterLevel = (): number => (muted ? 0 : volume);

  /** Moves a parameter to `value` over `seconds` from now, starting from wherever it is. */
  const rampTo = (param: ParamLike, value: number, seconds: number): void => {
    if (!ctx) return;
    const now = ctx.currentTime;
    param.cancelScheduledValues(now);
    param.setValueAtTime(param.value, now);
    param.linearRampToValueAtTime(value, now + seconds);
  };

  const build = (context: AudioContextLike): void => {
    master = context.createGain();
    master.gain.value = masterLevel();
    const compressor = context.createDynamicsCompressor();
    compressor.threshold.value = -18;
    compressor.knee.value = 6;
    compressor.ratio.value = 8;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.12;
    sfx = context.createGain();
    ambienceBus = context.createGain();
    sfx.connect(compressor);
    compressor.connect(master);
    compressorNode = compressor;
    ambienceBus.connect(master);
    master.connect(context.destination);

    const length = Math.floor(context.sampleRate * NOISE_SECONDS);
    noise = context.createBuffer(1, length, context.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = rng() * 2 - 1;

    if (options.createAmbience) ambience = options.createAmbience({ ctx: context, bus: ambienceBus, rng });
  };

  const resumeIfAllowed = (): void => {
    if (!ctx || muted || hidden() || ctx.state === 'closed') return;
    if (ctx.state !== 'running') void ctx.resume().catch(() => undefined);
  };

  const ambienceShouldRun = (): boolean => ambienceOn && !muted && !disposed && !hidden();

  const syncAmbience = (): void => {
    if (!ambience) return;
    if (ambienceShouldRun()) ambience.start(theme);
    else ambience.stop();
  };

  const finish = (voice: Playing): void => {
    if (voice.done) return;
    voice.done = true;
    for (const node of voice.nodes) node.disconnect();
    playing.delete(voice.id);
    limiter.release(voice.id);
  };

  /** Fades a voice out fast and stops its sources; the nodes are freed when they report `ended`. */
  const silence = (voice: Playing): void => {
    if (!ctx || voice.done) return;
    const end = ctx.currentTime + FADE_S;
    for (const gain of voice.gains) rampTo(gain.gain, 0, FADE_S);
    for (const source of voice.sources) {
      try {
        source.stop(end);
      } catch {
        // Already stopped; nothing to do.
      }
    }
  };

  const duck = (at: number): void => {
    if (!ambienceBus) return;
    const param = ambienceBus.gain;
    param.cancelScheduledValues(at);
    param.setValueAtTime(param.value, at);
    param.linearRampToValueAtTime(DUCK_LEVEL, at + DUCK_ATTACK_S);
    param.linearRampToValueAtTime(1, at + DUCK_ATTACK_S + DUCK_RELEASE_S);
  };

  const buildVoice = (context: AudioContextLike, voice: Voice, start: number, pitch: number, out: Playing): void => {
    const target = sfx;
    if (!target) return;
    let source: SourceLike;
    if (voice.wave === 'noise') {
      const node = context.createBufferSource();
      node.buffer = noise;
      node.loop = true;
      source = node;
    } else {
      const node = context.createOscillator();
      node.type = voice.wave;
      applyEnvelope(node.frequency, voice.freq, start, pitch);
      if (voice.detune !== undefined) node.detune.value = voice.detune;
      source = node;
    }
    const gain = context.createGain();
    gain.gain.value = 0;
    applyEnvelope(gain.gain, voice.gain, start);

    let last: NodeLike = source;
    out.nodes.push(source);
    if (voice.filter) {
      const filter = context.createBiquadFilter();
      filter.type = voice.filter.type;
      filter.Q.value = voice.filter.q;
      applyEnvelope(filter.frequency, voice.filter.freq, start);
      last.connect(filter);
      last = filter;
      out.nodes.push(filter);
    }
    last.connect(gain);
    gain.connect(target);
    out.nodes.push(gain);
    out.gains.push(gain);

    source.onended = () => {
      out.remaining -= 1;
      if (out.remaining <= 0) finish(out);
    };
    out.sources.push(source);
    out.remaining += 1;
    // A noise voice starts at a random point of the shared buffer, so repeats do not sound identical.
    if (voice.wave === 'noise') source.start(start, rng() * NOISE_SECONDS * 0.5);
    else source.start(start);
    source.stop(start + voiceEnd(voice) - voice.delay + 0.01);
  };

  const playRecipe = (cue: CueName, recipe: Recipe, opts: PlayOptions): void => {
    const context = ctx;
    if (!context) return;
    const delayS = Math.max(0, opts.delayMs ?? 0) / 1000;
    const start = context.currentTime + delayS;
    const verdict = limiter.accept(cue, start * 1000, recipe.minGapMs);
    if (!verdict.ok) return;
    if (verdict.steal !== undefined) {
      const victim = playing.get(verdict.steal);
      if (victim) silence(victim);
      limiter.release(verdict.steal);
    }

    const voice: Playing = { id: nextId, cue, sources: [], nodes: [], gains: [], remaining: 0, done: false };
    nextId += 1;
    const pitch = 1 + (rng() - 0.5) * PITCH_VARIATION;
    for (const part of recipe.voices) buildVoice(context, part, start + part.delay, pitch, voice);
    playing.set(voice.id, voice);
    limiter.register(voice.id, cue);
    if (opts.important || recipe.important) duck(start);
  };

  const onVisibility = (): void => {
    if (!ctx) return;
    if (hidden()) {
      // The ambience stops cleanly (its timer too) and restarts from the first beat on return (requirement 5.5).
      ambience?.stop();
      if (ctx.state === 'running') void ctx.suspend().catch(() => undefined);
    } else {
      resumeIfAllowed();
      syncAmbience();
    }
  };
  const unsubscribeVisibility = visibility?.subscribe(onVisibility) ?? null;

  const stopEffects = (): void => {
    for (const voice of [...playing.values()]) silence(voice);
  };

  const engine: DebugEngine = {
    unlock() {
      if (disposed || !available) return;
      if (!ctx) {
        const context = createContext();
        if (!context) {
          available = false;
          return;
        }
        ctx = context;
        build(context);
        syncAmbience();
      }
      resumeIfAllowed();
    },

    play(cue, opts = {}) {
      if (disposed || !ctx || muted || hidden() || ctx.state === 'closed') return;
      playRecipe(cue, getRecipe(cue, theme), opts);
    },

    setMuted(next) {
      if (next === muted) return;
      muted = next;
      if (master) rampTo(master.gain, masterLevel(), FADE_S);
      if (muted) stopEffects();
      syncAmbience();
      if (!muted) resumeIfAllowed();
    },

    setVolume(next) {
      volume = Math.min(1, Math.max(0, Number.isFinite(next) ? next : DEFAULT_MASTER_GAIN));
      if (master) rampTo(master.gain, masterLevel(), FADE_S * 2);
    },

    setTheme(id) {
      if (id === theme) return;
      theme = id;
      if (ambience && ambienceShouldRun()) ambience.setTheme(id);
    },

    setAmbience(on) {
      if (on === ambienceOn) return;
      ambienceOn = on;
      syncAmbience();
    },

    cancelPending() {
      stopEffects();
    },

    stopAll() {
      stopEffects();
      ambience?.stop();
    },

    dispose() {
      if (disposed) return;
      disposed = true;
      unsubscribeVisibility?.();
      ambience?.stop();
      for (const voice of [...playing.values()]) finish(voice);
      limiter.clear();
      master?.disconnect();
      sfx?.disconnect();
      compressorNode?.disconnect();
      ambienceBus?.disconnect();
      if (ctx && ctx.state !== 'closed') void ctx.close().catch(() => undefined);
      ctx = null;
      ambience = null;
    },

    stats() {
      let voiceNodes = 0;
      for (const voice of playing.values()) voiceNodes += voice.nodes.length;
      return {
        unlocked: ctx !== null,
        available,
        voices: limiter.count,
        voiceNodes,
        contextState: ctx?.state ?? 'none',
      };
    },
  };
  return engine;
};

/** An engine that does nothing: for environments without Web Audio, and as the default in tests. */
export const createSilentEngine = (): DebugEngine => ({
  unlock: () => undefined,
  play: () => undefined,
  setMuted: () => undefined,
  setVolume: () => undefined,
  setTheme: () => undefined,
  setAmbience: () => undefined,
  cancelPending: () => undefined,
  stopAll: () => undefined,
  dispose: () => undefined,
  stats: () => ({ unlocked: false, available: false, voices: 0, voiceNodes: 0, contextState: 'none' }),
});
