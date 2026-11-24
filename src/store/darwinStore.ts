import { create } from 'zustand';
import type { GameEventKind } from '../core/darwin';
import { subscribeWithSelector } from 'zustand/middleware';
import { DEFAULT_SETUP, MAX_PROGRAM_NAME, MAX_PROGRAMS, MAX_SEED, type DarwinSetup, type DarwinStorage, type SavedProgram, type SpeciesChoice } from './darwinStorage';

/**
 * The Darwin 1961 store (design 6 and 10): the saved programs, the setup, and a throttled view of the running game.
 * The game itself is never in here: it lives in the runner (`darwinRunner.ts`), which writes `view` at most 15
 * times a second. Nothing in this store runs the engine.
 */

export type PlaybackStatus = 'idle' | 'running' | 'paused' | 'finished';

export interface DarwinView {
  readonly status: PlaybackStatus;
  /** Instructions per second; `Infinity` is "as fast as possible". */
  readonly speed: number;
  readonly t: number;
  readonly timeLimit: number;
  readonly names: readonly string[];
  readonly cells: readonly number[];
  readonly alive: readonly number[];
  /** Species number of the individual in control, or null. */
  readonly control: number | null;
  readonly summary: string;
  readonly result: string | null;
  /** The latest events as plain lines, newest last. */
  readonly recent: readonly string[];
  /** The highest instruction count reached so far (the timeline's end). */
  readonly frontier: number;
  /** Events recorded, and events dropped by the cap. */
  readonly eventCount: number;
  readonly droppedEvents: number;
  /** Goes up every time the view is written, so a drawing can tell it is stale. */
  readonly version: number;
}

export const EMPTY_VIEW: DarwinView = {
  status: 'idle',
  speed: 100,
  t: 0,
  timeLimit: 0,
  names: [],
  cells: [],
  alive: [],
  control: null,
  summary: '',
  result: null,
  recent: [],
  frontier: 0,
  eventCount: 0,
  droppedEvents: 0,
  version: 0,
};

export interface DarwinState {
  readonly programs: readonly SavedProgram[];
  readonly setup: DarwinSetup;
  readonly seenIntro: boolean;
  /** Why the last "New game" could not start, in plain words (empty when it could). */
  readonly setupProblems: readonly string[];
  readonly view: DarwinView;
  /** The selected cell of the arena (inspector and keyboard cursor), or null. */
  readonly cursor: number | null;
  /** Pause a running game when one of these happens (requirement 10.7). Not saved. */
  readonly pauseOn: readonly GameEventKind[];
  /** Keep PROBE events in the log (many; capped, design 5). Not saved. */
  readonly recordProbes: boolean;

  setSetup(patch: Partial<Omit<DarwinSetup, 'choices'>>): void;
  setChoice(slot: 0 | 1, choice: SpeciesChoice): void;
  randomSeed(): void;
  addProgram(name: string, text: string): string | null;
  updateProgram(id: string, patch: { name?: string; text?: string }): void;
  duplicateProgram(id: string): string | null;
  deleteProgram(id: string): void;
  markIntroSeen(): void;
  setSetupProblems(problems: readonly string[]): void;
  setView(patch: Partial<Omit<DarwinView, 'version'>>): void;
  setCursor(cell: number | null): void;
  setPauseOn(kinds: readonly GameEventKind[]): void;
  setRecordProbes(on: boolean): void;
  /** Back to the first-launch state (Reset saved data). */
  reset(): void;
}

export interface DarwinStoreDeps {
  readonly storage: DarwinStorage;
  /** A number in [0, 1); injectable for tests. */
  readonly random: () => number;
  readonly now: () => number;
}

const cleanName = (name: string): string => {
  const trimmed = name.trim().slice(0, MAX_PROGRAM_NAME);
  return trimmed === '' ? 'Untitled' : trimmed;
};

export const createDarwinStore = ({ storage, random, now }: DarwinStoreDeps) => {
  const newSeed = (): number => 1 + Math.floor(random() * MAX_SEED);
  const initialSetup = (): DarwinSetup => storage.loadSetup() ?? { ...DEFAULT_SETUP, seed: newSeed() };
  let idCounter = 0;
  const newId = (): string => {
    idCounter += 1;
    return `p${now().toString(36)}${idCounter.toString(36)}${Math.floor(random() * 1e6).toString(36)}`;
  };

  return create<DarwinState>()(
    subscribeWithSelector((set, get) => {
      const writePrograms = (programs: readonly SavedProgram[]): void => {
        set({ programs });
        storage.savePrograms(programs);
      };
      const writeSetup = (setup: DarwinSetup): void => {
        set({ setup });
        storage.saveSetup(setup);
      };
      return {
        programs: storage.loadPrograms(),
        setup: initialSetup(),
        seenIntro: storage.loadSeenIntro(),
        setupProblems: [],
        view: EMPTY_VIEW,
        cursor: null,
        pauseOn: [],
        recordProbes: false,

        setSetup(patch) {
          writeSetup({ ...get().setup, ...patch });
        },
        setChoice(slot, choice) {
          const choices: [SpeciesChoice, SpeciesChoice] = [...get().setup.choices];
          choices[slot] = choice;
          writeSetup({ ...get().setup, choices });
        },
        randomSeed() {
          writeSetup({ ...get().setup, seed: newSeed() });
        },
        addProgram(name, text) {
          if (get().programs.length >= MAX_PROGRAMS) return null;
          const program: SavedProgram = { id: newId(), name: cleanName(name), text, updatedAt: now() };
          writePrograms([...get().programs, program]);
          return program.id;
        },
        updateProgram(id, patch) {
          writePrograms(
            get().programs.map((program) =>
              program.id !== id
                ? program
                : {
                    ...program,
                    name: patch.name === undefined ? program.name : cleanName(patch.name),
                    text: patch.text ?? program.text,
                    updatedAt: now(),
                  },
            ),
          );
        },
        duplicateProgram(id) {
          const original = get().programs.find((program) => program.id === id);
          if (original === undefined) return null;
          return get().addProgram(`${original.name} copy`, original.text);
        },
        deleteProgram(id) {
          writePrograms(get().programs.filter((program) => program.id !== id));
          // A slot that played the deleted program falls back to the default for that slot.
          const { choices } = get().setup;
          if (choices.some((choice) => choice.kind === 'program' && choice.id === id)) {
            const next = choices.map((choice, slot) => (choice.kind === 'program' && choice.id === id ? DEFAULT_SETUP.choices[slot] : choice)) as [
              SpeciesChoice,
              SpeciesChoice,
            ];
            writeSetup({ ...get().setup, choices: next });
          }
        },
        markIntroSeen() {
          set({ seenIntro: true });
          storage.saveSeenIntro(true);
        },
        setSetupProblems(problems) {
          set({ setupProblems: problems });
        },
        setView(patch) {
          set((state) => ({ view: { ...state.view, ...patch, version: state.view.version + 1 } }));
        },
        setCursor(cell) {
          if (get().cursor !== cell) set({ cursor: cell });
        },
        setPauseOn(kinds) {
          set({ pauseOn: [...new Set(kinds)] });
        },
        setRecordProbes(on) {
          set({ recordProbes: on });
        },
        reset() {
          set({
            programs: [],
            setup: { ...DEFAULT_SETUP, seed: newSeed() },
            seenIntro: false,
            setupProblems: [],
            view: EMPTY_VIEW,
            cursor: null,
            pauseOn: [],
            recordProbes: false,
          });
        },
      };
    }),
  );
};

export type DarwinStore = ReturnType<typeof createDarwinStore>;
