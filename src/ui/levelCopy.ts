import { OPPONENT_PRESETS } from '../core';

/**
 * Theme-neutral level names and descriptions (decision D14). `src/core/presets.ts` still names the
 * opponents after animals that appear in neither theme ("Sleepy Blob", "Bunny Swarm"), and `src/core`
 * must not be edited, so the UI shows these instead. One set serves both themes: the text never
 * changes when the theme does. A missing override falls back to the core text.
 */
export interface LevelCopy {
  readonly name?: string;
  readonly description?: string;
}

/** Keyed by the preset `id` in `src/core/presets.ts`. A test checks that every preset is listed. */
export const LEVEL_COPY: Readonly<Record<string, LevelCopy>> = {
  SLEEPY_BLOB: { name: 'Sleepyhead' },
  BUNNY_SWARM: { name: 'Copy Crowd', description: 'Lots of buddies! They multiply and bonk.' },
  LIL_BONKER: {},
  SNEAKY_FOX: { name: 'Sneaky Snoop', description: 'Sneaks around, bonks, then makes more buddies.' },
};

const presetOf = (id: string) => OPPONENT_PRESETS.find((p) => p.id === id);

/** The level's display name: the override, else the core name. `id` is the preset id (e.g. `SLEEPY_BLOB`). */
export const levelName = (id: string): string => LEVEL_COPY[id]?.name ?? presetOf(id)?.name ?? id;

/** The level's display description: the override, else the core text. */
export const levelDescription = (id: string): string => LEVEL_COPY[id]?.description ?? presetOf(id)?.description ?? '';