import { makeBelt } from './stickers';
import type { BeltEntry, Sticker, StickerType } from './types';

export interface OpponentPreset {
  readonly level: 1 | 2 | 3 | 4;
  readonly id: string;
  readonly name: string;
  /** Kid-friendly blurb. Must not claim any opponent is unbeatable. */
  readonly description: string;
  /** Plain types use each sticker's default direction; entries choose one. */
  readonly belt: readonly (StickerType | BeltEntry)[];
}

export const OPPONENT_PRESETS: readonly OpponentPreset[] = [
  {
    level: 1,
    id: 'SLEEPY_BLOB',
    name: 'Sleepy Blob',
    description: 'Sleepy and shy. It forgot its hammer!',
    belt: ['PEEK_HOP', 'SHELL_HIDE', 'CLONE_EGG'],
  },
  {
    level: 2,
    id: 'BUNNY_SWARM',
    name: 'Bunny Swarm',
    description: 'Lots of bunnies! They multiply and bonk.',
    // v2: the second Frog Peek looks up. With both looking right, the Enemy's wider Frog Peek coverage
    // beat the starter belt; see docs/balance-report-v2.md.
    belt: ['PEEK_HOP', { type: 'PEEK_HOP', direction: 'UP' }, 'CLONE_EGG', 'BONK_HAMMER'],
  },
  {
    level: 3,
    id: 'LIL_BONKER',
    name: "Lil' Bonker",
    description: 'Tiny and tricky!',
    // v2.1: a Chase Hop makes Lil' Bonker walk up to what it spots (Bonk only reaches 3 tiles).
    belt: ['PEEK_FAR', 'BOOT_CHASE', 'BONK_HAMMER'],
  },
  {
    level: 4,
    id: 'SNEAKY_FOX',
    name: 'Sneaky Fox',
    description: 'Sneaks around, bonks, then makes more foxes.',
    // v2.1: the second Peek became a Chase Hop, so the Fox really does sneak up on you.
    belt: ['PEEK_FAR', 'BOOT_CHASE', 'BONK_HAMMER', 'CLONE_EGG'],
  },
];

export const getPresetBelt = (preset: OpponentPreset): Sticker[] => makeBelt(preset.belt);
