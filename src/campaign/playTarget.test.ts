import { describe, expect, it } from 'vitest';
import { LEVELS } from './levels';
import { EMPTY_PROGRESS, recordResult } from './progress';
import { playTarget } from './playTarget';

const won = (n: number) =>
  LEVELS.slice(0, n).reduce((p, level) => recordResult(p, level, { winner: 'PLAYER', reason: 'KNOCKOUT', rounds: 1, belt: level.solution }), EMPTY_PROGRESS);

describe('playTarget (D96)', () => {
  it('starts level 1 on a new profile, whatever sandbox, lesson or puzzle is on the board', () => {
    expect(playTarget({ opponentId: 'DAILY', campaign: null }, EMPTY_PROGRESS)).toEqual({ kind: 'start', levelId: 'C1-1' });
    expect(playTarget({ opponentId: 'CUSTOM', campaign: null }, EMPTY_PROGRESS)).toEqual({ kind: 'start', levelId: 'C1-1' });
    expect(playTarget({ opponentId: 'LESSON', campaign: null }, EMPTY_PROGRESS)).toEqual({ kind: 'start', levelId: 'C1-1' });
  });

  it('starts the next level to beat', () => {
    expect(playTarget({ opponentId: 'CUSTOM', campaign: null }, won(3))).toEqual({ kind: 'start', levelId: 'C1-4' });
  });

  it('resumes the campaign level that is on the board, even an older one being replayed', () => {
    expect(playTarget({ opponentId: 'CAMPAIGN', campaign: { levelId: 'C1-2' } }, won(5))).toEqual({ kind: 'resume' });
  });

  it('after the last level, starts the last level again', () => {
    expect(playTarget({ opponentId: 'CUSTOM', campaign: null }, won(LEVELS.length))).toEqual({ kind: 'start', levelId: LEVELS.at(-1)!.id });
  });
});
