import { describe, expect, it } from 'vitest';
import { noBonkLine, threeStarLine, tilesOnly } from './howToWin';

describe('how to win', () => {
  it('says nothing about tiles when Mega Bonk can be used', () => {
    expect(tilesOnly(['PEEK_HOP', 'BONK_HAMMER'])).toBe(false);
    expect(noBonkLine({ usable: ['PEEK_HOP', 'BONK_HAMMER'], maxRounds: 40, enemyName: 'Crabs' })).toBeNull();
  });

  it('tells the player a level without Mega Bonk is won on tiles, by which round', () => {
    expect(tilesOnly(['PEEK_HOP', 'SHELL_HIDE'])).toBe(true);
    expect(noBonkLine({ usable: ['PEEK_HOP', 'SHELL_HIDE'], maxRounds: 40, enemyName: 'Crabs' })).toBe(
      'No bonking here! Win on tiles: have more than the Crabs at round 40.',
    );
  });

  it('points at the Clone Egg when it is there', () => {
    expect(noBonkLine({ usable: ['PEEK_HOP', 'CLONE_EGG'], maxRounds: 30, enemyName: 'Pumpkins' })).toBe(
      'No bonking here! Win on tiles: have more than the Pumpkins at round 30. Clone Eggs help!',
    );
  });

  it('gives the same 3-star words as the banner', () => {
    expect(threeStarLine({ par: { rounds: 12, beltLength: 3, reason: 'KNOCKOUT' } })).toBe('3 stars: knock them out by round 12.');
    expect(threeStarLine({ par: { rounds: 40, beltLength: 3, reason: 'TIME_LIMIT' }, starGoal: { sticker: 'CLONE_EGG', withinRounds: 40 } })).toBe(
      '3 stars: use Clone Egg and win by round 40.',
    );
  });
});
