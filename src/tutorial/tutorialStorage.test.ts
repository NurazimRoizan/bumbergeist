import { describe, expect, it } from 'vitest';
import { parseTutorialSwitch, shouldStartTutorialOnPlay } from './firstPlay';
import {
  createTutorialStorage,
  hasSeenTutorial,
  NO_PROGRESS,
  parseTutorialProgress,
  serializeTutorialProgress,
  TUTORIAL_STORAGE_KEY,
  withLessonStatus,
} from './tutorialStorage';
import type { TutorialProgress } from './tutorialStorage';

const fakeStore = (initial: Record<string, string> = {}) => {
  const data = new Map(Object.entries(initial));
  return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
};

describe('parseTutorialProgress', () => {
  it('reads a saved value', () => {
    const raw = JSON.stringify({ version: 1, lessons: { 'spot-and-bonk': 'done', 'far-away': 'skipped' } });
    expect(parseTutorialProgress(raw)).toEqual({ 'spot-and-bonk': 'done', 'far-away': 'skipped' });
  });

  it('falls back to nothing done for missing, broken, wrong-shaped or other-version values', () => {
    expect(parseTutorialProgress(null)).toEqual(NO_PROGRESS);
    expect(parseTutorialProgress('{oops')).toEqual(NO_PROGRESS);
    expect(parseTutorialProgress('[]')).toEqual(NO_PROGRESS);
    expect(parseTutorialProgress('"done"')).toEqual(NO_PROGRESS);
    expect(parseTutorialProgress(JSON.stringify({ version: 2, lessons: { 'spot-and-bonk': 'done' } }))).toEqual(NO_PROGRESS);
    expect(parseTutorialProgress(JSON.stringify({ version: 1 }))).toEqual(NO_PROGRESS);
    expect(parseTutorialProgress(JSON.stringify({ version: 1, lessons: [] }))).toEqual(NO_PROGRESS);
  });

  it('drops unknown lessons and bad statuses one by one', () => {
    const raw = JSON.stringify({ version: 1, lessons: { 'spot-and-bonk': 'done', nope: 'done', hide: 'maybe', 'make-more': 3 } });
    expect(parseTutorialProgress(raw)).toEqual({ 'spot-and-bonk': 'done' });
  });

  it('round-trips', () => {
    const progress: TutorialProgress = { 'spot-and-bonk': 'done', hide: 'skipped' };
    expect(parseTutorialProgress(serializeTutorialProgress(progress))).toEqual(progress);
  });
});

describe('withLessonStatus', () => {
  it('records done and skipped, and does not change the input', () => {
    const start: TutorialProgress = {};
    expect(withLessonStatus(start, 'spot-and-bonk', 'skipped')).toEqual({ 'spot-and-bonk': 'skipped' });
    expect(start).toEqual({});
  });

  it('lets done replace skipped, but a skip never undoes a finished lesson', () => {
    expect(withLessonStatus({ 'spot-and-bonk': 'skipped' }, 'spot-and-bonk', 'done')).toEqual({ 'spot-and-bonk': 'done' });
    const done: TutorialProgress = { 'spot-and-bonk': 'done' };
    expect(withLessonStatus(done, 'spot-and-bonk', 'skipped')).toBe(done);
  });
});

describe('hasSeenTutorial', () => {
  it('is true once lesson 1 is finished or skipped, not for other lessons', () => {
    expect(hasSeenTutorial({})).toBe(false);
    expect(hasSeenTutorial({ 'spot-and-bonk': 'skipped' })).toBe(true);
    expect(hasSeenTutorial({ 'spot-and-bonk': 'done' })).toBe(true);
    expect(hasSeenTutorial({ hide: 'done' })).toBe(false);
  });
});

describe('createTutorialStorage', () => {
  it('saves under bumbergeist.tutorial, which Reset saved data clears', () => {
    const store = fakeStore();
    const storage = createTutorialStorage(store);
    expect(storage.save({ 'spot-and-bonk': 'done' })).toBe(true);
    expect(TUTORIAL_STORAGE_KEY.startsWith('bumbergeist.')).toBe(true);
    expect(store.data.has('bumbergeist.tutorial')).toBe(true);
    expect(storage.load()).toEqual({ 'spot-and-bonk': 'done' });
  });

  it('never throws when storage is missing, blocked or full', () => {
    expect(createTutorialStorage(null).load()).toEqual({});
    expect(createTutorialStorage(null).save({})).toBe(false);
    const broken = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('full');
      },
    };
    expect(createTutorialStorage(broken).load()).toEqual({});
    expect(createTutorialStorage(broken).save({ 'spot-and-bonk': 'done' })).toBe(false);
  });
});

describe('the URL switch and the first Play (D68)', () => {
  it('reads on and off in the spellings we accept, and nothing else', () => {
    for (const v of ['on', 'ON', '1', 'true', 'yes']) expect(parseTutorialSwitch(`?tutorial=${v}`), v).toBe('on');
    for (const v of ['off', 'Off', '0', 'false', 'no']) expect(parseTutorialSwitch(`?tutorial=${v}`), v).toBe('off');
    for (const q of ['', '?', '?tutorial', '?tutorial=', '?tutorial=maybe', '?other=on']) expect(parseTutorialSwitch(q), q).toBeNull();
    expect(parseTutorialSwitch('?a=1&tutorial=off&b=2')).toBe('off');
  });

  it('starts the tutorial on the first Play, unless lesson 1 was finished or skipped', () => {
    expect(shouldStartTutorialOnPlay({}, null)).toBe(true);
    expect(shouldStartTutorialOnPlay({ 'spot-and-bonk': 'done' }, null)).toBe(false);
    expect(shouldStartTutorialOnPlay({ 'spot-and-bonk': 'skipped' }, null)).toBe(false);
  });

  it('?tutorial=off never starts it, ?tutorial=on always does', () => {
    expect(shouldStartTutorialOnPlay({}, 'off')).toBe(false);
    expect(shouldStartTutorialOnPlay({ 'spot-and-bonk': 'done' }, 'on')).toBe(true);
    expect(shouldStartTutorialOnPlay({}, 'on')).toBe(true);
  });
});
