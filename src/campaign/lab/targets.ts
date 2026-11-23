import { STICKER_TYPES } from '../../core';
import { LEVELS } from '../levels';
import type { LabArgs } from './cli';
import type { SearchTarget } from './search';

export interface LabTarget extends SearchTarget {
  /** What the command line calls it: the campaign level id, such as `C1-1`. */
  readonly id: string;
  readonly label: string;
}

/**
 * Everything the lab can search: the campaign levels (ids such as C1-1), each with its own `allowed` stickers, or the
 * stickers from the command line when `--stickers` is given (`all` is every sticker), to try a level with another
 * toolbox. The four old presets (L1 to L4) are no longer targets: the old Levels are gone (D115).
 */
export function labTargets(args: Pick<LabArgs, 'stickers'> = {}): LabTarget[] {
  const override = args.stickers === 'all' ? STICKER_TYPES : args.stickers;
  return LEVELS.map((level) => ({
    id: level.id,
    label: `Level ${level.number} ${level.name} (${level.id})`,
    match: level.match,
    allowed: override ?? level.allowed,
  }));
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
