import { PRESETS } from '../../core/darwin';
import type { PresetId } from '../../core/darwin';
import type { SpeciesChoice } from '../../store/darwinStorage';

/** Helpers for the setup pickers (darwin-1961 task 7.2). */

export const choiceKey = (choice: SpeciesChoice): string => `${choice.kind}:${choice.id}`;

export const parseChoiceKey = (key: string): SpeciesChoice | null => {
  const at = key.indexOf(':');
  const kind = key.slice(0, at);
  const id = key.slice(at + 1);
  if (at < 0 || id === '') return null;
  if (kind === 'preset' && PRESETS.some((preset) => preset.id === id)) return { kind: 'preset', id: id as PresetId };
  if (kind === 'program') return { kind: 'program', id };
  return null;
};

/** The 10,000-cell original size gets 10,000,000 instructions when the time limit is still the default (design 8b). */
export const ORIGINAL_TIME_LIMIT = 10_000_000;
