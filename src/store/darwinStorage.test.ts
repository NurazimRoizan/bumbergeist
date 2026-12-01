import { describe, expect, it } from 'vitest';
import { createDarwinStorage, DARWIN_KEYS, DEFAULT_SETUP, parsePrograms, parseSetup, serializePrograms, serializeSetup } from './darwinStorage';
import { createSafeStorage } from './keyValueStorage';
import { resetSavedData } from './resetSavedData';

const memory = () => {
  const data = new Map<string, string>();
  return {
    data,
    raw: {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
      get length() {
        return data.size;
      },
      key: (index: number) => [...data.keys()][index] ?? null,
      removeItem: (key: string) => void data.delete(key),
    },
  };
};

describe('darwin programs storage', () => {
  it('round-trips programs', () => {
    const programs = [
      { id: 'a', name: 'Mine', text: 'NOP', updatedAt: 5 },
      { id: 'b', name: 'Other', text: 'JMP 0', updatedAt: 6 },
    ];
    expect(parsePrograms(serializePrograms(programs))).toEqual(programs);
  });

  it('gives an empty list for missing, corrupt or other-version values, and never throws', () => {
    for (const raw of [null, '', '{', 'null', '[]', '42', '{"version":2,"programs":[]}', '{"version":1,"programs":{}}']) {
      expect(parsePrograms(raw), String(raw)).toEqual([]);
    }
  });

  it('drops bad entries one by one, duplicates by id, and cleans names', () => {
    const raw = JSON.stringify({
      version: 1,
      programs: [
        { id: 'a', name: '  ', text: 'NOP', updatedAt: 1 },
        { id: 'a', name: 'dupe', text: 'NOP', updatedAt: 1 },
        { id: '', name: 'x', text: 'NOP' },
        { id: 'b', name: 7, text: 'NOP' },
        { id: 'c', name: 'c', text: 'x'.repeat(20_001) },
        { id: 'd', name: 'y'.repeat(50), text: 'NOP', updatedAt: 'later' },
        'junk',
      ],
    });
    expect(parsePrograms(raw)).toEqual([
      { id: 'a', name: 'Untitled', text: 'NOP', updatedAt: 1 },
      { id: 'd', name: 'y'.repeat(40), text: 'NOP', updatedAt: 0 },
    ]);
  });
});

describe('darwin setup storage', () => {
  it('round-trips a setup', () => {
    const setup = { ...DEFAULT_SETUP, choices: [{ kind: 'program', id: 'p1' }, { kind: 'preset', id: 'virus' }] as const, arenaSize: 10000, seed: 42 };
    expect(parseSetup(serializeSetup(setup))).toEqual(setup);
  });

  it('returns null when there is no saved setup, and the defaults field by field for bad values', () => {
    expect(parseSetup(null)).toBeNull();
    expect(parseSetup('nope')).toBeNull();
    expect(parseSetup('{"version":9}')).toBeNull();
    const bad = parseSetup(JSON.stringify({ version: 1, choices: [{ kind: 'preset', id: 'dragon' }], arenaSize: 1234, protectedLimit: 7, timeLimit: -1, loopLimit: 'x', seed: 1.5 }));
    expect(bad).toEqual(DEFAULT_SETUP);
    const partly = parseSetup(JSON.stringify({ version: 1, choices: [null, { kind: 'preset', id: 'virus' }], arenaSize: 400, seed: 7 }));
    expect(partly).toMatchObject({ choices: [DEFAULT_SETUP.choices[0], { kind: 'preset', id: 'virus' }], arenaSize: 400, seed: 7 });
  });
});

describe('createDarwinStorage', () => {
  it('reads and writes the four bumbergeist.darwin keys, and Reset saved data clears them all', () => {
    const { data, raw } = memory();
    raw.setItem('other.key', 'keep');
    const storage = createDarwinStorage(createSafeStorage(raw));
    expect(storage.loadPrograms()).toEqual([]);
    expect(storage.loadSetup()).toBeNull();
    expect(storage.loadSeenIntro()).toBe(false);
    storage.savePrograms([{ id: 'a', name: 'A', text: 'NOP', updatedAt: 1 }]);
    storage.saveSetup(DEFAULT_SETUP);
    storage.saveSeenIntro(true);
    storage.saveProgress({ stars: { 'wake-up': 2 }, coachDone: true, lastTab: 'build', lastCreature: 'a', lastMission: 'wake-up' });
    expect(Object.values(DARWIN_KEYS).every((key) => data.has(key) && key.startsWith('bumbergeist.'))).toBe(true);
    expect(storage.loadPrograms()).toHaveLength(1);
    expect(storage.loadSetup()).toEqual(DEFAULT_SETUP);
    expect(storage.loadSeenIntro()).toBe(true);
    expect(storage.loadProgress().stars).toEqual({ 'wake-up': 2 });
    expect(resetSavedData(raw)).toBe(4);
    expect([...data.keys()]).toEqual(['other.key']);
  });

  it('never throws when the storage throws', () => {
    const throwing = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('full');
      },
    };
    const storage = createDarwinStorage(createSafeStorage(throwing));
    expect(storage.loadPrograms()).toEqual([]);
    expect(storage.savePrograms([])).toBe(false);
    expect(storage.loadSetup()).toBeNull();
    expect(storage.loadSeenIntro()).toBe(false);
  });
});
