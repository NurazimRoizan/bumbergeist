import { describe, expect, it } from 'vitest';
import { insertBlock, presetBrain, removeBlock } from '../core/darwin';
import type { Brain } from '../core/darwin';
import { buildConfig, choiceSource, nextGameConfig } from './darwinConfig';
import { createDarwinStorage, DARWIN_KEYS, DEFAULT_SETUP, EMPTY_PROGRESS, parseProgress, parsePrograms } from './darwinStorage';
import { createDarwinStore, UNDO_STEPS } from './darwinStore';
import { createSafeStorage } from './keyValueStorage';

const setup = () => {
  const data = new Map<string, string>();
  const raw = { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value) };
  const storage = createDarwinStorage(createSafeStorage(raw));
  let clock = 1000;
  const store = createDarwinStore({ storage, random: () => 0.5, now: () => (clock += 1), template: 'TEMPLATE' });
  return { data, storage, store };
};

const brainOf = (store: ReturnType<typeof setup>['store']): Brain | undefined => {
  const { programs, workshop } = store.getState();
  return programs.find((program) => program.id === workshop.programId)?.brain;
};

describe('workshop store', () => {
  it('makes a creature from the starter brain, with compiled text, and opens it', () => {
    const { store } = setup();
    const id = store.getState().newCreature();
    expect(id).not.toBeNull();
    const program = store.getState().programs[0];
    expect(program.brain?.steps.map((block) => block.kind)).toEqual(['look', 'if']);
    expect(program.text).toMatch(/^\.name My creature\n/);
    expect(store.getState().workshop.programId).toBe(id);
  });

  it('saves every edit, and undoes and redoes', () => {
    const { store, storage } = setup();
    store.getState().newCreature();
    const first = brainOf(store);
    store.getState().editBrain((brain) => insertBlock(brain, null, 9, { id: 'x1', kind: 'wait', count: 2 }));
    expect(brainOf(store)?.steps).toHaveLength(3);
    expect(storage.loadPrograms()[0].brain?.steps).toHaveLength(3);
    expect(storage.loadPrograms()[0].text).toMatch(/NOP\n\s+NOP/);

    store.getState().undoBrain();
    expect(brainOf(store)).toEqual(first);
    store.getState().redoBrain();
    expect(brainOf(store)?.steps).toHaveLength(3);
    store.getState().editBrain((brain) => removeBlock(brain, 'x1'));
    expect(store.getState().workshop.future).toEqual([]);
  });

  it('keeps at most 50 undo steps, and ignores edits that change nothing', () => {
    const { store } = setup();
    store.getState().newCreature();
    for (let i = 0; i < UNDO_STEPS + 10; i += 1) store.getState().editBrain((brain) => ({ ...brain, hide: i % 2 }));
    expect(store.getState().workshop.past).toHaveLength(UNDO_STEPS);
    const before = store.getState().workshop.past.length;
    store.getState().editBrain((brain) => brain);
    expect(store.getState().workshop.past).toHaveLength(before);
  });

  it('keeps the last good text when a brain cannot be built', () => {
    const { store } = setup();
    store.getState().newCreature();
    const text = store.getState().programs[0].text;
    store.getState().editBrain((brain) => ({ ...brain, hide: 99 }));
    expect(store.getState().programs[0].text).toBe(text);
    expect(store.getState().programs[0].brain?.hide).toBe(99);
  });

  it('opens only creatures with a brain, and forgets a deleted one', () => {
    const { store } = setup();
    const code = store.getState().addProgram('Code', 'NOP');
    store.getState().openCreature(code);
    expect(store.getState().workshop.programId).toBeNull();
    const id = store.getState().newCreature();
    store.getState().openCreature(null);
    store.getState().openCreature(id);
    expect(store.getState().workshop.programId).toBe(id);
    if (id !== null) store.getState().deleteProgram(id);
    expect(store.getState().workshop.programId).toBeNull();
  });

  it('duplicates the brain with the program, and resets', () => {
    const { store } = setup();
    const id = store.getState().newCreature(presetBrain('hunter'));
    if (id === null) return;
    store.getState().duplicateProgram(id);
    expect(store.getState().programs[1].brain).toEqual(presetBrain('hunter'));
    store.getState().reset();
    expect(store.getState().workshop.programId).toBeNull();
  });
});

describe('brains in storage and in games', () => {
  it('reads old programs unchanged, drops a broken brain but keeps its text, and ignores unknown fields', () => {
    const raw = JSON.stringify({
      version: 1,
      programs: [
        { id: 'old', name: 'Old', text: 'NOP', updatedAt: 1 },
        { id: 'bad', name: 'Bad', text: 'JMP 0', updatedAt: 1, brain: { name: 'x', hide: 0, steps: [{ id: 'b', kind: 'fly' }] } },
        { id: 'good', name: 'Good', text: '', updatedAt: 1, extra: true, brain: presetBrain('virus') },
      ],
    });
    const programs = parsePrograms(raw);
    expect(programs[0]).toEqual({ id: 'old', name: 'Old', text: 'NOP', updatedAt: 1 });
    expect(programs[1]).toEqual({ id: 'bad', name: 'Bad', text: 'JMP 0', updatedAt: 1 });
    expect(programs[2].brain).toEqual(presetBrain('virus'));
    expect(DARWIN_KEYS.programs).toBe('bumbergeist.darwin.programs');
  });

  it('compiles a brain for the game\'s own limits', () => {
    const brain = presetBrain('virus');
    const program = { id: 'v', name: 'Mine', text: 'old text', updatedAt: 1, brain };
    expect(choiceSource({ kind: 'program', id: 'v' }, [program], 5, 1000)?.text).toMatch(/\.protect 0-4/);
    const result = buildConfig({ ...DEFAULT_SETUP, choices: [{ kind: 'program', id: 'v' }, { kind: 'preset', id: 'hunter' }] }, [program]);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.config.species[0].name).toBe('Hard-shell Virus');
  });

  it('says in plain words when a brain does not fit the game', () => {
    const program = { id: 'h', name: 'Big', text: '', updatedAt: 1, brain: presetBrain('hunter') };
    const result = buildConfig({ ...DEFAULT_SETUP, arenaSize: 400, choices: [{ kind: 'program', id: 'h' }, { kind: 'preset', id: 'virus' }] }, [program]);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.problems[0]).toMatch(/Big \(species 1\) cannot be built for this game: Too big for this arena: \d+ of 40 cells/);
  });
});

describe('progress', () => {
  it('keeps the best stars, saves them, and reopens the last creature', () => {
    const { store, storage } = setup();
    expect(store.getState().progress).toEqual({ stars: {}, coachDone: false, lastTab: 'play', lastCreature: null, lastMission: null });
    expect(store.getState().recordStars('wake-up', 2)).toBe(true);
    expect(store.getState().recordStars('wake-up', 1)).toBe(false);
    expect(store.getState().recordStars('wake-up', 3)).toBe(true);
    expect(store.getState().recordStars('grow', 0)).toBe(false);
    store.getState().setMission('grow');
    store.getState().setProgress({ coachDone: true, lastTab: 'build' });
    const id = store.getState().newCreature();
    expect(storage.loadProgress()).toEqual({ stars: { 'wake-up': 3 }, coachDone: true, lastTab: 'build', lastCreature: id, lastMission: 'grow' });

    const again = createDarwinStore({ storage, random: () => 0.5, now: () => 5 });
    expect(again.getState().workshop.programId).toBe(id);
    expect(again.getState().mission).toBeNull();
    again.getState().reset();
    expect(again.getState().progress.stars).toEqual({});
  });

  it('reads broken or older progress as a fresh start, and drops bad star entries', () => {
    expect(parseProgress(null)).toEqual(EMPTY_PROGRESS);
    expect(parseProgress('{oops')).toEqual(EMPTY_PROGRESS);
    expect(parseProgress(JSON.stringify({ version: 2, stars: { a: 3 } }))).toEqual(EMPTY_PROGRESS);
    expect(parseProgress(JSON.stringify({ version: 1, stars: { a: 3, b: 7, c: '2' }, lastTab: 'nope', coachDone: 'yes' }))).toEqual({ ...EMPTY_PROGRESS, stars: { a: 3 } });
    expect(DARWIN_KEYS.progress).toBe('bumbergeist.darwin.progress');
  });
});

describe('the next game', () => {
  it('plays the setup outside a mission, and the open creature against the mission opponent inside one', () => {
    const { store } = setup();
    expect(nextGameConfig(store.getState())).toMatchObject({ ok: true, missionId: null });
    store.getState().setMission('wake-up');
    expect(nextGameConfig(store.getState())).toEqual({ ok: false, problems: ['Pick or make a creature in Build first.'] });
    store.getState().newCreature();
    const next = nextGameConfig(store.getState());
    expect(next.ok).toBe(true);
    if (next.ok) {
      expect(next.missionId).toBe('wake-up');
      expect(next.config.species.map((species) => species.name)).toEqual(['My creature', 'Sleepy Sam']);
      expect(next.config.seed).toBe(1961);
    }
    store.getState().setMission(null);
    expect(store.getState().progress.lastMission).toBeNull();
  });

  it('says plainly when the creature does not fit the mission', () => {
    const { store } = setup();
    store.getState().newCreature();
    store.getState().editBrain((brain) => ({ ...brain, steps: [...brain.steps, ...Array.from({ length: 12 }, (_, i) => ({ id: `w${i}`, kind: 'wait' as const, count: 10 }))] }));
    store.getState().setMission('wake-up');
    const next = nextGameConfig(store.getState());
    expect(next.ok).toBe(false);
    if (!next.ok) expect(next.problems[0]).toMatch(/^Your creature cannot play this mission: Too big for this arena/);
  });
});
