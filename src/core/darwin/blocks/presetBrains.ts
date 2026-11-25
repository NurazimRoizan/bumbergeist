import type { PresetId } from '../presets';
import { createIdMaker } from './types';
import type { Brain } from './types';

/**
 * The three presets as brains (design 5), for "Study this creature" and for the missions. They are not the
 * text presets: they do the same jobs with the compiler's templates, and `presetBrains.test.ts` checks that they
 * keep the paper's claims. Ids are fixed, so the same preset always gives the same brain.
 */
export const presetBrain = (id: PresetId): Brain => {
  const make = createIdMaker();
  switch (id) {
    case 'virus':
      // Hides every cell (the limit permits up to 20; the compiler cuts it to the program's size).
      return {
        name: 'Hard-shell Virus',
        hide: 20,
        steps: [
          { id: make(), kind: 'look', step: 7 },
          { id: make(), kind: 'if', when: 'enemy', then: [{ id: make(), kind: 'attack' }] },
        ],
      };
    case 'replicator':
      return {
        name: 'Replicator',
        hide: 6,
        steps: [
          { id: make(), kind: 'look', step: 5 },
          { id: make(), kind: 'if', when: 'empty', then: [{ id: make(), kind: 'copy' }] },
          { id: make(), kind: 'if', when: 'enemy', then: [{ id: make(), kind: 'attack' }] },
        ],
      };
    case 'hunter':
      return {
        name: 'Adaptive Hunter',
        hide: 12,
        steps: [
          { id: make(), kind: 'look', step: 7 },
          { id: make(), kind: 'if', when: 'empty', then: [{ id: make(), kind: 'copy' }, { id: make(), kind: 'poke', distance: 3, adapt: true }] },
          { id: make(), kind: 'if', when: 'enemy', then: [{ id: make(), kind: 'attack' }] },
        ],
      };
  }
};
