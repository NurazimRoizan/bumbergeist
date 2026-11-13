import { describe, expect, it } from 'vitest';
import { createInitialState, vacate } from './state';
import { makeBelt } from './stickers';
import type { SimulationState } from './types';
import { countTiles, knockoutWinner, timeLimitWinner } from './victory';

const fresh = (p = 3, e = 3): SimulationState => {
  const r = createInitialState(makeBelt(Array(p).fill('PEEK_HOP')), makeBelt(Array(e).fill('PEEK_HOP')));
  if (!r.ok) throw new Error('bad belts');
  return r.value;
};

const kill = (s: SimulationState, id: string): void => {
  const c = s.critters[id]!;
  vacate(s.board, c.bodyCells);
  c.status = 'DEAD';
  s.turnQueue = s.turnQueue.filter((x) => x !== id);
};

describe('knockoutWinner', () => {
  it('is null while both species live', () => {
    expect(knockoutWinner(fresh())).toBeNull();
  });
  it('awards the surviving species', () => {
    const a = fresh();
    kill(a, 'E-0');
    expect(knockoutWinner(a)).toBe('PLAYER');
    const b = fresh();
    kill(b, 'P-0');
    expect(knockoutWinner(b)).toBe('ENEMY');
  });
});

describe('timeLimitWinner', () => {
  it('is null before the limit', () => {
    const s = fresh(4, 2);
    s.roundNumber = 59;
    expect(timeLimitWinner(s)).toBeNull();
  });
  it('awards the larger territory at the limit', () => {
    const s = fresh(4, 2);
    s.roundNumber = 60;
    expect(timeLimitWinner(s)).toBe('PLAYER');
    const t = fresh(2, 5);
    t.roundNumber = 60;
    expect(timeLimitWinner(t)).toBe('ENEMY');
  });
  it('draws on equal tiles', () => {
    const s = fresh(3, 3);
    s.roundNumber = 60;
    expect(timeLimitWinner(s)).toBe('DRAW');
  });
  it('counts tiles across all living clones, ignoring dead ones', () => {
    const s = fresh(2, 2);
    s.critters['P-1'] = { id: 'P-1', species: 'PLAYER', bodyCells: [20, 21], pc: 0, probeCursor: 20, status: 'SLEEPING', missStreak: 0 };
    s.critters['P-2'] = { id: 'P-2', species: 'PLAYER', bodyCells: [30, 31], pc: 0, probeCursor: 30, status: 'DEAD', missStreak: 0 };
    expect(countTiles(s, 'PLAYER')).toBe(4);
    expect(countTiles(s, 'ENEMY')).toBe(2);
  });
});
