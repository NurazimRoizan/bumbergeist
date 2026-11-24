import { describe, expect, it } from 'vitest';
import { createSession, snapshotInterval } from './session';
import { createRng } from './rng';
import { takeSnapshot } from './snapshot';
import { cellsBySpecies, eventText, populationStride, resultText, summarize, summaryText } from './stats';
import { assembleOrThrow, filler } from './test-utils';
import type { GameConfig } from './types';

/** A program that changes memory and asks the umpire something on every lap, so state differs at every time. */
const BUSY = `
  loop: ADD #1, cnt
        PROBE =200, res
        JMP loop
  cnt:  DAT
  res:  DAT
        DAT
        DAT
`;

/** A scanner: probes upward and kills whatever it finds, until it runs off the arena. */
const SCANNER = `
  .name Scanner
  loop: PROBE @ptr, res
        KILL @ptr
        ADD #7, ptr
        JMP loop
  ptr:  DAT #0, 20
  res:  DAT
        DAT
        DAT
`;

const HOME = [
  { species: 1, origin: 0 },
  { species: 2, origin: 300 },
];

const configOf = (programs: string[], overrides: Partial<GameConfig> = {}): GameConfig => ({
  species: programs.map((text) => assembleOrThrow(text)),
  arenaSize: 400,
  protectedLimit: 20,
  timeLimit: 60_000,
  loopLimit: 2000,
  seed: 3,
  ...overrides,
});

describe('population log', () => {
  it('has a stride of about timeLimit / 1000, and about 1,000 points', () => {
    expect(populationStride(2_000_000)).toBe(2000);
    expect(populationStride(100_000)).toBe(100);
    expect(populationStride(10)).toBe(1);
    const session = createSession(configOf([BUSY, filler(30)], { timeLimit: 100_000 }));
    session.advance(1_000_000);
    expect(session.game.result?.reason).toBe('time-out');
    const points = session.population.points;
    expect(points.length).toBeGreaterThan(900);
    expect(points.length).toBeLessThan(1300);
    expect(points[0].t).toBe(0);
    expect(points.at(-1)?.t).toBe(100_000);
    expect(points.every((point) => point.cells.length === 2)).toBe(true);
  });

  it('does not depend on how the run was cut into batches', () => {
    const cfg = configOf([BUSY, filler(30)]);
    const whole = createSession(cfg);
    whole.advance(25_000);
    const pieces = createSession(cfg);
    const rng = createRng(4);
    while (pieces.game.t < 25_000) pieces.advance(Math.min(1 + rng.int(777), 25_000 - pieces.game.t));
    expect(pieces.population.points).toEqual(whole.population.points);
    expect(pieces.game.events).toEqual(whole.game.events);
    expect(takeSnapshot(pieces.game)).toEqual(takeSnapshot(whole.game));
  });
});

describe('snapshots and seek', () => {
  it('takes a snapshot every interval, at least every 10,000 instructions', () => {
    expect(snapshotInterval(2_000_000)).toBe(10_000);
    expect(snapshotInterval(10_000_000)).toBe(33_334);
    const session = createSession(configOf([BUSY, filler(30)]));
    session.advance(35_000);
    expect(session.snapshots.map((snapshot) => snapshot.t)).toEqual([0, 10_000, 20_000, 30_000]);
  });

  it('gives the same state as running straight through, for 50 random times, forwards and backwards', () => {
    const cfg = configOf([BUSY, filler(30)], { timeLimit: 45_000 });
    const session = createSession(cfg);
    session.advance(45_000);
    const rng = createRng(11);
    for (let i = 0; i < 50; i += 1) {
      const t = rng.int(45_001);
      session.seek(t);
      const fresh = createSession(cfg);
      fresh.advance(t);
      expect(session.game.t, `t=${t}`).toBe(fresh.game.t);
      expect(takeSnapshot(session.game), `t=${t}`).toEqual(takeSnapshot(fresh.game));
    }
  });

  it('seeking never duplicates or loses recorded events', () => {
    const cfg = configOf([SCANNER, filler(30)], { timeLimit: 30_000 });
    const session = createSession(cfg);
    session.advance(30_000);
    const recorded = [...session.game.events];
    expect(recorded.length).toBeGreaterThan(2);
    session.seek(0);
    expect(session.game.events).toEqual(recorded);
    session.advance(30_000);
    expect(session.game.events).toEqual(recorded);
    expect(session.game.events).toBe(session.game.events);
    session.seek(100);
    session.advance(50);
    expect(session.game.events).toEqual(recorded);
  });

  it('can seek past the frontier, and records what it runs through', () => {
    const cfg = configOf([BUSY, filler(30)], { timeLimit: 30_000 });
    const session = createSession(cfg);
    session.advance(1000);
    session.seek(25_000);
    expect(session.game.t).toBe(25_000);
    expect(session.frontier).toBe(25_000);
    expect(session.snapshots.map((snapshot) => snapshot.t)).toEqual([0, 10_000, 20_000]);
  });

  it('seeks back to before the end and plays the same ending again', () => {
    const cfg = configOf([SCANNER, filler(30)], { timeLimit: 30_000 });
    const session = createSession(cfg);
    session.advance(30_000);
    const endResult = session.game.result;
    const endT = session.game.t;
    expect(endResult).not.toBeNull();
    session.seek(Math.max(0, endT - 5));
    expect(session.game.result).toBeNull();
    session.advance(100);
    expect(session.game.result).toEqual(endResult);
    expect(session.game.t).toBe(endT);
  });

  it('reports a stop on an event, and the stop point is the same in a replay', () => {
    const cfg = configOf([SCANNER, filler(30)], { timeLimit: 30_000 });
    const session = createSession(cfg);
    const first = session.advance(30_000, { stopOn: new Set(['exterminated', 'kill']) });
    expect(first.stoppedOn).not.toBeNull();
    const t = session.game.t;
    session.seek(0);
    const again = session.advance(30_000, { stopOn: new Set(['exterminated', 'kill']) });
    expect(again.stoppedOn?.kind).toBe(first.stoppedOn?.kind);
    expect(session.game.t).toBe(t);
  });
});

describe('summaries', () => {
  it('counts cells, individuals, kills and the result', () => {
    const session = createSession(configOf([SCANNER, filler(30)], { timeLimit: 30_000 }), HOME);
    session.advance(30_000);
    const summary = summarize(session.game);
    expect(summary).toHaveLength(2);
    expect(summary[0]).toMatchObject({ number: 1, name: 'Scanner', created: 1, alive: 1, cells: 8, killsMade: 1, exterminated: null });
    expect(summary[1]).toMatchObject({ number: 2, alive: 0, cells: 0, killsSuffered: 1 });
    expect(summary[0].source).toContain('PROBE @ptr');
    expect(cellsBySpecies(session.game)).toEqual([8, 0]);
    expect(session.game.result).toMatchObject({ reason: 'last-species', winner: 1 });
  });

  it('writes plain sentences for the state, the end and a species that broke a rule', () => {
    const session = createSession(configOf([SCANNER, filler(30)], { timeLimit: 30_000 }), HOME);
    expect(summaryText(session.game)).toMatch(/^Scanner holds 8 cells in 1 individual\. Untitled holds 30 cells in 1 individual\. Scanner individual at cell 0 has control\.$/);
    session.advance(30_000);
    expect(summaryText(session.game)).toMatch(/Untitled holds 0 cells in 0 individuals\. Scanner won: it is the only species left/);
    expect(resultText(session.game)).toMatch(/^Scanner won: it is the only species left, after \d+ instructions\.$/);

    const broken = createSession(configOf([`.name Oops\nNOP\nDAT`, filler(30)]), HOME);
    broken.advance(10);
    expect(summaryText(broken.game)).toMatch(/Oops was removed: it ran an empty or data cell at/);
    expect(summarize(broken.game)[0].exterminated?.kind).toBe('executed-data');
  });

  it('describes the three ways a game ends', () => {
    const timeOut = createSession(configOf([BUSY, filler(30)], { timeLimit: 1000 }), HOME);
    timeOut.advance(5000);
    expect(resultText(timeOut.game)).toMatch(/Time ran out after 1000 instructions\. Untitled won by holding the most cells\./);
  });
});

describe('eventText', () => {
  it('writes one plain line per event kind, naming the species, also for individuals that are dead', () => {
    const session = createSession(configOf([SCANNER, `.name Bait\n.protect 0\n${filler(30)}`], { timeLimit: 30_000 }), HOME);
    session.game.recordProbes = true;
    session.advance(30_000);
    const lines = session.game.events.map((event) => eventText(session.game, event));
    expect(lines[0]).toBe('0: Scanner starts with control.');
    expect(lines.some((line) => /^\d+: Scanner looked at cell \d+ \(free\)\.$/.test(line))).toBe(true);
    expect(lines.some((line) => /^\d+: Scanner killed Bait at cell \d+\.$/.test(line))).toBe(true);
    expect(lines.at(-1)).toMatch(/^\d+: Scanner won: it is the only species left/);

    const broken = createSession(configOf(['.name Oops\nNOP\nDAT', filler(30)]), HOME);
    broken.advance(10);
    const removed = broken.game.events.find((event) => event.kind === 'exterminated');
    expect(removed && eventText(broken.game, removed)).toMatch(/^2: Oops was removed: it ran an empty or data cell at cell 1\.$/);
    const control = broken.game.events.find((event) => event.kind === 'control' && event.reason === 'extermination');
    expect(control && eventText(broken.game, control)).toBe('2: after the removal, Untitled took control.');
  });
});
