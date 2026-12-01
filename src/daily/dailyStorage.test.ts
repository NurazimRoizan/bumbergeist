import { describe, expect, it } from 'vitest';
import type { KeyValueStore } from '../store/keyValueStorage';
import { resetSavedData } from '../store/resetSavedData';
import { addDays, dateKey } from './dates';
import { DAILY_STORAGE_KEY, EMPTY_DAILY_STATE, createDailyStorage, parseDailyState, serializeDailyState } from './dailyStorage';
import { HISTORY_LIMIT, recordWin } from './streak';
import type { DailyState } from './types';

const memory = () => {
  const data = new Map<string, string>();
  const store: KeyValueStore & { readonly length: number; key(i: number): string | null; removeItem(k: string): void } = {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
    key: (i) => [...data.keys()][i] ?? null,
    get length() {
      return data.size;
    },
  };
  return { data, store };
};

const WIN = { stars: 3 as const, rounds: 9, length: 3 };
const won = (...days: number[]): DailyState => {
  let s: DailyState = EMPTY_DAILY_STATE;
  for (const n of days) s = { ...s, ...recordWin(s, { year: 2026, month: 5, day: n }, WIN) };
  return s;
};
const FULL: DailyState = {
  ...won(1, 2, 3),
  today: {
    date: '2026-05-04',
    belt: [
      { type: 'PEEK_HOP', direction: 'DOWN' },
      { type: 'BONK_HAMMER', direction: 'UP' },
    ],
    attempts: 2,
    won: false,
  },
};
const parse = (value: unknown): DailyState => parseDailyState(JSON.stringify(value));

describe('daily storage', () => {
  it('uses a bumbergeist. key', () => {
    expect(DAILY_STORAGE_KEY).toBe('bumbergeist.daily');
  });

  it('starts empty and round-trips a full state', () => {
    const { store } = memory();
    const storage = createDailyStorage(store);
    expect(storage.load()).toEqual(EMPTY_DAILY_STATE);
    expect(storage.save(FULL)).toBe(true);
    expect(createDailyStorage(store).load()).toEqual(FULL);
  });

  it('never throws: no storage, a throwing storage, corrupt data', () => {
    expect(createDailyStorage(null).load()).toEqual(EMPTY_DAILY_STATE);
    expect(createDailyStorage(null).save(FULL)).toBe(false);
    const broken: KeyValueStore = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('quota');
      },
    };
    expect(createDailyStorage(broken).load()).toEqual(EMPTY_DAILY_STATE);
    expect(createDailyStorage(broken).save(FULL)).toBe(false);
    for (const raw of ['{oops', '', 'null', '[]', '42', '"x"']) expect(parseDailyState(raw)).toEqual(EMPTY_DAILY_STATE);
  });

  it('ignores another version', () => {
    expect(parse({ ...JSON.parse(serializeDailyState(FULL)), version: 2 })).toEqual(EMPTY_DAILY_STATE);
    expect(parse({ ...JSON.parse(serializeDailyState(FULL)), version: undefined })).toEqual(EMPTY_DAILY_STATE);
  });

  it('drops bad history entries one by one and keeps the good ones', () => {
    const good = { date: '2026-05-01', stars: 2, rounds: 7, length: 4 };
    const state = parse({
      ...JSON.parse(serializeDailyState(EMPTY_DAILY_STATE)),
      streak: 1,
      history: [
        good,
        { ...good, date: '2026-02-30' },
        { ...good, date: '2026-05-02', stars: 4 },
        { ...good, date: '2026-05-03', stars: 0 },
        { ...good, date: '2026-05-04', rounds: 0 },
        { ...good, date: '2026-05-05', rounds: 1.5 },
        { ...good, date: '2026-05-06', length: 1 },
        { ...good, date: '2026-05-07', length: 7 },
        'junk',
        null,
      ],
    });
    expect(state.history).toEqual([good]);
  });

  it('sorts, de-duplicates and trims history', () => {
    const start = { year: 2026, month: 6, day: 1 };
    const entry = (n: number) => ({ date: dateKey(addDays(start, n)), stars: 1, rounds: 5, length: 2 });
    const order = Array.from({ length: 40 }, (_, i) => 39 - i); // newest first
    const state = parse({ ...JSON.parse(serializeDailyState(EMPTY_DAILY_STATE)), streak: 5, history: [...order.map(entry), entry(0)] });
    expect(state.history).toHaveLength(HISTORY_LIMIT);
    expect(state.history[0]?.date).toBe(entry(10).date);
    expect(state.history[HISTORY_LIMIT - 1]?.date).toBe(entry(39).date);
  });

  it('falls back field by field', () => {
    const raw = {
      version: 1,
      lastSeenDate: 'tomorrow',
      streak: -3,
      bestStreak: 'lots',
      graceUsedOn: '2026-13-01',
      history: 'no',
      today: { date: '2026-05-04', belt: [{ type: 'NOPE', direction: 'UP' }], attempts: -1, won: 'yes' },
    };
    const state = parse(raw);
    expect(state).toEqual({
      ...EMPTY_DAILY_STATE,
      today: { date: '2026-05-04', belt: null, attempts: 0, won: false },
    });
  });

  it('keeps a streak only with history, and never lets the best streak sit below it', () => {
    const base = JSON.parse(serializeDailyState(FULL)) as Record<string, unknown>;
    expect(parse({ ...base, history: [] }).streak).toBe(0);
    expect(parse({ ...base, streak: 3, bestStreak: 1 }).bestStreak).toBe(3);
    expect(parse({ ...base, streak: 1.5 }).streak).toBe(0);
  });

  it('drops a bad today but keeps the rest', () => {
    const base = JSON.parse(serializeDailyState(FULL)) as Record<string, unknown>;
    for (const today of [null, 'x', 5, { date: 'bad' }, { belt: null }]) {
      const state = parse({ ...base, today });
      expect(state.today).toBeNull();
      expect(state.streak).toBe(3);
    }
  });

  it('rejects a belt that is too long, too short or has a bad direction', () => {
    const base = JSON.parse(serializeDailyState(FULL)) as { today: { belt: unknown } } & Record<string, unknown>;
    const entry = { type: 'BONK_HAMMER', direction: 'UP' };
    for (const belt of [[entry], Array(7).fill(entry), [entry, { type: 'PEEK_HOP', direction: 'SIDEWAYS' }]]) {
      expect(parse({ ...base, today: { ...base.today, belt } }).today?.belt).toBeNull();
    }
  });

  it('is cleared by Reset saved data (requirement 5.5)', () => {
    const { store, data } = memory();
    createDailyStorage(store).save(FULL);
    data.set('other.app', 'keep');
    resetSavedData(store);
    expect(data.has(DAILY_STORAGE_KEY)).toBe(false);
    expect(data.get('other.app')).toBe('keep');
    expect(createDailyStorage(store).load()).toEqual(EMPTY_DAILY_STATE);
  });
});

describe('the attempt belt keeps a valid own tries value (per-sticker-patience)', () => {
  const today = (belt: unknown[]) =>
    JSON.stringify({ ...JSON.parse(serializeDailyState(FULL)), today: { date: '2026-05-04', belt, attempts: 1, won: false } });

  it('keeps a valid patience and drops an invalid one', () => {
    const state = parseDailyState(
      today([{ type: 'PEEK_HOP', direction: 'UP', patience: 4 }, { type: 'PEEK_SPIN', direction: 'UP', patience: 99 }]),
    );
    expect(state.today?.belt).toEqual([{ type: 'PEEK_HOP', direction: 'UP', patience: 4 }, { type: 'PEEK_SPIN', direction: 'UP' }]);
  });
});
