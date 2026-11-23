import { describe, expect, it } from 'vitest';
import { LESSON_PLANS } from '../tutorial/tutorialBelts';
import { DEFAULT_FACING, DEFAULT_MAX_ROUNDS, DEFAULT_PATIENCE, OPPONENT_PRESETS, entriesOf, makeBelt } from '../core';
import type { LessonMatch } from '../store/lessonMatch';
import type { CampaignLevel } from './types';
import { MAX_BLURB_WORDS, MAX_NAME_WORDS, validateLevel } from './validate';

/** A core preset as a match: the umpire's start cells, both facing left, default patience and rounds (test data). */
const presetMatch = (level: number): LessonMatch => {
  const preset = OPPONENT_PRESETS.find((p) => p.level === level)!;
  return {
    enemyBelt: entriesOf(makeBelt(preset.belt)),
    enemyHead: null,
    enemyFacing: DEFAULT_FACING.ENEMY,
    enemyPatience: DEFAULT_PATIENCE.ENEMY,
    playerFacing: DEFAULT_FACING.PLAYER,
    playerHead: null,
    playerPatience: DEFAULT_PATIENCE.PLAYER,
    maxRounds: DEFAULT_MAX_ROUNDS,
  };
};
const plan = LESSON_PLANS[0]!;

/** A well formed level made from lesson 1's opponent (the data is only used as a convenient valid match). */
const GOOD: CampaignLevel = {
  id: 'T-1',
  chapter: 1,
  number: 1,
  name: 'First steps',
  blurb: 'Spot the sleepy one and bonk it!',
  teaches: 'PEEK_HOP',
  match: plan.match,
  allowed: ['PEEK_HOP', 'BONK_HAMMER', 'CLONE_EGG'],
  unlocks: ['SHELL_HIDE'],
  startBelt: plan.startBelt,
  solution: plan.fixedBelt,
  par: { rounds: 4, beltLength: 2, reason: 'KNOCKOUT' },
};

const with_ = (patch: Partial<CampaignLevel>): CampaignLevel => ({ ...GOOD, ...patch });
const hasProblem = (level: CampaignLevel, text: string): boolean => validateLevel(level).some((p) => p.includes(text));

describe('validateLevel', () => {
  it('accepts a well formed level', () => {
    expect(validateLevel(GOOD)).toEqual([]);
  });

  it('prefixes every problem with the level id', () => {
    const problems = validateLevel(with_({ allowed: [] }));
    expect(problems.length).toBeGreaterThan(0);
    expect(problems.every((p) => p.startsWith('T-1: '))).toBe(true);
  });

  it('checks the ids and numbers', () => {
    expect(hasProblem(with_({ id: ' ' }), 'id is empty')).toBe(true);
    expect(hasProblem(with_({ chapter: 0 }), 'chapter')).toBe(true);
    expect(hasProblem(with_({ number: 1.5 }), 'number')).toBe(true);
  });

  it('limits the name and the blurb', () => {
    expect(hasProblem(with_({ name: 'One two three four' }), `name must be 1 to ${MAX_NAME_WORDS}`)).toBe(true);
    expect(hasProblem(with_({ name: '  ' }), 'name must be')).toBe(true);
    const long = Array.from({ length: MAX_BLURB_WORDS + 1 }, () => 'word').join(' ');
    expect(hasProblem(with_({ blurb: long }), 'blurb must be')).toBe(true);
    const exact = Array.from({ length: MAX_BLURB_WORDS }, () => 'word').join(' ');
    expect(validateLevel(with_({ blurb: exact }))).toEqual([]);
    expect(hasProblem(with_({ hint: '' }), 'hint is empty')).toBe(true);
  });

  it('checks the round limit, patience and start cells', () => {
    expect(hasProblem(with_({ match: { ...plan.match, maxRounds: 0 } }), 'round limit')).toBe(true);
    expect(hasProblem(with_({ match: { ...plan.match, playerPatience: 0 } }), 'player patience')).toBe(true);
    expect(hasProblem(with_({ match: { ...plan.match, enemyPatience: 17 } }), 'enemy patience')).toBe(true);
    expect(hasProblem(with_({ match: { ...plan.match, enemyHead: 64 } }), 'enemy start cell')).toBe(true);
    expect(hasProblem(with_({ match: { ...plan.match, playerHead: -1 } }), 'player start cell')).toBe(true);
    expect(validateLevel(with_({ match: { ...plan.match, playerHead: null, enemyHead: null } }))).toEqual([]);
  });

  it('checks belt lengths (2 to 6) for the enemy, the start belt and the solution', () => {
    const one = [plan.startBelt[0]!];
    const seven = Array.from({ length: 7 }, () => plan.startBelt[0]!);
    expect(hasProblem(with_({ match: { ...plan.match, enemyBelt: one } }), 'enemy belt has 1')).toBe(true);
    expect(hasProblem(with_({ startBelt: one }), 'start belt has 1')).toBe(true);
    expect(hasProblem(with_({ solution: seven, par: { rounds: 4, beltLength: 7, reason: 'KNOCKOUT' } }), 'solution has 7')).toBe(true);
  });

  it('needs a non-empty allowed list without repeats', () => {
    expect(hasProblem(with_({ allowed: [] }), 'allowed is empty')).toBe(true);
    expect(hasProblem(with_({ allowed: ['PEEK_HOP', 'PEEK_HOP', 'BONK_HAMMER'] }), 'twice')).toBe(true);
  });

  it('lets a level unlock a sticker it does not allow, but not one it already allows or one twice', () => {
    expect(validateLevel(with_({ unlocks: ['SHELL_HIDE', 'BOOT_SLIDE'] }))).toEqual([]);
    expect(hasProblem(with_({ unlocks: ['PEEK_HOP'] }), 'already allows')).toBe(true);
    expect(hasProblem(with_({ unlocks: ['SHELL_HIDE', 'SHELL_HIDE'] }), 'unlocks lists a sticker twice')).toBe(true);
    const unknown = ['NOPE'] as unknown as CampaignLevel['unlocks'];
    expect(hasProblem(with_({ unlocks: unknown }), 'unknown sticker')).toBe(true);
  });

  it('allows only allowed stickers on the start belt and the solution', () => {
    expect(hasProblem(with_({ allowed: ['PEEK_HOP', 'CLONE_EGG'], unlocks: [] }), 'start belt uses BONK_HAMMER')).toBe(true);
    expect(hasProblem(with_({ allowed: ['PEEK_HOP', 'CLONE_EGG'], unlocks: [] }), 'solution uses BONK_HAMMER')).toBe(true);
  });

  it('rejects unknown stickers and directions without throwing', () => {
    const bad = [{ type: 'NOPE', direction: 'UP' }, plan.startBelt[1]!] as unknown as CampaignLevel['startBelt'];
    expect(hasProblem(with_({ startBelt: bad }), 'unknown sticker "NOPE"')).toBe(true);
    const badDir = [{ type: 'PEEK_HOP', direction: 'SIDEWAYS' }, plan.startBelt[1]!] as unknown as CampaignLevel['startBelt'];
    expect(hasProblem(with_({ startBelt: badDir }), 'unknown direction "SIDEWAYS"')).toBe(true);
  });

  it('keeps the par belt length equal to the solution length', () => {
    expect(hasProblem(with_({ par: { rounds: 4, beltLength: 3, reason: 'KNOCKOUT' } }), 'par belt length 3')).toBe(true);
    expect(hasProblem(with_({ par: { rounds: 0, beltLength: 2, reason: 'KNOCKOUT' } }), 'par rounds')).toBe(true);
  });

  it('rejects a level where a longer belt would start on top of the enemy', () => {
    // Lil' Bonker at cell 3 facing up (found with the lab): belts of 2 and 3 stickers start, longer ones land on the enemy.
    const crowded = { ...presetMatch(3), enemyHead: 3, enemyFacing: 'UP' as const };
    const problems = validateLevel(with_({ match: crowded }));
    expect(problems.some((p) => p.includes('cannot start'))).toBe(true);
    expect(hasProblem(with_({ match: crowded }), 'belt of 4 stickers cannot start')).toBe(true);
  });

  it('checks a star goal: an allowed sticker and a round inside the limit', () => {
    expect(validateLevel(with_({ starGoal: { sticker: 'CLONE_EGG', withinRounds: 4 } }))).toEqual([]);
    expect(hasProblem(with_({ starGoal: { sticker: 'SHELL_HIDE', withinRounds: 4 } }), 'star goal uses SHELL_HIDE')).toBe(true);
    expect(hasProblem(with_({ starGoal: { sticker: 'CLONE_EGG', withinRounds: 0 } }), 'star goal round')).toBe(true);
    expect(hasProblem(with_({ starGoal: { sticker: 'CLONE_EGG', withinRounds: 13 } }), 'star goal round')).toBe(true);
  });

  it('reports a start the engine refuses (both Critters on the same cells)', () => {
    const overlap = { ...plan.match, enemyHead: plan.match.playerHead };
    expect(hasProblem(with_({ match: overlap }), 'engine refuses')).toBe(true);
  });
});
