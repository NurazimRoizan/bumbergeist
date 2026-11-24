import { describe, expect, it } from 'vitest';
import { assemble, createGame, step } from '../../../core/darwin';
import type { GameEvent, Species } from '../../../core/darwin';
import { createEffectQueue, effectForEvent, progressOf, REDUCED_MOTION_MS } from './effects';
import { announcePlan, cellInfo, cellText, moveCursor } from './inspect';

const species = (text: string): Species => {
  const result = assemble(text, { sizeCap: 2000 });
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.species;
};

const game = () =>
  createGame(
    {
      species: [species('.name Hunter\n.protect 0\nPROBE =21, 2\nKILL =21\nDAT\nDAT\nDAT'), species('.name Bait\n.protect 0\n.entry 1\nNOP\nNOP\nNOP\nNOP\nNOP\nNOP')],
      arenaSize: 60,
      protectedLimit: 20,
      timeLimit: 1000,
      loopLimit: 100,
      seed: 1,
    },
    [
      { species: 1, origin: 0 },
      { species: 2, origin: 20 },
    ],
  );

describe('cellInfo and cellText', () => {
  it('describes an occupied cell: owner, place, protection, entry, control, the word', () => {
    const g = game();
    const info = cellInfo(g, 0);
    expect(info.occupant).toMatchObject({ species: 'Hunter', origin: 0, offset: 0, size: 5, protected: true, entry: true, hasControl: true });
    expect(info.runningNow).toBe(true);
    expect(info.word).toBe('PROBE =21, 2');
    expect(cellText(info)).toBe('Cell 0: Hunter, word 1 of 5 of the individual at 0, protected, its entry point, this individual has control. It runs next. Holds PROBE =21, 2.');
    expect(cellText(cellInfo(g, 21))).toBe('Cell 21: Bait, word 2 of 6 of the individual at 20, not protected, its entry point. Holds NOP.');
  });

  it('describes a free cell, and a free cell with dead code', () => {
    const g = game();
    expect(cellText(cellInfo(g, 40))).toBe('Cell 40: free. Holds DAT #0, #0.');
    step(g, 2);
    expect(cellInfo(g, 21).corpse).toBe(true);
    expect(cellText(cellInfo(g, 21))).toBe('Cell 21: free, with code left by a dead individual. Holds NOP.');
  });
});

describe('moveCursor', () => {
  it('moves by cell and by row, stops at the ends, and knows Home, End and the page keys', () => {
    expect(moveCursor('ArrowRight', null, 10, 100)).toBe(0);
    expect(moveCursor('ArrowRight', 5, 10, 100)).toBe(6);
    expect(moveCursor('ArrowLeft', 0, 10, 100)).toBe(0);
    expect(moveCursor('ArrowDown', 95, 10, 100)).toBe(99);
    expect(moveCursor('ArrowUp', 5, 10, 100)).toBe(0);
    expect(moveCursor('Home', 37, 10, 100)).toBe(30);
    expect(moveCursor('End', 37, 10, 100)).toBe(39);
    expect(moveCursor('End', 95, 10, 97)).toBe(96);
    expect(moveCursor('PageDown', 5, 10, 1000)).toBe(105);
    expect(moveCursor('PageUp', 5, 10, 1000)).toBe(0);
    expect(moveCursor('a', 5, 10, 100)).toBeNull();
  });
});

describe('announcePlan', () => {
  it('speaks at once when paused, at most every 4 seconds while running, and never repeats itself', () => {
    expect(announcePlan('A', '', -Infinity, 0, true)).toEqual({ say: 'A', retryIn: null });
    expect(announcePlan('B', 'A', 0, 1000, true)).toEqual({ say: null, retryIn: 3000 });
    expect(announcePlan('B', 'A', 0, 4000, true)).toEqual({ say: 'B', retryIn: null });
    expect(announcePlan('B', 'A', 0, 1000, false)).toEqual({ say: 'B', retryIn: null });
    expect(announcePlan('A', 'A', 0, 9000, false)).toEqual({ say: null, retryIn: null });
  });
});

describe('effects', () => {
  it('turns umpire events into effects at the right cells', () => {
    const g = game();
    const events: GameEvent[] = [];
    g.onEvent = (event) => events.push(event);
    step(g, 2);
    const effects = events.map((event) => effectForEvent(event, g, 100)).filter((effect) => effect !== null);
    expect(effects.map((effect) => [effect.kind, effect.cell])).toEqual([
      ['probe', 21],
      ['kill', 21],
    ]);
    expect(effectForEvent({ t: 0, kind: 'control', from: null, to: 0, loc: null, reason: 'start' }, g, 0)).toBeNull();
    const control = effectForEvent({ t: 1, kind: 'control', from: 0, to: 1, loc: 20, reason: 'protected-probe' }, g, 0);
    expect(control).toMatchObject({ kind: 'control', from: 20, cell: g.pc });
    const claim = effectForEvent({ t: 1, kind: 'claim', individual: 0, species: 1, child: 5, origin: 30 }, g, 0);
    expect(claim).toMatchObject({ kind: 'claim', cell: 30, size: 5 });
  });

  it('lasts a fixed time, shorter and still with reduced motion, and the queue keeps the newest 40', () => {
    const g = game();
    const event: GameEvent = { t: 0, kind: 'probe', individual: 0, species: 1, loc: 3, hisno: 0 };
    const effect = effectForEvent(event, g, 1000);
    expect(effect).not.toBeNull();
    if (effect === null) return;
    expect(progressOf(effect, 1000)).toBe(0);
    expect(progressOf(effect, 1000 + effect.duration)).toBe(1);
    expect(effectForEvent(event, g, 0, true)?.duration).toBe(REDUCED_MOTION_MS);
    const queue = createEffectQueue();
    for (let i = 0; i < 500; i += 1) queue.push({ ...effect, cell: i, start: 1000 });
    const alive = queue.alive(1001);
    expect(alive).toHaveLength(40);
    expect(alive.at(-1)?.cell).toBe(499);
    expect(queue.alive(1000 + effect.duration)).toHaveLength(0);
  });
});
