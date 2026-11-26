import { MAX_BELT_LENGTH, MAX_PEEK_PATIENCE, MIN_BELT_LENGTH, MIN_PEEK_PATIENCE, STICKER_TYPES, isDirection, isPeekType } from '../core';
import type { BeltEntry, StickerType } from '../core';
import { LEVELS, STARTER_STICKERS } from './levels';
import { bestStars, starsFor } from './stars';
import type { MatchOutcome, Stars } from './stars';
import type { CampaignLevel } from './types';

/**
 * Campaign progress (campaign requirement 5, design section 6), as pure data and functions: the best result per
 * level and the last belt used there. Which levels and stickers are unlocked is DERIVED from it, never saved
 * (requirement 5.4). No storage here: `progressStorage.ts` reads and writes it.
 */

export const PROGRESS_VERSION = 1;

export interface LevelRecord {
  /** The best stars so far (0 when the level was played but not won). */
  readonly stars: Stars;
  /** The fewest rounds of any win, or null before the first win. */
  readonly bestRounds: number | null;
  /** The shortest winning belt, or null before the first win. */
  readonly bestLength: number | null;
  /** The belt of the last finished attempt (won or not), so Try again and coming back start from it. */
  readonly lastBelt: readonly BeltEntry[] | null;
}

export interface Progress {
  readonly version: typeof PROGRESS_VERSION;
  readonly levels: Readonly<Record<string, LevelRecord>>;
}

export const EMPTY_PROGRESS: Progress = { version: PROGRESS_VERSION, levels: {} };

const isStars = (n: unknown): n is Stars => n === 0 || n === 1 || n === 2 || n === 3;
const isPositiveInt = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 1;
const isStickerType = (v: unknown): v is StickerType => typeof v === 'string' && STICKER_TYPES.some((t) => t === v);
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

const isTries = (v: unknown): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= MIN_PEEK_PATIENCE && v <= MAX_PEEK_PATIENCE;

/** A saved belt, or null when it is not a valid belt (2 to 6 known stickers with known directions; a bad `patience` is dropped). */
export function parseBelt(value: unknown): BeltEntry[] | null {
  if (!Array.isArray(value) || value.length < MIN_BELT_LENGTH || value.length > MAX_BELT_LENGTH) return null;
  const belt: BeltEntry[] = [];
  for (const item of value) {
    if (!isRecord(item) || !isStickerType(item.type) || typeof item.direction !== 'string' || !isDirection(item.direction)) return null;
    // Own tries of a peek slot: kept when valid, dropped (never an error) when not.
    const own = isPeekType(item.type) && isTries(item.patience) ? { patience: item.patience } : {};
    belt.push({ type: item.type, direction: item.direction, ...own });
  }
  return belt;
}

function parseRecord(value: unknown): LevelRecord | null {
  if (!isRecord(value)) return null;
  const stars = isStars(value.stars) ? value.stars : 0;
  const won = stars > 0;
  return {
    stars,
    bestRounds: won && isPositiveInt(value.bestRounds) ? value.bestRounds : null,
    bestLength: won && isPositiveInt(value.bestLength) && value.bestLength <= MAX_BELT_LENGTH ? value.bestLength : null,
    lastBelt: parseBelt(value.lastBelt),
  };
}

/**
 * Turns whatever was saved into valid progress, and never throws. Missing, unreadable or another version: empty
 * progress. Unknown level ids and bad entries are dropped one by one; a bad field falls back to its empty value.
 */
export function parseProgress(raw: string | null, levels: readonly CampaignLevel[] = LEVELS): Progress {
  if (raw === null) return EMPTY_PROGRESS;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return EMPTY_PROGRESS;
  }
  if (!isRecord(data) || data.version !== PROGRESS_VERSION || !isRecord(data.levels)) return EMPTY_PROGRESS;
  const known = new Set(levels.map((l) => l.id));
  const out: Record<string, LevelRecord> = {};
  for (const [id, value] of Object.entries(data.levels)) {
    if (!known.has(id)) continue;
    const record = parseRecord(value);
    if (record) out[id] = record;
  }
  return { version: PROGRESS_VERSION, levels: out };
}

export const serializeProgress = (progress: Progress): string => JSON.stringify(progress);

const EMPTY_RECORD: LevelRecord = { stars: 0, bestRounds: null, bestLength: null, lastBelt: null };

/** The record for a level (an empty one when it was never played). */
export const recordOf = (progress: Progress, levelId: string): LevelRecord => progress.levels[levelId] ?? EMPTY_RECORD;

/**
 * The progress after a finished match on `level`: the belt is remembered; a win can only raise the stars and lower the
 * best rounds and the best belt length (requirement 5.1, never going down).
 */
export function recordResult(progress: Progress, level: CampaignLevel, outcome: MatchOutcome): Progress {
  const before = recordOf(progress, level.id);
  const won = outcome.winner === 'PLAYER';
  const stars = bestStars(before.stars, starsFor(level, outcome));
  const min = (a: number | null, b: number): number => (a === null ? b : Math.min(a, b));
  const next: LevelRecord = {
    stars,
    bestRounds: won ? min(before.bestRounds, outcome.rounds) : before.bestRounds,
    bestLength: won ? min(before.bestLength, outcome.belt.length) : before.bestLength,
    lastBelt: outcome.belt.map((e) => (e.patience === undefined ? { type: e.type, direction: e.direction } : { type: e.type, direction: e.direction, patience: e.patience })),
  };
  return { version: PROGRESS_VERSION, levels: { ...progress.levels, [level.id]: next } };
}

/** Remembers a belt for a level without a result (for example when the player leaves mid-edit). */
export function withLastBelt(progress: Progress, levelId: string, belt: readonly BeltEntry[]): Progress {
  const before = recordOf(progress, levelId);
  return { version: PROGRESS_VERSION, levels: { ...progress.levels, [levelId]: { ...before, lastBelt: belt.map((e) => ({ ...e })) } } };
}

const isWon = (progress: Progress, levelId: string): boolean => recordOf(progress, levelId).stars > 0;

/** The ids of the levels a player may start: level 1, and every level after a won one (requirement 5.2). */
export function unlockedLevels(progress: Progress, levels: readonly CampaignLevel[] = LEVELS): Set<string> {
  const open = new Set<string>();
  const ordered = [...levels].sort((a, b) => a.number - b.number);
  ordered.forEach((level, i) => {
    const previous = ordered[i - 1];
    if (i === 0 || (previous !== undefined && isWon(progress, previous.id))) open.add(level.id);
  });
  return open;
}

/** The starter stickers plus the `unlocks` of every won level (requirement 5.4). */
export function unlockedStickers(progress: Progress, levels: readonly CampaignLevel[] = LEVELS): Set<StickerType> {
  const stickers = new Set<StickerType>(STARTER_STICKERS);
  for (const level of levels) if (isWon(progress, level.id)) for (const t of level.unlocks) stickers.add(t);
  return stickers;
}

/** The stickers a player may use in a level: its `allowed` list cut to the unlocked set (requirement 5.5). */
export function usableStickers(progress: Progress, level: CampaignLevel, levels: readonly CampaignLevel[] = LEVELS): StickerType[] {
  const unlocked = unlockedStickers(progress, levels);
  return level.allowed.filter((t) => unlocked.has(t));
}

/** The level to highlight on the map: the first open level that is not won yet, else the last level. */
export function currentLevelId(progress: Progress, levels: readonly CampaignLevel[] = LEVELS): string | null {
  const open = unlockedLevels(progress, levels);
  const ordered = [...levels].sort((a, b) => a.number - b.number);
  return ordered.find((l) => open.has(l.id) && !isWon(progress, l.id))?.id ?? ordered.at(-1)?.id ?? null;
}

/** Stickers this result unlocks for the first time (for the "New sticker!" note). */
export function newlyUnlocked(before: Progress, after: Progress, levels: readonly CampaignLevel[] = LEVELS): StickerType[] {
  const was = unlockedStickers(before, levels);
  return [...unlockedStickers(after, levels)].filter((t) => !was.has(t));
}

/** A playback speed multiplier. The same 1 | 2 | 4 as the game store's `Speed`, written out so this file stays out of the store layer. */
export type UnlockableSpeed = 1 | 2 | 4;

/** The level that has to be won to play at each faster speed (earned speed: fast play is a reward, not a default). */
export const SPEED_UNLOCKS: Readonly<Record<2 | 4, string>> = { 2: 'C1-6', 4: 'C2-6' };

/** The fastest speed a player may use: 4 after winning C2-6, else 2 after winning C1-6, else 1. A win has at least 1 star. */
export function unlockedSpeeds(progress: Progress, levels: readonly CampaignLevel[] = LEVELS): UnlockableSpeed {
  const known = new Set(levels.map((l) => l.id));
  const open = (id: string): boolean => known.has(id) && isWon(progress, id);
  if (open(SPEED_UNLOCKS[4])) return 4;
  return open(SPEED_UNLOCKS[2]) ? 2 : 1;
}

/** The speed this result allows for the first time (for the "Faster play!" note), or null. */
export function newlyUnlockedSpeed(before: Progress, after: Progress, levels: readonly CampaignLevel[] = LEVELS): UnlockableSpeed | null {
  const was = unlockedSpeeds(before, levels);
  const now = unlockedSpeeds(after, levels);
  return now > was ? now : null;
}
