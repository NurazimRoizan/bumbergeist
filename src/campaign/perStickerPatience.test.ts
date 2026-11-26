import { describe, expect, it } from 'vitest';
import { entriesOf, isPeekType, makeBelt } from '../core';
import type { BeltEntry } from '../core';
import { runLesson } from '../tutorial/lessonMatch';
import { LEVELS } from './levels';

/** per-sticker-patience requirement 2.3: a belt with no own tries plays as it always did. */
describe('levels replay the same without own tries', () => {
  const sample = [LEVELS[0], LEVELS[Math.floor(LEVELS.length / 2)], LEVELS[LEVELS.length - 1]];

  it.each(sample.map((level) => [level?.id ?? '', level] as const))('%s: solution rounds and result are its par', (_id, level) => {
    if (level === undefined) throw new Error('no level');
    const run = runLesson(level.match, level.solution);
    expect(run.winner).toBe('PLAYER');
    expect(level.par).toEqual({ rounds: run.rounds, beltLength: level.solution.length, reason: run.reason });
    // The entries are what they were: no patience key on any slot.
    expect(entriesOf(makeBelt(level.solution))).toEqual(level.solution);
  });

  it.each(sample.map((level) => [level?.id ?? '', level] as const))('%s: writing the default on each peek changes nothing', (_id, level) => {
    if (level === undefined) throw new Error('no level');
    const withDefault: BeltEntry[] = level.solution.map((entry) =>
      isPeekType(entry.type) ? { ...entry, patience: level.match.playerPatience } : entry,
    );
    const plain = runLesson(level.match, level.solution);
    const explicit = runLesson(level.match, withDefault);
    expect(explicit.rounds).toBe(plain.rounds);
    expect(explicit.winner).toBe(plain.winner);
    expect(explicit.events).toEqual(plain.events);
  });
});
