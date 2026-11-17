import { describe, expect, it } from 'vitest';
import { CROSSFADE_S, LOOKAHEAD_S, createAmbienceWith } from './ambience';
import type { IntervalTimers } from './ambience';
import { createAudioEngine } from './engine';
import { TUNE_GAIN } from './melody';
import { FakeGain, FakeOscillator, fakeAudio, fakeVisibility, seeded } from './test-utils';
import type { FakeAudioContext } from './test-utils';

/** Interval timers that only run when the test says so, and count how many are live. */
const fakeTimers = (): IntervalTimers & { live(): number; created(): number; run(): void } => {
  const live = new Map<number, () => void>();
  let next = 1;
  let created = 0;
  return {
    setInterval(callback) {
      created += 1;
      live.set(next, callback);
      return next++;
    },
    clearInterval(handle) {
      live.delete(handle as number);
    },
    live: () => live.size,
    created: () => created,
    run: () => {
      for (const cb of [...live.values()]) cb();
    },
  };
};

const setup = () => {
  const audio = fakeAudio();
  const timers = fakeTimers();
  const visibility = fakeVisibility();
  const engine = createAudioEngine({
    createContext: audio.createContext,
    rng: seeded(11),
    visibility,
    createAmbience: createAmbienceWith(timers),
  });
  engine.unlock();
  const gains = audio.ctx.nodes.filter((n): n is FakeGain => n instanceof FakeGain);
  const ambienceBus = gains[2];
  if (!ambienceBus) throw new Error('no ambience bus');
  return { ...audio, timers, visibility, engine, ambienceBus };
};

/** The per-theme sub-buses: gain nodes plugged straight into the engine's ambience bus. */
const subBuses = (ctx: FakeAudioContext, bus: FakeGain): FakeGain[] =>
  ctx.nodes.filter((n): n is FakeGain => n instanceof FakeGain && n.outputs.includes(bus));

/** Advances the audio clock in timer-sized steps, running the scheduler each time. */
const runFor = (ctx: FakeAudioContext, timers: ReturnType<typeof fakeTimers>, seconds: number): void => {
  for (let t = 0; t < seconds; t += 0.025) {
    ctx.advance(0.025);
    timers.run();
  }
};

const ambienceOscillators = (ctx: FakeAudioContext): FakeOscillator[] =>
  ctx.nodes.filter((n): n is FakeOscillator => n instanceof FakeOscillator);

describe('off until the engine is told to play it', () => {
  it('creates no timer and no nodes until Music is turned on', () => {
    const { ctx, timers, ambienceBus } = setup();
    expect(timers.created()).toBe(0);
    expect(subBuses(ctx, ambienceBus)).toHaveLength(0);
  });
});

describe('look-ahead scheduler (requirement 5.5)', () => {
  it('uses one interval and schedules notes only up to 120 ms ahead on the audio clock', () => {
    const { ctx, timers, engine } = setup();
    engine.setAmbience(true);
    expect(timers.live()).toBe(1);
    for (let i = 0; i < 200; i += 1) {
      ctx.advance(0.025);
      const before = ctx.currentTime;
      timers.run();
      for (const osc of ambienceOscillators(ctx)) {
        expect(osc.startedAt ?? 0).toBeLessThanOrEqual(before + LOOKAHEAD_S + 1e-9);
      }
    }
    expect(timers.created()).toBe(1);
    expect(ambienceOscillators(ctx).length).toBeGreaterThan(5);
  });

  it('keeps every note quiet (requirement 5.2: well under the cues)', () => {
    const { ctx, timers, engine } = setup();
    engine.setAmbience(true);
    runFor(ctx, timers, 6);
    for (const node of ctx.nodes) {
      if (!(node instanceof FakeGain)) continue;
      // Note gains are tiny; the bus gains are 1 (sub-bus) and below.
      for (const e of node.gain.events) expect(e.value).toBeLessThanOrEqual(1);
    }
    // Note envelopes are the only exponential ramps on gain nodes; none may exceed the tune gain.
    const noteRamps = ctx.nodes
      .filter((n): n is FakeGain => n instanceof FakeGain)
      .flatMap((g) => g.gain.events.filter((e) => e.kind === 'exp').map((e) => e.value));
    expect(noteRamps.length).toBeGreaterThan(10);
    for (const v of noteRamps) expect(v).toBeLessThanOrEqual(TUNE_GAIN + 1e-9);
  });
});

describe('ducking (requirement 5.2)', () => {
  it('ducks the ambience about 6 dB for 400 ms under bonkHit, win and lose, not under taps', () => {
    for (const cue of ['bonkHit', 'win', 'lose'] as const) {
      const { engine, ambienceBus } = setup();
      engine.setAmbience(true);
      engine.play(cue);
      const ramps = ambienceBus.gain.events.filter((e) => e.kind === 'linear');
      expect(ramps.map((e) => e.value)).toEqual([0.5, 1]);
      expect((ramps[1]?.time ?? 0) - (ramps[0]?.time ?? 0)).toBeCloseTo(0.4);
    }
    const { engine, ambienceBus } = setup();
    engine.setAmbience(true);
    engine.play('uiTap');
    expect(ambienceBus.gain.events).toHaveLength(0);
  });
});

describe('theme crossfade (requirement 5.4, decision D28)', () => {
  it('ramps the old bed down and the new one up over 600 ms', () => {
    const { ctx, timers, engine, ambienceBus } = setup();
    engine.setAmbience(true);
    runFor(ctx, timers, 1);
    const [dark] = subBuses(ctx, ambienceBus);
    if (!dark) throw new Error('no dark bus');
    const at = ctx.currentTime;
    engine.setTheme('bath-light');
    const buses = subBuses(ctx, ambienceBus);
    expect(buses).toHaveLength(2);
    const light = buses.find((b) => b !== dark);
    const lastRamp = (g: FakeGain) => g.gain.events.filter((e) => e.kind === 'linear').at(-1);
    expect(lastRamp(dark)).toMatchObject({ value: 0 });
    expect(lastRamp(dark)?.time).toBeCloseTo(at + CROSSFADE_S);
    expect(lastRamp(light as FakeGain)).toMatchObject({ value: 1 });
    expect(lastRamp(light as FakeGain)?.time).toBeCloseTo(at + CROSSFADE_S);
    // After the fade the old bed is gone; the new one plays on.
    runFor(ctx, timers, 1);
    expect(subBuses(ctx, ambienceBus)).toEqual([light]);
    expect(timers.live()).toBe(1);
  });

  it('switches to the light loop (triangle marimba) after the change', () => {
    const { ctx, timers, engine } = setup();
    engine.setAmbience(true);
    runFor(ctx, timers, 0.5);
    engine.setTheme('bath-light');
    const before = ambienceOscillators(ctx).length;
    runFor(ctx, timers, 2);
    const fresh = ambienceOscillators(ctx).slice(before);
    expect(fresh.some((o) => o.type === 'triangle')).toBe(true);
  });
});

describe('stopping cleanly (requirement 5.5)', () => {
  const settle = (ctx: FakeAudioContext, timers: ReturnType<typeof fakeTimers>): void => runFor(ctx, timers, 3);

  it('mute clears the timer at once and frees every ambience node', () => {
    const { ctx, timers, engine } = setup();
    const busNodes = ctx.connectedNodes().length;
    engine.setAmbience(true);
    runFor(ctx, timers, 2);
    engine.setMuted(true);
    expect(timers.live()).toBe(0);
    settle(ctx, timers);
    expect(ctx.connectedNodes()).toHaveLength(busNodes);
    engine.setMuted(false);
    expect(timers.live()).toBe(1); // Music is still on
  });

  it('turning Music off does the same and leaves sound effects alone', () => {
    const { ctx, timers, engine } = setup();
    const busNodes = ctx.connectedNodes().length;
    engine.setAmbience(true);
    runFor(ctx, timers, 1);
    engine.setAmbience(false);
    expect(timers.live()).toBe(0);
    settle(ctx, timers);
    expect(ctx.connectedNodes()).toHaveLength(busNodes);
    engine.play('uiTap');
    expect(engine.stats().voices).toBe(1);
  });

  it('cancelPending (reset) keeps the ambience playing', () => {
    const { ctx, timers, engine } = setup();
    engine.setAmbience(true);
    runFor(ctx, timers, 1);
    engine.cancelPending();
    expect(timers.live()).toBe(1);
  });

  it('a hidden tab stops it, and it comes back when the tab is shown', () => {
    const { ctx, timers, engine, visibility } = setup();
    engine.setAmbience(true);
    visibility.setHidden(true);
    expect(timers.live()).toBe(0);
    visibility.setHidden(false);
    expect(timers.live()).toBe(1);
    expect(ctx.state).toBe('running');
  });

  it('stopAll and dispose clear the timer', () => {
    const a = setup();
    a.engine.setAmbience(true);
    a.engine.stopAll();
    expect(a.timers.live()).toBe(0);
    const b = setup();
    b.engine.setAmbience(true);
    b.engine.dispose();
    expect(b.timers.live()).toBe(0);
  });

  it('rapid on/off/theme changes never leave more than one timer', () => {
    const { ctx, timers, engine } = setup();
    for (let i = 0; i < 20; i += 1) {
      engine.setAmbience(i % 3 !== 0);
      engine.setTheme(i % 2 === 0 ? 'bath-light' : 'spooky-dark');
      ctx.advance(0.01);
      timers.run();
      expect(timers.live()).toBeLessThanOrEqual(1);
    }
  });
});
