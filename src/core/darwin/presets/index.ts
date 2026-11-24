import { assemble, type AssembleResult } from '../assemble';
import { DEFAULT_ARENA_SIZE, DEFAULT_PROTECTED_LIMIT, sizeCap } from '../types';
import { hunterSource } from './hunter';
import { replicatorSource } from './replicator';
import { virusSource } from './virus';

/**
 * The preset species (requirement 9, design 7). The paper gives no code for them, so these are our
 * reconstructions, written to behave the way the paper describes. Each source depends on the protected-cell
 * limit of the game: a preset protects as many of its chosen cells as the limit allows.
 */
export type PresetId = 'virus' | 'replicator' | 'hunter';

export interface Preset {
  readonly id: PresetId;
  readonly name: string;
  /** One line from the story of the game, for the Library. */
  readonly story: string;
  /** How many cells it protects when the limit allows. */
  readonly wantsProtected: number;
  source(protectedLimit: number): string;
}

export const PRESETS: readonly Preset[] = [
  {
    id: 'virus',
    name: 'Hard-shell Virus',
    story: "After McIlroy's 15-cell killer: it can probe and kill but not reproduce, and every cell is protected, so it cannot be killed while the limit is 15 or more.",
    wantsProtected: 15,
    source: virusSource,
  },
  {
    id: 'replicator',
    name: 'Replicator',
    story: 'The smallest kind of creature in the paper that loops through memory and does all three jobs: it looks, it kills, and it copies itself into free space.',
    wantsProtected: 6,
    source: replicatorSource,
  },
  {
    id: 'hunter',
    name: 'Adaptive Hunter',
    story: "After Morris's 44-cell winner: it pokes a little way into each creature it finds, keeps a distance that kills, and changes it after losing control. Its copies inherit the distance.",
    wantsProtected: 12,
    source: hunterSource,
  },
];

export const presetById = (id: PresetId): Preset => {
  const preset = PRESETS.find((entry) => entry.id === id);
  if (preset === undefined) throw new RangeError(`unknown preset ${id}`);
  return preset;
};

/** Assembles a preset for a game with these limits. */
export const assemblePreset = (
  id: PresetId,
  protectedLimit: number = DEFAULT_PROTECTED_LIMIT,
  arenaSize: number = DEFAULT_ARENA_SIZE,
): AssembleResult => assemble(presetById(id).source(protectedLimit), { protectedLimit, arenaSize, sizeCap: sizeCap(arenaSize) });

export { protectLine } from './protect';
