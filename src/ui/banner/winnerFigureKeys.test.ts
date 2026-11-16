import { describe, expect, it } from 'vitest';
import { THEME_IDS, THEMES } from '../theme/themes';
import type { SpeciesKey } from '../theme/themes';

const SPECIES_KEYS: readonly SpeciesKey[] = ['PLAYER', 'ENEMY'];
import { FIGURE_KEYS, winnerFigureKey } from './winnerFigureKeys';

describe('winner figure keys', () => {
  it('has a drawing for every species of every theme', () => {
    for (const id of THEME_IDS) {
      for (const species of SPECIES_KEYS) {
        expect(winnerFigureKey(id, species), `${id} ${species}`).not.toBeNull();
      }
    }
  });

  it('maps the four expected characters', () => {
    expect(winnerFigureKey('spooky-dark', 'PLAYER')).toBe('ghost');
    expect(winnerFigureKey('spooky-dark', 'ENEMY')).toBe('pumpkin');
    expect(winnerFigureKey('bath-light', 'PLAYER')).toBe('duck');
    expect(winnerFigureKey('bath-light', 'ENEMY')).toBe('crab');
  });

  it('has no drawing without a theme that uses it', () => {
    const used = THEME_IDS.flatMap((id) => SPECIES_KEYS.map((species) => THEMES[id].species[species].singular));
    expect([...FIGURE_KEYS].sort()).toEqual([...used].sort());
  });
});