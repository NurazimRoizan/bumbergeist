import { OPPONENT_PRESETS, STICKER_TYPES } from '../../core';
import { LEVELS, STARTER_STICKERS } from '../levels';
import { presetMatch } from '../presetMatch';
import type { LabArgs } from './cli';
import type { SearchTarget } from './search';

export interface LabTarget extends SearchTarget {
  /** What the command line calls it: `L1` to `L4`, later the campaign level ids. */
  readonly id: string;
  readonly label: string;
}

/**
 * Everything the lab can search: the four core presets (ids L1 to L4, with the sticker set from the command line, the
 * starter set by default) and then the campaign levels (ids such as C1-1, with their own `allowed` sets).
 */
export function labTargets(args: Pick<LabArgs, 'stickers'> = {}): LabTarget[] {
  const allowed = args.stickers === 'all' ? STICKER_TYPES : (args.stickers ?? STARTER_STICKERS);
  const presets = OPPONENT_PRESETS.map((preset) => ({
    id: `L${preset.level}`,
    label: `L${preset.level} ${preset.name}`,
    match: presetMatch(preset),
    allowed,
  }));
  const levels = LEVELS.map((level) => ({ id: level.id, label: `Level ${level.number} ${level.name} (${level.id})`, match: level.match, allowed: level.allowed }));
  return [...presets, ...levels];
}

/** The targets the command line asked for, in the order asked; every target when none was named. Unknown ids are returned apart. */
export function pickTargets(all: readonly LabTarget[], ids: readonly string[]): { targets: LabTarget[]; unknown: string[] } {
  if (ids.length === 0) return { targets: [...all], unknown: [] };
  const targets: LabTarget[] = [];
  const unknown: string[] = [];
  for (const id of ids) {
    const found = all.find((t) => t.id.toLowerCase() === id.toLowerCase());
    if (found) targets.push(found);
    else unknown.push(id);
  }
  return { targets, unknown };
}
