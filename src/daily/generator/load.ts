import { DAILY_LABELS, validatePuzzle } from '../puzzle';
import type { DailyPuzzle } from '../puzzle';

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Reads a pool file back (used to continue a run, and by the pool test). Throws with a plain message when the text is
 * not a list of well-formed puzzles: a pool file is committed data, so a broken one should stop the command, not be
 * quietly repaired.
 */
export function parsePoolJson(text: string): DailyPuzzle[] {
  const data: unknown = JSON.parse(text);
  if (!Array.isArray(data)) throw new Error('the pool file is not a list');
  return data.map((item, i): DailyPuzzle => {
    if (
      !isRecord(item) ||
      typeof item.id !== 'string' ||
      typeof item.seed !== 'number' ||
      typeof item.label !== 'string' ||
      !DAILY_LABELS.some((l) => l === item.label) ||
      !isRecord(item.match) ||
      !isRecord(item.rules) ||
      !Array.isArray(item.startBelt) ||
      !Array.isArray(item.solution) ||
      !isRecord(item.par)
    ) {
      throw new Error(`pool entry ${i + 1} is not a puzzle`);
    }
    const puzzle = item as unknown as DailyPuzzle;
    const problems = validatePuzzle(puzzle);
    if (problems.length > 0) throw new Error(`pool entry ${i + 1} is not valid: ${problems.join('; ')}`);
    return puzzle;
  });
}
