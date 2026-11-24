import { describe, expect, it } from 'vitest';
import { buildConfig, choiceSource } from './darwinConfig';
import { createDarwinStorage, DEFAULT_SETUP } from './darwinStorage';
import { createDarwinStore } from './darwinStore';
import { createSafeStorage } from './keyValueStorage';

const setup = (seed = 0.5) => {
  const data = new Map<string, string>();
  const raw = { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value) };
  const storage = createDarwinStorage(createSafeStorage(raw));
  let clock = 1000;
  const store = createDarwinStore({ storage, random: () => seed, now: () => (clock += 1), template: 'TEMPLATE' });
  return { data, storage, store };
};

describe('darwin store', () => {
  it('starts with the default setup and a random seed when nothing is saved', () => {
    const { store } = setup(0.25);
    expect(store.getState().setup).toEqual({ ...DEFAULT_SETUP, seed: 1 + Math.floor(0.25 * 999_999) });
    expect(store.getState().programs).toEqual([]);
    expect(store.getState().view.status).toBe('idle');
  });

  it('starts from the saved setup and programs', () => {
    const first = setup();
    first.store.getState().setSetup({ arenaSize: 2000 });
    const id = first.store.getState().addProgram('Mine', 'NOP');
    const again = createDarwinStore({ storage: first.storage, random: () => 0.9, now: () => 1 });
    expect(again.getState().setup.arenaSize).toBe(2000);
    expect(again.getState().programs.map((program) => program.id)).toEqual([id]);
  });

  it('adds, renames, duplicates and deletes programs, and saves each change', () => {
    const { store, storage } = setup();
    const id = store.getState().addProgram('  ', 'NOP');
    expect(id).not.toBeNull();
    if (id === null) return;
    expect(store.getState().programs[0].name).toBe('Untitled');
    store.getState().updateProgram(id, { name: 'Hunter 2', text: 'JMP 0' });
    expect(store.getState().programs[0]).toMatchObject({ name: 'Hunter 2', text: 'JMP 0' });
    const copy = store.getState().duplicateProgram(id);
    expect(store.getState().programs.map((program) => program.name)).toEqual(['Hunter 2', 'Hunter 2 copy']);
    expect(copy).not.toBe(id);
    expect(store.getState().duplicateProgram('missing')).toBeNull();
    store.getState().deleteProgram(id);
    expect(store.getState().programs.map((program) => program.name)).toEqual(['Hunter 2 copy']);
    expect(storage.loadPrograms().map((program) => program.name)).toEqual(['Hunter 2 copy']);
  });

  it('puts a slot back to its default when its program is deleted', () => {
    const { store } = setup();
    const id = store.getState().addProgram('Mine', 'NOP') ?? '';
    store.getState().setChoice(0, { kind: 'program', id });
    store.getState().setChoice(1, { kind: 'preset', id: 'virus' });
    store.getState().deleteProgram(id);
    expect(store.getState().setup.choices).toEqual([DEFAULT_SETUP.choices[0], { kind: 'preset', id: 'virus' }]);
  });

  it('puts the setup back to the first game with a new seed', () => {
    const { store } = setup(0.5);
    store.getState().setSetup({ arenaSize: 2000, protectedLimit: 5 });
    store.getState().setChoice(0, { kind: 'preset', id: 'virus' });
    store.getState().resetSetup();
    expect(store.getState().setup).toEqual({ ...DEFAULT_SETUP, seed: 1 + Math.floor(0.5 * 999_999) });
  });

  it('counts view versions, keeps the cursor, and resets to first launch', () => {
    const { store } = setup();
    store.getState().setView({ t: 5 });
    store.getState().setView({ t: 6 });
    expect(store.getState().view).toMatchObject({ t: 6, version: 2 });
    store.getState().setCursor(12);
    store.getState().markIntroSeen();
    store.getState().addProgram('Mine', 'NOP');
    store.getState().reset();
    expect(store.getState()).toMatchObject({ programs: [], seenIntro: false, cursor: null, view: { version: 0 } });
  });
});

describe('darwin store: the editor', () => {
  it('starts with the template as an unsaved program called My program', () => {
    const { store } = setup();
    expect(store.getState().editor).toEqual({ programId: null, name: 'My program', text: 'TEMPLATE', savedName: '', savedText: '' });
  });

  it('saves a new program, then updates it, and keeps the editor in step with what was saved', () => {
    const { store, storage } = setup();
    store.getState().setEditorText('NOP');
    const id = store.getState().saveEditor();
    expect(id).not.toBeNull();
    expect(store.getState().editor).toMatchObject({ programId: id, text: 'NOP', savedText: 'NOP', savedName: 'My program' });
    store.getState().setEditorText('NOP\nNOP');
    store.getState().setEditorName('Two');
    expect(store.getState().saveEditor()).toBe(id);
    expect(storage.loadPrograms()).toEqual([expect.objectContaining({ id, name: 'Two', text: 'NOP\nNOP' })]);
  });

  it('saves as a new program with "copy" in the name, and opens saved programs or the template', () => {
    const { store } = setup();
    store.getState().setEditorText('NOP');
    const first = store.getState().saveEditor();
    const second = store.getState().saveEditor(true);
    expect(second).not.toBe(first);
    expect(store.getState().programs.map((program) => program.name)).toEqual(['My program', 'My program copy']);
    store.getState().openInEditor(first);
    expect(store.getState().editor.programId).toBe(first);
    store.getState().openInEditor(null);
    expect(store.getState().editor.text).toBe('TEMPLATE');
    store.getState().openInEditor(null, 'JMP 0');
    expect(store.getState().editor).toMatchObject({ programId: null, text: 'JMP 0' });
    store.getState().openInEditor('gone');
    expect(store.getState().editor.programId).toBeNull();
  });

  it('keeps the text when the program being edited is deleted, as a program not saved', () => {
    const { store } = setup();
    store.getState().setEditorText('NOP');
    const id = store.getState().saveEditor() ?? '';
    store.getState().deleteProgram(id);
    expect(store.getState().editor).toMatchObject({ programId: null, text: 'NOP', savedText: '' });
  });
});

describe('buildConfig', () => {
  it('builds the default game (Replicator against the Adaptive Hunter)', () => {
    const result = buildConfig({ ...DEFAULT_SETUP, seed: 3 }, []);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.config.species.map((species) => species.name)).toEqual(['Replicator', 'Adaptive Hunter']);
    expect(result.config).toMatchObject({ arenaSize: 1000, protectedLimit: 20, seed: 3 });
  });

  it('uses the saved program, with its own .name or the saved name', () => {
    const programs = [
      { id: 'a', name: 'Saved name', text: 'NOP\nJMP -1', updatedAt: 0 },
      { id: 'b', name: 'Saved', text: '.name Own name\nNOP', updatedAt: 0 },
    ];
    const result = buildConfig({ ...DEFAULT_SETUP, choices: [{ kind: 'program', id: 'a' }, { kind: 'program', id: 'b' }] }, programs);
    expect(result.ok && result.config.species.map((species) => species.name)).toEqual(['Saved name', 'Own name']);
  });

  it('explains a program that does not assemble, a missing program and one too big for the arena', () => {
    const broken = buildConfig({ ...DEFAULT_SETUP, choices: [{ kind: 'program', id: 'x' }, DEFAULT_SETUP.choices[1]] }, [{ id: 'x', name: 'Oops', text: 'NOP\nMVO 1, 2', updatedAt: 0 }]);
    expect(broken.ok).toBe(false);
    if (!broken.ok) {
      expect(broken.problems[0]).toMatch(/^Oops \(species 1\) has a problem\. Line 2: Unknown instruction 'MVO'\./);
      expect(broken.slots[0].errors[0].hint).toBe('Did you mean MOV?');
    }
    const missing = buildConfig({ ...DEFAULT_SETUP, choices: [{ kind: 'program', id: 'gone' }, DEFAULT_SETUP.choices[1]] }, []);
    expect(!missing.ok && missing.problems[0]).toMatch(/no longer exists/);
    const small = buildConfig({ ...DEFAULT_SETUP, arenaSize: 400 }, []);
    expect(!small.ok && small.problems[0]).toMatch(/Adaptive Hunter \(species 2\) has a problem\. Line \d+: The program has 59 words, but this arena allows at most 40\./);
  });

  it('fills ARENA from the setup and cuts the presets protection to the limit', () => {
    const result = buildConfig({ ...DEFAULT_SETUP, protectedLimit: 5, arenaSize: 2000 }, []);
    expect(result.ok && result.config.species.map((species) => species.protectedOffsets.length)).toEqual([5, 5]);
    expect(choiceSource({ kind: 'preset', id: 'virus' }, [], 0)?.text).toMatch(/no protected cells/);
  });
});
