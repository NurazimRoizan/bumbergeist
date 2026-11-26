import { describe, expect, it } from 'vitest';
import { speedLockText, speedUnlockedText, starGoalText } from './resultCopy';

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
describe('speed copy', () => {
  it('names the level number to win, short for the button, and the level name for the screen reader', () => {
    expect(speedLockText(2)).toEqual({ label: 'Win level 6', ariaLabel: 'Speed 2 times is locked. Win level 6, Look up, to unlock it' });
    expect(speedLockText(4).label).toBe('Win level 12');
    expect(speedLockText(4).ariaLabel).toContain('Over the edge');
  });

  it('announces a newly allowed speed', () => {
    expect(speedUnlockedText(4)).toBe('Faster play! 4x speed is unlocked.');
  });
});