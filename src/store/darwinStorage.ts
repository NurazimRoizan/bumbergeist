import {
  ARENA_SIZES,
  DEFAULT_ARENA_SIZE,
  DEFAULT_LOOP_LIMIT,
  DEFAULT_PROTECTED_LIMIT,
  DEFAULT_TIME_LIMIT,
  PROTECTED_LIMITS,
  TIME_LIMITS,
  MAX_BRAIN_JSON,
  parseBrain,
} from '../core/darwin';
import type { Brain, PresetId } from '../core/darwin';
import type { SafeStorage } from './keyValueStorage';

/**
 * What the Darwin 1961 mode saves on the device (requirement 8.5, design 10). Every key starts with `bumbergeist.`
 * so "Reset saved data" clears it. Parsing never throws: a missing, corrupt or older value gives the defaults,
 * and bad entries are dropped one by one.
 */
export const DARWIN_KEYS = {
  programs: 'bumbergeist.darwin.programs',
  setup: 'bumbergeist.darwin.setup',
  seenIntro: 'bumbergeist.darwin.seenIntro',
  progress: 'bumbergeist.darwin.progress',
} as const;

/** Where the player is (spec `darwin-playable`, requirement 1.5, 4.7): stars, the coach, and where they left off. */
export type DarwinTab = 'play' | 'build';
export interface DarwinProgress {
  /** Best stars per mission id, 1 to 3 (missions never played are absent). */
  readonly stars: Readonly<Record<string, 1 | 2 | 3>>;
  readonly coachDone: boolean;
  readonly lastTab: DarwinTab;
  readonly lastCreature: string | null;
  readonly lastMission: string | null;
}

export const EMPTY_PROGRESS: DarwinProgress = { stars: {}, coachDone: false, lastTab: 'play', lastCreature: null, lastMission: null };

const MAX_ID = 64;

export const parseProgress = (raw: string | null): DarwinProgress => {
  const data = parseJson(raw);
  if (!isRecord(data) || data.version !== VERSION) return EMPTY_PROGRESS;
  const stars: Record<string, 1 | 2 | 3> = {};
  if (isRecord(data.stars)) {
    for (const [id, value] of Object.entries(data.stars)) {
      if (id.length <= MAX_ID && (value === 1 || value === 2 || value === 3)) stars[id] = value;
    }
  }
  const id = (value: unknown): string | null => (typeof value === 'string' && value !== '' && value.length <= MAX_ID ? value : null);
  return {
    stars,
    coachDone: data.coachDone === true,
    lastTab: data.lastTab === 'build' ? 'build' : 'play',
    lastCreature: id(data.lastCreature),
    lastMission: id(data.lastMission),
  };
};

export const serializeProgress = (progress: DarwinProgress): string => JSON.stringify({ version: VERSION, ...progress });

const VERSION = 1;
export const MAX_PROGRAMS = 100;
export const MAX_PROGRAM_TEXT = 20_000;
export const MAX_PROGRAM_NAME = 40;
export const PRESET_IDS: readonly PresetId[] = ['virus', 'replicator', 'hunter'];

export interface SavedProgram {
  readonly id: string;
  readonly name: string;
  /** The source text. For a creature built from blocks, the last compile (for export and older builds). */
  readonly text: string;
  readonly updatedAt: number;
  /** The blocks, when the creature was built in the workshop (spec `darwin-playable`). Absent for a Code creature. */
  readonly brain?: Brain;
}

/** Which program plays in a slot: a preset, or one of the player's saved programs. */
export type SpeciesChoice = { readonly kind: 'preset'; readonly id: PresetId } | { readonly kind: 'program'; readonly id: string };

export interface DarwinSetup {
  readonly choices: readonly [SpeciesChoice, SpeciesChoice];
  readonly arenaSize: number;
  readonly protectedLimit: number;
  readonly timeLimit: number;
  readonly loopLimit: number;
  readonly seed: number;
}

export const LOOP_LIMITS: readonly number[] = [500, 2000, 10_000];
export const MAX_SEED = 999_999;

/** The first game (requirement 10.1): the Replicator template against the Adaptive Hunter. The seed is replaced by a random one. */
export const DEFAULT_SETUP: DarwinSetup = {
  choices: [
    { kind: 'preset', id: 'replicator' },
    { kind: 'preset', id: 'hunter' },
  ],
  arenaSize: DEFAULT_ARENA_SIZE,
  protectedLimit: DEFAULT_PROTECTED_LIMIT,
  timeLimit: DEFAULT_TIME_LIMIT,
  loopLimit: DEFAULT_LOOP_LIMIT,
  seed: 1,
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

const parseJson = (raw: string | null): unknown => {
  if (raw === null) return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
};

const parseProgram = (value: unknown): SavedProgram | null => {
  if (!isRecord(value)) return null;
  const { id, name, text, updatedAt } = value;
  if (typeof id !== 'string' || id === '' || id.length > 64) return null;
  if (typeof name !== 'string' || typeof text !== 'string' || text.length > MAX_PROGRAM_TEXT) return null;
  const cleanName = name.trim().slice(0, MAX_PROGRAM_NAME);
  // A broken brain is dropped; the text stays, so the creature still plays as a Code creature.
  const brain = value.brain !== undefined && JSON.stringify(value.brain).length <= MAX_BRAIN_JSON ? parseBrain(value.brain) : null;
  const program: SavedProgram = {
    id,
    name: cleanName === '' ? 'Untitled' : cleanName,
    text,
    updatedAt: typeof updatedAt === 'number' && Number.isFinite(updatedAt) ? updatedAt : 0,
  };
  return brain === null ? program : { ...program, brain };
};

export const parsePrograms = (raw: string | null): SavedProgram[] => {
  const data = parseJson(raw);
  if (!isRecord(data) || data.version !== VERSION || !Array.isArray(data.programs)) return [];
  const seen = new Set<string>();
  const programs: SavedProgram[] = [];
  for (const entry of data.programs) {
    const program = parseProgram(entry);
    if (program === null || seen.has(program.id)) continue;
    seen.add(program.id);
    programs.push(program);
    if (programs.length >= MAX_PROGRAMS) break;
  }
  return programs;
};

export const serializePrograms = (programs: readonly SavedProgram[]): string => JSON.stringify({ version: VERSION, programs });

const parseChoice = (value: unknown): SpeciesChoice | null => {
  if (!isRecord(value)) return null;
  if (value.kind === 'preset' && PRESET_IDS.includes(value.id as PresetId)) return { kind: 'preset', id: value.id as PresetId };
  if (value.kind === 'program' && typeof value.id === 'string' && value.id !== '') return { kind: 'program', id: value.id };
  return null;
};

const pick = (value: unknown, allowed: readonly number[], fallback: number): number =>
  typeof value === 'number' && allowed.includes(value) ? value : fallback;

export const parseSetup = (raw: string | null): DarwinSetup | null => {
  const data = parseJson(raw);
  if (!isRecord(data) || data.version !== VERSION) return null;
  const choices = Array.isArray(data.choices) ? data.choices.map(parseChoice) : [];
  const seed = typeof data.seed === 'number' && Number.isInteger(data.seed) && data.seed >= 0 && data.seed <= MAX_SEED ? data.seed : DEFAULT_SETUP.seed;
  return {
    choices: [choices[0] ?? DEFAULT_SETUP.choices[0], choices[1] ?? DEFAULT_SETUP.choices[1]],
    arenaSize: pick(data.arenaSize, ARENA_SIZES, DEFAULT_SETUP.arenaSize),
    protectedLimit: pick(data.protectedLimit, PROTECTED_LIMITS, DEFAULT_SETUP.protectedLimit),
    timeLimit: pick(data.timeLimit, TIME_LIMITS, DEFAULT_SETUP.timeLimit),
    loopLimit: pick(data.loopLimit, LOOP_LIMITS, DEFAULT_SETUP.loopLimit),
    seed,
  };
};

export const serializeSetup = (setup: DarwinSetup): string => JSON.stringify({ version: VERSION, ...setup });

export interface DarwinStorage {
  loadPrograms(): SavedProgram[];
  savePrograms(programs: readonly SavedProgram[]): boolean;
  /** The saved setup, or null when there is none (the caller then picks a random seed). */
  loadSetup(): DarwinSetup | null;
  saveSetup(setup: DarwinSetup): boolean;
  loadSeenIntro(): boolean;
  saveSeenIntro(seen: boolean): boolean;
  loadProgress(): DarwinProgress;
  saveProgress(progress: DarwinProgress): boolean;
}

export const createDarwinStorage = (storage: SafeStorage): DarwinStorage => ({
  loadPrograms: () => parsePrograms(storage.get(DARWIN_KEYS.programs)),
  savePrograms: (programs) => storage.set(DARWIN_KEYS.programs, serializePrograms(programs)),
  loadSetup: () => parseSetup(storage.get(DARWIN_KEYS.setup)),
  saveSetup: (setup) => storage.set(DARWIN_KEYS.setup, serializeSetup(setup)),
  loadSeenIntro: () => storage.get(DARWIN_KEYS.seenIntro) === '1',
  saveSeenIntro: (seen) => storage.set(DARWIN_KEYS.seenIntro, seen ? '1' : '0'),
  loadProgress: () => parseProgress(storage.get(DARWIN_KEYS.progress)),
  saveProgress: (progress) => storage.set(DARWIN_KEYS.progress, serializeProgress(progress)),
});
