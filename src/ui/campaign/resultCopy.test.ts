import { describe, expect, it } from 'vitest';
import { starGoalText } from './resultCopy';

describe('starGoalText', () => {
  it('names the sticker (with its player name) and the round for a star goal', () => {
    expect(starGoalText({ par: { rounds: 12, beltLength: 3, reason: 'KNOCKOUT' }, starGoal: { sticker: 'PEEK_FAR', withinRounds: 12 } })).toBe(
      '3 stars: use Far Peek and win by round 12.',
    );
  });

  it('asks for a knockout by the par round otherwise', () => {
    expect(starGoalText({ par: { rounds: 9, beltLength: 3, reason: 'KNOCKOUT' } })).toBe('3 stars: knock them out by round 9.');
  });
});