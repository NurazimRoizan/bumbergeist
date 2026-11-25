import { create } from 'zustand';
import { compile, idMakerAfter, sizeCap, starterBrain } from '../core/darwin';
import type { Brain, GameEventKind } from '../core/darwin';
import { subscribeWithSelector } from 'zustand/middleware';
import { DEFAULT_SETUP, EMPTY_PROGRESS, MAX_PROGRAM_NAME, MAX_PROGRAMS, MAX_SEED, type DarwinProgress, type DarwinSetup, type DarwinStorage, type SavedProgram, type SpeciesChoice } from './darwinStorage';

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
  /** The program in the editor. Kept in memory for the session, so leaving the screen keeps unsaved work (requirement 8.6). */
  readonly editor: EditorState;

  setSetup(patch: Partial<Omit<DarwinSetup, 'choices'>>): void;
  setChoice(slot: 0 | 1, choice: SpeciesChoice): void;
  randomSeed(): void;
  /** The first game again (requirement 10.1), with a new random seed. */
  resetSetup(): void;
  addProgram(name: string, text: string, brain?: Brain): string | null;
  updateProgram(id: string, patch: { name?: string; text?: string; brain?: Brain }): void;
  duplicateProgram(id: string): string | null;
  deleteProgram(id: string): void;
  markIntroSeen(): void;
  setSetupProblems(problems: readonly string[]): void;
  setView(patch: Partial<Omit<DarwinView, 'version'>>): void;
  setCursor(cell: number | null): void;
  setPauseOn(kinds: readonly GameEventKind[]): void;
  setRecordProbes(on: boolean): void;
  setEditorText(text: string): void;
  setEditorName(name: string): void;
  /** Opens a saved program, or a new one from the template when `id` is null. Unsaved changes are lost: ask first. */
  openInEditor(id: string | null, template?: string): void;
  /** Saves the editor: updates its program, or adds a new one. Returns the program id, or null when full. */
  saveEditor(asNew?: boolean): string | null;
  /** Back to the first-launch state (Reset saved data). */
  reset(): void;

  /** The workshop (spec `darwin-playable`, design 6): which creature is open, and its undo history. */
  readonly workshop: WorkshopState;
  /** Makes a creature from the starter brain (or the given one) and opens it. Returns its id, or null when full. */
  newCreature(brain?: Brain): string | null;
  openCreature(id: string | null): void;
  /** Applies an edit to the open creature's brain, saves it, and records it for undo. */
  editBrain(change: (brain: Brain) => Brain): void;
  undoBrain(): void;
  redoBrain(): void;
  /** The text of a brain for the current setup, or null when it cannot be built. */
  brainText(brain: Brain): string | null;
  /** The block selected in the workshop (also set by "Show me" on a result). Not saved. */
  readonly selectedBlock: string | null;
  selectBlock(id: string | null): void;

  /** Stars, the coach and where the player left off (saved). */
  readonly progress: DarwinProgress;
  /** The mission of the game in the arena, or null for a free game (not saved; `progress.lastMission` is). */
  readonly mission: string | null;
  setMission(id: string | null): void;
  /** Keeps the best stars of a mission. Returns true when they are a new best. */
  recordStars(id: string, stars: number): boolean;
  setProgress(patch: Partial<Omit<DarwinProgress, 'stars'>>): void;
}

export const UNDO_STEPS = 50;

export interface WorkshopState {
  readonly programId: string | null;
  readonly past: readonly Brain[];
  readonly future: readonly Brain[];
}

export interface EditorState {
  /** The saved program being edited, or null for one not saved yet. */
  readonly programId: string | null;
  readonly name: string;
  readonly text: string;
  /** What was last saved (or opened), to tell when there are unsaved changes. */
  readonly savedName: string;
  readonly savedText: string;
}

export const NEW_PROGRAM_NAME = 'My program';

const EMPTY_WORKSHOP: WorkshopState = { programId: null, past: [], future: [] };

export interface DarwinStoreDeps {
  /** The text of a new program (the Replicator template). */
  readonly template?: string;
  readonly storage: DarwinStorage;
  /** A number in [0, 1); injectable for tests. */
  readonly random: () => number;
  readonly now: () => number;
}

const cleanName = (name: string): string => {
  const trimmed = name.trim().slice(0, MAX_PROGRAM_NAME);
  return trimmed === '' ? 'Untitled' : trimmed;
};

export const createDarwinStore = ({ storage, random, now, template = '' }: DarwinStoreDeps) => {
  const newEditor = (text: string): EditorState => ({ programId: null, name: NEW_PROGRAM_NAME, text, savedName: '', savedText: '' });
  const newSeed = (): number => 1 + Math.floor(random() * MAX_SEED);
  const initialSetup = (): DarwinSetup => storage.loadSetup() ?? { ...DEFAULT_SETUP, seed: newSeed() };
  let idCounter = 0;
  const newId = (): string => {
    idCounter += 1;
    return `p${now().toString(36)}${idCounter.toString(36)}${Math.floor(random() * 1e6).toString(36)}`;
  };

  return create<DarwinState>()(
    subscribeWithSelector((set, get) => {
      const savedPrograms = storage.loadPrograms();
      const savedProgress = storage.loadProgress();
      // Back where the player left off (requirement 1.5): the last creature opens in the workshop.
      const last = savedPrograms.find((program) => program.id === savedProgress.lastCreature && program.brain !== undefined);
      const firstWorkshop: WorkshopState = last === undefined ? EMPTY_WORKSHOP : { programId: last.id, past: [], future: [] };
      const writePrograms = (programs: readonly SavedProgram[]): void => {
        set({ programs });
        storage.savePrograms(programs);
      };
      const writeSetup = (setup: DarwinSetup): void => {
        set({ setup });
        storage.saveSetup(setup);
      };
      /** Saves a brain and its text for the current setup; a brain that cannot be built keeps the last good text. */
      const saveBrain = (program: SavedProgram, brain: Brain): void => {
        const text = get().brainText(brain);
        get().updateProgram(program.id, { brain, name: brain.name, ...(text === null ? {} : { text }) });
      };
      return {
        programs: savedPrograms,
        setup: initialSetup(),
        seenIntro: storage.loadSeenIntro(),
        setupProblems: [],
        view: EMPTY_VIEW,
        cursor: null,
        pauseOn: [],
        recordProbes: false,
        editor: newEditor(template),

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
        resetSetup() {
          writeSetup({ ...DEFAULT_SETUP, seed: newSeed() });
        },
        addProgram(name, text, brain) {
          if (get().programs.length >= MAX_PROGRAMS) return null;
          const base: SavedProgram = { id: newId(), name: cleanName(name), text, updatedAt: now() };
          const program: SavedProgram = brain === undefined ? base : { ...base, brain };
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
                    ...(patch.brain === undefined ? {} : { brain: patch.brain }),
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
          return get().addProgram(`${original.name} copy`, original.text, original.brain);
        },
        deleteProgram(id) {
          writePrograms(get().programs.filter((program) => program.id !== id));
          if (get().workshop.programId === id) set({ workshop: EMPTY_WORKSHOP });
          // The editor keeps the text, now as a program that is not saved.
          if (get().editor.programId === id) set((state) => ({ editor: { ...state.editor, programId: null, savedName: '', savedText: '' } }));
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
        setEditorText(text) {
          set((state) => ({ editor: { ...state.editor, text } }));
        },
        setEditorName(name) {
          set((state) => ({ editor: { ...state.editor, name: name.slice(0, MAX_PROGRAM_NAME) } }));
        },
        openInEditor(id, text = template) {
          const program = id === null ? undefined : get().programs.find((entry) => entry.id === id);
          if (program === undefined) {
            set({ editor: newEditor(text) });
            return;
          }
          set({ editor: { programId: program.id, name: program.name, text: program.text, savedName: program.name, savedText: program.text } });
        },
        saveEditor(asNew = false) {
          const { editor, programs } = get();
          const existing = asNew || editor.programId === null ? undefined : programs.find((program) => program.id === editor.programId);
          let id: string | null;
          if (existing === undefined) {
            id = get().addProgram(asNew && editor.programId !== null ? `${editor.name} copy` : editor.name, editor.text);
          } else {
            get().updateProgram(existing.id, { name: editor.name, text: editor.text });
            id = existing.id;
          }
          if (id === null) return null;
          const saved = get().programs.find((program) => program.id === id);
          if (saved !== undefined) set({ editor: { programId: id, name: saved.name, text: saved.text, savedName: saved.name, savedText: saved.text } });
          return id;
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
            editor: newEditor(template),
            workshop: EMPTY_WORKSHOP,
            selectedBlock: null,
            progress: EMPTY_PROGRESS,
            mission: null,
          });
        },

        progress: savedProgress,
        mission: null,
        setMission(id) {
          set({ mission: id });
          // Leaving a mission clears it too, so the next visit opens a free game (requirement 1.5).
          if (get().progress.lastMission !== id) get().setProgress({ lastMission: id });
        },
        recordStars(id, stars) {
          const { progress } = get();
          const best = progress.stars[id] ?? 0;
          if (stars <= best || stars < 1 || stars > 3) return false;
          const next: DarwinProgress = { ...progress, stars: { ...progress.stars, [id]: stars as 1 | 2 | 3 } };
          set({ progress: next });
          storage.saveProgress(next);
          return true;
        },
        setProgress(patch) {
          const next: DarwinProgress = { ...get().progress, ...patch };
          set({ progress: next });
          storage.saveProgress(next);
        },

        workshop: firstWorkshop,
        selectedBlock: null,
        selectBlock(id) {
          if (get().selectedBlock !== id) set({ selectedBlock: id });
        },
        brainText(brain) {
          const { setup } = get();
          const result = compile(brain, { protectedLimit: setup.protectedLimit, sizeCap: sizeCap(setup.arenaSize) });
          return result.ok ? result.text : null;
        },
        newCreature(brain) {
          const next = brain ?? starterBrain(idMakerAfter({ name: '', hide: 0, steps: [] }));
          const id = get().addProgram(next.name, get().brainText(next) ?? '', next);
          if (id !== null) {
            set({ workshop: { programId: id, past: [], future: [] } });
            get().setProgress({ lastCreature: id });
          }
          return id;
        },
        openCreature(id) {
          const program = id === null ? undefined : get().programs.find((entry) => entry.id === id);
          set({ workshop: program?.brain === undefined ? EMPTY_WORKSHOP : { programId: program.id, past: [], future: [] } });
          if (program?.brain !== undefined) get().setProgress({ lastCreature: program.id });
        },
        editBrain(change) {
          const { workshop, programs } = get();
          const program = programs.find((entry) => entry.id === workshop.programId);
          if (program?.brain === undefined) return;
          const next = change(program.brain);
          if (next === program.brain) return;
          saveBrain(program, next);
          set({ workshop: { ...workshop, past: [...workshop.past, program.brain].slice(-UNDO_STEPS), future: [] } });
        },
        undoBrain() {
          const { workshop, programs } = get();
          const program = programs.find((entry) => entry.id === workshop.programId);
          const previous = workshop.past.at(-1);
          if (program?.brain === undefined || previous === undefined) return;
          saveBrain(program, previous);
          set({ workshop: { ...workshop, past: workshop.past.slice(0, -1), future: [program.brain, ...workshop.future] } });
        },
        redoBrain() {
          const { workshop, programs } = get();
          const program = programs.find((entry) => entry.id === workshop.programId);
          const [next, ...rest] = workshop.future;
          if (program?.brain === undefined || next === undefined) return;
          saveBrain(program, next);
          set({ workshop: { ...workshop, past: [...workshop.past, program.brain], future: rest } });
        },
      };
    }),
  );
};


export type DarwinStore = ReturnType<typeof createDarwinStore>;
