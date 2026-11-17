/**
 * The quiet ambient bed (themed-audio requirement 5, design section 5). On by default (decision D35); the
 * engine starts it only when the player turns Music on and sound is not muted.
 *
 * Scheduling: a 25 ms interval looks 120 ms ahead on the audio clock and schedules the next beats with
 * `start(when)`, so timing stays exact even when the main thread is busy (no chain of timeouts). The only
 * timer is that interval; it is cleared on stop.
 *
 * Each theme has its own sub-bus under the engine's ambience bus. On a theme change the old sub-bus ramps to
 * 0 over 600 ms while the new one ramps up, and the new loop starts at its first beat.
 */
import { EXP_FLOOR } from './recipes';
import type { AmbienceHost, AmbiencePlayer } from './engine';
import type { BufferLike, GainLike, NodeLike, ParamLike, SourceLike } from './engineTypes';
import { BUBBLE_GAIN, MELODIES, loopSteps, midiToHz, notesAt, secondsPerStep } from './melody';
import type { Melody } from './melody';
import type { ThemeId } from '../ui/theme/themes';

export const LOOKAHEAD_S = 0.12;
export const TICK_MS = 25;
export const CROSSFADE_S = 0.6;
const STOP_FADE_S = 0.05;
/** A short wait before the first beat, so the start is not cut off. */
const START_OFFSET_S = 0.05;

export interface IntervalTimers {
  setInterval(callback: () => void, ms: number): unknown;
  clearInterval(handle: unknown): void;
}

const browserTimers: IntervalTimers = {
  setInterval: (callback, ms) => globalThis.setInterval(callback, ms),
  clearInterval: (handle) => globalThis.clearInterval(handle as ReturnType<typeof setInterval>),
};

interface Layer {
  readonly theme: ThemeId;
  readonly melody: Melody;
  readonly bus: GainLike;
  readonly bed: SourceLike;
  readonly bedNodes: NodeLike[];
  nextStep: number;
  nextTime: number;
  retired: boolean;
}

interface Note {
  readonly source: SourceLike;
  readonly nodes: NodeLike[];
}

const ramp = (param: ParamLike, value: number, at: number, seconds: number): void => {
  param.cancelScheduledValues(at);
  param.setValueAtTime(param.value, at);
  param.linearRampToValueAtTime(value, at + seconds);
};

export interface AmbienceDiagnostics {
  readonly running: boolean;
  readonly theme: ThemeId | null;
  readonly layers: number;
  readonly notes: number;
  readonly timerActive: boolean;
}

export type DiagnosableAmbience = AmbiencePlayer & { diagnostics(): AmbienceDiagnostics };

/** Builds the ambience for an engine. `timers` is injectable so tests can count and drive the interval. */
export const createAmbienceWith =
  (timers: IntervalTimers = browserTimers) =>
  (host: AmbienceHost): DiagnosableAmbience => {
    const { ctx, rng } = host;
    let noise: BufferLike | null = null;
    let current: Layer | null = null;
    const layers = new Set<Layer>();
    const notes = new Set<Note>();
    let timer: unknown = null;
    let timerActive = false;

    const noiseBuffer = (): BufferLike => {
      if (noise) return noise;
      const length = Math.floor(ctx.sampleRate * 2);
      noise = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = rng() * 2 - 1;
      return noise;
    };

    const freeLayer = (layer: Layer): void => {
      for (const node of layer.bedNodes) node.disconnect();
      layer.bus.disconnect();
      layers.delete(layer);
    };

    /** Fades a layer out and stops its bed; the nodes are freed when the bed reports `ended`. */
    const retire = (layer: Layer, seconds: number): void => {
      if (layer.retired) return;
      layer.retired = true;
      const now = ctx.currentTime;
      ramp(layer.bus.gain, 0, now, seconds);
      try {
        layer.bed.stop(now + seconds + 0.02);
      } catch {
        freeLayer(layer);
      }
    };

    const startLayer = (theme: ThemeId, fadeIn: number): Layer => {
      const melody = MELODIES[theme];
      const now = ctx.currentTime;
      const bus = ctx.createGain();
      bus.gain.value = 0;
      bus.connect(host.bus);
      ramp(bus.gain, 1, now, fadeIn);

      const bed = ctx.createBufferSource();
      bed.buffer = noiseBuffer();
      bed.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = melody.bed.type;
      filter.frequency.value = melody.bed.freq;
      filter.Q.value = melody.bed.q;
      const bedGain = ctx.createGain();
      bedGain.gain.value = melody.bed.gain;
      bed.connect(filter);
      filter.connect(bedGain);
      bedGain.connect(bus);
      const layer: Layer = {
        theme,
        melody,
        bus,
        bed,
        bedNodes: [bed, filter, bedGain],
        nextStep: 0,
        nextTime: now + START_OFFSET_S,
        retired: false,
      };
      bed.onended = () => freeLayer(layer);
      bed.start(now, rng());
      layers.add(layer);
      return layer;
    };

    const playTone = (layer: Layer, wave: OscillatorType, hz: number, at: number, len: number, gain: number, to?: number): void => {
      const osc = ctx.createOscillator();
      osc.type = wave;
      osc.frequency.setValueAtTime(hz, at);
      if (to !== undefined) osc.frequency.exponentialRampToValueAtTime(to, at + len);
      const amp = ctx.createGain();
      amp.gain.value = 0;
      amp.gain.setValueAtTime(EXP_FLOOR, at);
      amp.gain.exponentialRampToValueAtTime(gain, at + Math.min(0.02, len / 4));
      amp.gain.exponentialRampToValueAtTime(EXP_FLOOR, at + len);
      osc.connect(amp);
      amp.connect(layer.bus);
      const note: Note = { source: osc, nodes: [osc, amp] };
      osc.onended = () => {
        for (const node of note.nodes) node.disconnect();
        notes.delete(note);
      };
      notes.add(note);
      osc.start(at);
      osc.stop(at + len + 0.02);
    };

    const scheduleStep = (layer: Layer, step: number, at: number): void => {
      const { melody } = layer;
      const beat = secondsPerStep(melody);
      for (const note of notesAt(melody, step)) {
        // A music box / marimba rings out shorter than the written length.
        playTone(layer, melody.wave, midiToHz(note.midi), at, Math.min(note.len * beat * 0.9, 2.5), note.gain);
      }
      if (melody.bubbleChance > 0 && rng() < melody.bubbleChance) {
        const offset = rng() * beat * 0.5;
        playTone(layer, 'sine', 380 + rng() * 120, at + offset, 0.06, BUBBLE_GAIN, 1100 + rng() * 300);
      }
    };

    const tick = (): void => {
      const layer = current;
      if (!layer) return;
      const horizon = ctx.currentTime + LOOKAHEAD_S;
      // A long pause of the clock (tab hidden) must not burst out every missed beat: skip ahead instead.
      if (layer.nextTime < ctx.currentTime - 0.5) layer.nextTime = ctx.currentTime + START_OFFSET_S;
      while (layer.nextTime < horizon) {
        scheduleStep(layer, layer.nextStep, layer.nextTime);
        layer.nextTime += secondsPerStep(layer.melody);
        layer.nextStep = (layer.nextStep + 1) % loopSteps(layer.melody);
      }
    };

    const startTimer = (): void => {
      if (timerActive) return;
      timer = timers.setInterval(tick, TICK_MS);
      timerActive = true;
    };

    const stopTimer = (): void => {
      if (!timerActive) return;
      timers.clearInterval(timer);
      timer = null;
      timerActive = false;
    };

    const crossfadeTo = (theme: ThemeId): void => {
      if (!current || current.theme === theme) return;
      retire(current, CROSSFADE_S);
      current = startLayer(theme, CROSSFADE_S);
      tick();
    };

    return {
      start(theme) {
        if (current) {
          crossfadeTo(theme);
          return;
        }
        current = startLayer(theme, CROSSFADE_S);
        tick();
        startTimer();
      },

      setTheme: crossfadeTo,

      stop() {
        stopTimer();
        const now = ctx.currentTime;
        if (current) retire(current, STOP_FADE_S);
        current = null;
        for (const layer of layers) retire(layer, STOP_FADE_S);
        for (const note of notes) {
          try {
            note.source.stop(now + STOP_FADE_S);
          } catch {
            // Already stopped.
          }
        }
      },

      diagnostics() {
        return { running: current !== null, theme: current?.theme ?? null, layers: layers.size, notes: notes.size, timerActive };
      },
    };
  };

export const createAmbience = createAmbienceWith();
