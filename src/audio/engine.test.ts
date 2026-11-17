import { describe, expect, it } from 'vitest';
import { getRecipe } from './catalog';
import { DEFAULT_MASTER_GAIN, MAX_VOICES, applyEnvelope, createAudioEngine, createSilentEngine } from './engine';
import type { AmbiencePlayer, EngineOptions } from './engine';
import { env } from './recipes';
import { FakeGain, FakeOscillator, FakeParam, fakeAudio, fakeVisibility, seeded } from './test-utils';
import type { ThemeId } from '../ui/theme/themes';

const setup = (over: EngineOptions = {}) => {
  const audio = fakeAudio();
  const visibility = fakeVisibility();
  const engine = createAudioEngine({ createContext: audio.createContext, rng: seeded(7), visibility, ...over });
  return { ...audio, visibility, engine };
};

/** The master gain is the gain node connected to the destination. */
const masterOf = (ctx: ReturnType<typeof fakeAudio>['ctx']): FakeGain => {
  const master = ctx.nodes.find((n): n is FakeGain => n instanceof FakeGain && n.outputs.includes(ctx.destination));
  if (!master) throw new Error('no master');
  return master;
};

describe('before unlock (requirement 1.1)', () => {
  it('creates no context and plays nothing, without errors', () => {
    const { engine, created, ctx } = setup();
    engine.play('uiTap');
    engine.setMuted(true);
    engine.setVolume(0.2);
    engine.cancelPending();
    expect(created()).toBe(0);
    expect(ctx.nodes).toHaveLength(0);
    expect(engine.stats().unlocked).toBe(false);
  });

  it('does not queue: a cue played before unlock never sounds afterwards', () => {
    const { engine, ctx } = setup();
    engine.play('uiTap');
    engine.unlock();
    expect(ctx.sources()).toHaveLength(0);
  });
});

describe('unlock', () => {
  it('creates the context once, builds the graph and resumes it', () => {
    const { engine, created, ctx } = setup();
    engine.unlock();
    engine.unlock();
    expect(created()).toBe(1);
    expect(ctx.state).toBe('running');
    expect(masterOf(ctx).gain.value).toBe(DEFAULT_MASTER_GAIN);
    // master + sfx + ambience bus + compressor
    expect(ctx.nodes.map((n) => n.kind).sort()).toEqual(['compressor', 'gain', 'gain', 'gain']);
  });

  it('resumes again on a later gesture when the browser suspended it', async () => {
    const { engine, ctx } = setup();
    engine.unlock();
    await ctx.suspend();
    engine.unlock();
    expect(ctx.state).toBe('running');
  });

  it('stays silent when Web Audio is not available (requirement 1.8)', () => {
    let calls = 0;
    const engine = createAudioEngine({ createContext: () => ((calls += 1), null), visibility: null });
    engine.unlock();
    engine.unlock();
    engine.play('win');
    expect(calls).toBe(1);
    expect(engine.stats()).toMatchObject({ unlocked: false, available: false, voices: 0 });
  });
});

describe('playing a cue', () => {
  it('builds one source per recipe voice and wires them into the sfx bus', () => {
    const { engine, ctx } = setup();
    engine.unlock();
    engine.play('bonkHit');
    const recipe = getRecipe('bonkHit', 'spooky-dark');
    expect(ctx.sources()).toHaveLength(recipe.voices.length);
    expect(engine.stats().voices).toBe(1);
    for (const source of ctx.sources()) expect(source.startedAt).not.toBeNull();
  });

  it('uses the recipe of the current theme', () => {
    const { engine, ctx } = setup();
    engine.unlock();
    engine.setTheme('bath-light');
    engine.play('uiTap');
    const osc = ctx.sources()[0];
    expect(osc).toBeInstanceOf(FakeOscillator);
    expect((osc as FakeOscillator).type).toBe(getRecipe('uiTap', 'bath-light').voices[0]?.wave);
  });

  it('frees every voice node when the sound ends: the connected-node count returns to the bus count (requirement 1.9)', () => {
    const { engine, ctx } = setup();
    engine.unlock();
    const busNodes = ctx.connectedNodes().length;
    engine.play('win');
    engine.play('bonkHit', { delayMs: 100 });
    engine.play('popOut');
    expect(engine.stats().voiceNodes).toBeGreaterThan(0);
    ctx.advance(3);
    expect(engine.stats()).toMatchObject({ voices: 0, voiceNodes: 0 });
    expect(ctx.connectedNodes()).toHaveLength(busNodes);
  });

  it('frees the nodes of stolen voices too', () => {
    const { engine, ctx } = setup();
    engine.unlock();
    const busNodes = ctx.connectedNodes().length;
    for (let i = 0; i < 30; i += 1) {
      engine.play(i % 2 === 0 ? 'win' : 'lose');
      ctx.advance(0.13);
    }
    ctx.advance(3);
    expect(engine.stats()).toMatchObject({ voices: 0, voiceNodes: 0 });
    expect(ctx.connectedNodes()).toHaveLength(busNodes);
  });

  it('schedules a delayed cue with start(when), not a timer', () => {
    const { engine, ctx } = setup();
    engine.unlock();
    ctx.advance(1);
    engine.play('uiTap', { delayMs: 250 });
    expect(ctx.sources()[0]?.startedAt).toBeCloseTo(1.25);
  });

  it('varies the pitch by at most 3 % and is deterministic with a seeded rng (requirement 2.8)', () => {
    const base = getRecipe('uiTap', 'spooky-dark').voices[0]?.freq.points[0]?.v ?? 0;
    const firstFreqs = (seed: number): number[] => {
      const { engine, ctx } = setup({ rng: seeded(seed) });
      engine.unlock();
      const out: number[] = [];
      for (let i = 0; i < 5; i += 1) {
        engine.play('uiTap');
        ctx.advance(0.2);
      }
      for (const s of ctx.sources()) {
        if (s instanceof FakeOscillator) out.push(s.frequency.events[0]?.value ?? 0);
      }
      return out;
    };
    const a = firstFreqs(3);
    expect(firstFreqs(3)).toEqual(a);
    expect(new Set(a).size).toBeGreaterThan(1);
    for (const f of a) expect(Math.abs(f / base - 1)).toBeLessThanOrEqual(0.03 + 1e-9);
  });
});

describe('limits (requirements 1.5, 1.6, 3.8)', () => {
  it('rate-limits the same cue (40 ms) but not different cues', () => {
    const { engine, ctx } = setup();
    engine.unlock();
    engine.play('uiTap');
    engine.play('uiTap');
    expect(engine.stats().voices).toBe(1);
    engine.play('stickerAdd');
    expect(engine.stats().voices).toBe(2);
    ctx.advance(0.041);
    engine.play('uiTap');
    expect(engine.stats().voices).toBeGreaterThanOrEqual(2);
  });

  it('allows at most one bonkHit per 120 ms', () => {
    const { engine, ctx } = setup();
    engine.unlock();
    let started = 0;
    for (let i = 0; i < 10; i += 1) {
      const before = ctx.sources().length;
      engine.play('bonkHit');
      if (ctx.sources().length > before) started += 1;
      ctx.advance(0.05);
    }
    // 10 tries over 500 ms: plays at 0, 150, 300, 450 ms.
    expect(started).toBe(4);
  });

  it('never runs more than 12 voices, stealing the oldest', () => {
    const { engine, ctx } = setup();
    engine.unlock();
    const cues = ['uiTap', 'stickerAdd', 'stickerRemove', 'stickerDrop', 'undo', 'playStart', 'pause', 'peek', 'peekMiss', 'lock', 'clone', 'shell', 'sleep', 'slide'] as const;
    for (const cue of cues) {
      engine.play(cue);
      ctx.advance(0.001);
      expect(engine.stats().voices).toBeLessThanOrEqual(MAX_VOICES);
    }
    ctx.advance(0.02); // the stolen voices finish their fade and free their nodes
    expect(engine.stats().voices).toBeLessThanOrEqual(MAX_VOICES);
  });
});

describe('mute and volume (requirement 4.5)', () => {
  it('mute fades the master to 0, stops every voice and makes play a no-op', () => {
    const { engine, ctx } = setup();
    engine.unlock();
    engine.play('win');
    engine.setMuted(true);
    expect(masterOf(ctx).gain.value).toBe(0);
    ctx.advance(0.05);
    expect(engine.stats().voices).toBe(0);
    const before = ctx.sources().length;
    engine.play('uiTap');
    expect(ctx.sources()).toHaveLength(before);
  });

  it('unmute restores the volume', () => {
    const { engine, ctx } = setup();
    engine.unlock();
    engine.setVolume(0.8);
    engine.setMuted(true);
    engine.setMuted(false);
    expect(masterOf(ctx).gain.value).toBeCloseTo(0.8);
  });

  it('clamps the volume to 0..1', () => {
    const { engine, ctx } = setup();
    engine.unlock();
    engine.setVolume(3);
    expect(masterOf(ctx).gain.value).toBe(1);
    engine.setVolume(-1);
    expect(masterOf(ctx).gain.value).toBe(0);
  });

  it('remembers mute and volume set before unlock', () => {
    const { engine, ctx } = setup();
    engine.setVolume(0.25);
    engine.setMuted(true);
    engine.unlock();
    expect(masterOf(ctx).gain.value).toBe(0);
    expect(ctx.state).toBe('suspended'); // muted: no reason to run the context
    engine.setMuted(false);
    expect(masterOf(ctx).gain.value).toBeCloseTo(0.25);
    expect(ctx.state).toBe('running');
  });
});

describe('cancelPending and stopAll', () => {
  it('cancelPending stops scheduled and playing effects but leaves the ambience', () => {
    const stops: string[] = [];
    const fakeAmbience = (): AmbiencePlayer => ({ start: () => stops.push('start'), setTheme: () => undefined, stop: () => stops.push('stop') });
    const { engine, ctx } = setup({ createAmbience: fakeAmbience });
    engine.setAmbience(true);
    engine.unlock();
    engine.play('bonkHit', { delayMs: 300 });
    engine.play('win');
    engine.cancelPending();
    ctx.advance(0.05);
    expect(engine.stats().voices).toBe(0);
    expect(stops).toEqual(['start']);
    engine.stopAll();
    expect(stops).toEqual(['start', 'stop']);
  });
});

describe('hidden tab (requirements 1.7, 6.4)', () => {
  it('suspends when hidden, resumes when visible, and plays nothing while hidden', () => {
    const { engine, ctx, visibility } = setup();
    engine.unlock();
    visibility.setHidden(true);
    expect(ctx.state).toBe('suspended');
    engine.play('uiTap');
    expect(ctx.sources()).toHaveLength(0);
    visibility.setHidden(false);
    expect(ctx.state).toBe('running');
  });

  it('does not resume on return when the player had muted', () => {
    const { engine, ctx, visibility } = setup();
    engine.unlock();
    engine.setMuted(true);
    visibility.setHidden(true);
    visibility.setHidden(false);
    expect(ctx.suspendCalls).toBe(1);
    expect(ctx.resumeCalls).toBe(1); // only the unlock
  });
});

describe('ducking', () => {
  it('ducks the ambience bus about 6 dB for important cues only', () => {
    const { engine, ctx } = setup();
    engine.unlock();
    const bus = ctx.nodes.filter((n): n is FakeGain => n instanceof FakeGain)[2];
    if (!bus) throw new Error('no ambience bus');
    engine.play('uiTap');
    expect(bus.gain.events).toHaveLength(0);
    engine.play('bonkHit');
    const values = bus.gain.events.filter((e) => e.kind === 'linear').map((e) => e.value);
    expect(values).toEqual([0.5, 1]);
  });
});

describe('dispose', () => {
  it('frees voices, closes the context, removes the visibility listener and stays silent', () => {
    const { engine, ctx, visibility } = setup();
    engine.unlock();
    engine.play('win');
    expect(visibility.listeners()).toBe(1);
    engine.dispose();
    expect(ctx.state).toBe('closed');
    expect(visibility.listeners()).toBe(0);
    expect(ctx.connectedNodes()).toHaveLength(0);
    engine.unlock();
    engine.play('uiTap');
    expect(engine.stats().unlocked).toBe(false);
  });
});

describe('theme switching', () => {
  it('passes a theme change to a running ambience only', () => {
    const themes: ThemeId[] = [];
    const engine = createAudioEngine({
      createContext: fakeAudio().createContext,
      visibility: null,
      createAmbience: () => ({ start: (t) => themes.push(t), setTheme: (t) => themes.push(t), stop: () => undefined }),
    });
    engine.unlock();
    engine.setTheme('bath-light'); // ambience off: nothing
    engine.setAmbience(true);
    engine.setTheme('spooky-dark');
    expect(themes).toEqual(['bath-light', 'spooky-dark']);
  });
});

describe('applyEnvelope', () => {
  it('writes set + ramps at absolute times, flooring exponential values', () => {
    const param = new FakeParam(0);
    applyEnvelope(param, env('exp', [0, 0], [0.1, 0.5], [0.3, 0]), 2, 2);
    expect(param.events).toEqual([
      { kind: 'set', value: 0.0001, time: 2 },
      { kind: 'exp', value: 1, time: 2.1 },
      { kind: 'exp', value: 0.0001, time: 2.3 },
    ]);
  });
});

describe('silent engine', () => {
  it('accepts every call', () => {
    const engine = createSilentEngine();
    engine.unlock();
    engine.play('win');
    engine.dispose();
    expect(engine.stats().voices).toBe(0);
  });
});
