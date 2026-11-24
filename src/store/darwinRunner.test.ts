import { describe, expect, it } from 'vitest';
import { assemble, assemblePreset } from '../core/darwin';
import type { GameConfig, Species } from '../core/darwin';
import { createRunner, type RunnerClock, type ViewPatch } from './darwinRunner';

/** A clock the test moves by hand. Each engine slice can cost "work" milliseconds of fake time. */
const fakeClock = (workPerCheck = 0) => {
  let time = 0;
  let next = 1;
  const frames = new Map<number, (time: number) => void>();
  const clock: RunnerClock = {
    now: () => (time += workPerCheck),
    requestFrame: (callback) => {
      const handle = next;
      next += 1;
      frames.set(handle, callback);
      return handle;
    },
    cancelFrame: (handle) => void frames.delete(handle),
  };
  return {
    clock,
    pending: () => frames.size,
    /** Moves time on by `ms` and runs the frame that was waiting. */
    frame(ms: number) {
      time += ms;
      const [handle, callback] = [...frames.entries()][0] ?? [];
      if (handle === undefined || callback === undefined) return false;
      frames.delete(handle);
      callback(time);
      return true;
    },
  };
};

const species = (text: string): Species => {
  const result = assemble(text, { sizeCap: 2000 });
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.species;
};
const preset = (id: 'virus' | 'replicator' | 'hunter'): Species => {
  const result = assemblePreset(id);
  if (!result.ok) throw new Error(id);
  return result.species;
};

/** Probes a free cell forever: never ends before the time limit. */
const LOOPER = 'loop: PROBE =500, res\nJMP loop\nres: DAT\nDAT\nDAT';
const config = (timeLimit = 1_000_000, a = species(LOOPER), b = species(Array.from({ length: 30 }, () => 'NOP').join('\n'))): GameConfig => ({
  species: [a, b],
  arenaSize: 1000,
  protectedLimit: 20,
  timeLimit,
  loopLimit: 2000,
  seed: 1,
});

const setup = (workPerCheck = 0) => {
  const fake = fakeClock(workPerCheck);
  const published: ViewPatch[] = [];
  let ticks = 0;
  const runner = createRunner({ clock: fake.clock, publish: (patch) => void published.push(patch), onTick: () => void (ticks += 1) });
  return { fake, published, runner, ticks: () => ticks };
};

describe('runner: loading and stepping', () => {
  it('loads a game paused at instruction 0 and publishes the view', () => {
    const { runner, published } = setup();
    expect(runner.status).toBe('idle');
    runner.load(config());
    expect(runner.status).toBe('paused');
    expect(runner.session?.game.t).toBe(0);
    expect(published.at(-1)).toMatchObject({ status: 'paused', t: 0, names: ['Untitled', 'Untitled'], control: 1 });
  });

  it('steps one instruction, to the next umpire call, and to the next change of control', () => {
    const { runner } = setup();
    runner.load(config());
    runner.stepOne();
    expect(runner.session?.game.t).toBe(1);
    runner.stepToCall(); // JMP, then PROBE
    expect(runner.session?.game.t).toBe(3);

    const bounce = setup();
    bounce.runner.load(config(1_000_000, preset('virus'), preset('replicator')));
    bounce.runner.stepToControl();
    const game = bounce.runner.session?.game;
    expect(game?.events.filter((event) => event.kind === 'control').length).toBeGreaterThanOrEqual(2);
    expect(bounce.runner.status === 'paused' || bounce.runner.status === 'finished').toBe(true);
  });
});

describe('runner: playing in frames', () => {
  it('runs speed x seconds instructions per frame, carrying fractions over', () => {
    const { runner, fake } = setup();
    runner.load(config());
    runner.setSpeed(10);
    runner.play();
    expect(runner.status).toBe('running');
    fake.frame(16); // the first frame only sets the clock
    for (let i = 0; i < 100; i += 1) fake.frame(10); // 1 second of frames
    expect(runner.session?.game.t).toBe(10);
  });

  it('runs as fast as possible within the time budget, and keeps asking for frames', () => {
    const { runner, fake } = setup(1); // every clock check costs 1 ms of fake time
    runner.load(config());
    runner.setSpeed(Infinity);
    runner.play();
    fake.frame(16);
    const t = runner.session?.game.t ?? 0;
    expect(t).toBeGreaterThan(0);
    expect(t).toBeLessThanOrEqual(4096 * 9); // at most 8 ms of slices
    expect(fake.pending()).toBe(1);
  });

  it('drops the backlog when the budget cuts a frame short, so it never falls ever further behind', () => {
    const { runner, fake } = setup(20); // every check blows the 8 ms budget
    runner.load(config());
    runner.setSpeed(1_000_000);
    runner.play();
    fake.frame(16);
    fake.frame(100);
    expect(runner.session?.game.t).toBe(4096);
    fake.frame(100);
    expect(runner.session?.game.t).toBe(8192);
  });

  it('publishes the view at most 15 times a second while running, and at once on a status change', () => {
    const { runner, fake, published } = setup();
    runner.load(config());
    runner.setSpeed(1000);
    runner.play();
    const before = published.length;
    fake.frame(1);
    for (let i = 0; i < 60; i += 1) fake.frame(1000 / 60);
    const during = published.length - before;
    expect(during).toBeGreaterThanOrEqual(13);
    expect(during).toBeLessThanOrEqual(17);
    runner.pause();
    expect(published.at(-1)?.status).toBe('paused');
    expect(fake.pending()).toBe(0);
  });

  it('stops at the end of the game and reports the result', () => {
    const { runner, fake, published } = setup();
    runner.load(config(500));
    runner.setSpeed(Infinity);
    runner.play();
    fake.frame(16);
    expect(runner.status).toBe('finished');
    expect(fake.pending()).toBe(0);
    expect(published.at(-1)).toMatchObject({ status: 'finished', t: 500 });
    expect(published.at(-1)?.result).toMatch(/Time ran out after 500 instructions/);
    runner.play();
    expect(runner.status).toBe('finished');
  });

  it('pauses on a chosen event', () => {
    const { runner, fake } = setup();
    runner.load(config(1_000_000, preset('hunter'), preset('replicator')));
    runner.setPauseOn(new Set(['kill']));
    runner.setSpeed(Infinity);
    runner.play();
    for (let i = 0; i < 50 && runner.status === 'running'; i += 1) fake.frame(16);
    expect(runner.status).toBe('paused');
    const last = runner.session?.game.events.at(-1);
    expect(last?.kind).toBe('kill');
  });

  it('restarts the same game, seeks, and keeps playing after a seek', () => {
    const { runner, fake } = setup(1);
    runner.load(config());
    runner.setSpeed(Infinity);
    runner.play();
    fake.frame(16);
    fake.frame(16);
    runner.seek(1234);
    expect(runner.session?.game.t).toBe(1234);
    expect(runner.status).toBe('running');
    runner.restart();
    expect(runner.session?.game.t).toBe(0);
    expect(runner.status).toBe('paused');
    runner.toggle();
    expect(runner.status).toBe('running');
    runner.dispose();
    expect(runner.session).toBeNull();
    expect(fake.pending()).toBe(0);
  });

  it('tells onTick after every batch, so a canvas knows to redraw', () => {
    const { runner, fake, ticks } = setup();
    runner.load(config());
    const before = ticks();
    runner.setSpeed(1000);
    runner.play();
    fake.frame(16);
    fake.frame(16);
    expect(ticks()).toBeGreaterThan(before + 1);
  });

  it('publishes the timeline end and the event counts, and records probes when asked, also in the next game', () => {
    const { runner, published } = setup();
    runner.load(config());
    runner.setRecordProbes(true);
    runner.stepToCall();
    expect(runner.session?.game.events.some((event) => event.kind === 'probe')).toBe(true);
    expect(published.at(-1)).toMatchObject({ frontier: runner.session?.game.t, droppedEvents: 0 });
    expect(published.at(-1)?.eventCount).toBe(runner.session?.game.events.length);
    runner.load(config());
    expect(runner.session?.game.recordProbes).toBe(true);
    runner.setRecordProbes(false);
    expect(runner.session?.game.recordProbes).toBe(false);
  });
});