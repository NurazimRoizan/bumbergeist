import { describe, expect, it } from 'vitest';
import {
  createLoadingModel,
  FONT_WAIT_LIMIT_MS,
  LOADING_FADE_OUT_MS,
  LOADING_MIN_SHOW_MS,
  LOADING_SHOW_DELAY_MS,
  LOADING_TIMEOUT_MS,
} from './loadingModel';

describe('constants', () => {
  it('are the numbers of the requirements', () => {
    expect(LOADING_SHOW_DELAY_MS).toBe(300);
    expect(LOADING_MIN_SHOW_MS).toBe(600);
    expect(LOADING_TIMEOUT_MS).toBe(20_000);
    expect(FONT_WAIT_LIMIT_MS).toBe(3000);
    expect(LOADING_FADE_OUT_MS).toBe(250);
  });
});

describe('createLoadingModel', () => {
  it('shows nothing before start', () => {
    const model = createLoadingModel();
    expect(model.view(0)).toEqual({ phase: 'idle', visible: false, wakeAt: null });
    expect(model.view(10_000).visible).toBe(false);
  });

  it('waits before showing: nothing under 300 ms, the picture from 300 ms', () => {
    const model = createLoadingModel();
    model.start(1000);
    expect(model.view(1000)).toMatchObject({ phase: 'waiting', visible: false, wakeAt: 1300 });
    expect(model.view(1299).visible).toBe(false);
    expect(model.view(1300)).toMatchObject({ phase: 'shown', visible: true });
  });

  it('a fast load never shows the loading screen', () => {
    const model = createLoadingModel();
    model.start(0);
    model.finish(120);
    for (const t of [0, 100, 120, 299, 300, 500, 900, 5000]) expect(model.view(t).visible).toBe(false);
    expect(model.view(5000).phase).toBe('ready');
  });

  it('a load that ends exactly at 300 ms does not show either', () => {
    const model = createLoadingModel();
    model.start(0);
    model.finish(300);
    expect(model.view(300).visible).toBe(false);
    expect(model.view(301).visible).toBe(false);
  });

  it('a load that finishes at 350 ms still shows until 900 ms (300 + 600)', () => {
    const model = createLoadingModel();
    model.start(0);
    expect(model.view(350).visible).toBe(true);
    model.finish(350);
    expect(model.view(350)).toMatchObject({ phase: 'shown', visible: true, wakeAt: 900 });
    expect(model.view(899).visible).toBe(true);
    expect(model.view(900)).toMatchObject({ phase: 'ready', visible: false, wakeAt: null });
  });

  it('a load that ends after the minimum time is over hides at once', () => {
    const model = createLoadingModel();
    model.start(0);
    model.finish(2000);
    expect(model.view(1999).visible).toBe(true);
    expect(model.view(2000)).toMatchObject({ phase: 'ready', visible: false });
  });

  it('works from any start time, not only zero', () => {
    const model = createLoadingModel();
    model.start(50_000);
    model.finish(50_400);
    expect(model.view(50_299).visible).toBe(false);
    expect(model.view(50_300).visible).toBe(true);
    expect(model.view(50_899).visible).toBe(true);
    expect(model.view(50_900).visible).toBe(false);
  });

  it('fail() shows the message at once, even before the 300 ms delay', () => {
    const model = createLoadingModel();
    model.start(0);
    model.fail(50);
    expect(model.view(49).visible).toBe(false);
    expect(model.view(50)).toEqual({ phase: 'failed', visible: true, wakeAt: null });
    expect(model.view(60_000).phase).toBe('failed');
  });

  it('fail() wins over a finish that comes later, and the failure stays', () => {
    const model = createLoadingModel();
    model.start(0);
    model.fail(500);
    model.finish(700);
    expect(model.view(800).phase).toBe('failed');
  });

  it('fail() after a finish (a lost context later on) still shows the message', () => {
    const model = createLoadingModel();
    model.start(0);
    model.finish(100);
    expect(model.view(200).phase).toBe('ready');
    model.fail(5000);
    expect(model.view(5000).phase).toBe('failed');
  });

  it('fails by itself after 20 s of waiting', () => {
    const model = createLoadingModel();
    model.start(0);
    expect(model.view(19_999)).toMatchObject({ phase: 'shown', visible: true, wakeAt: 20_000 });
    expect(model.view(20_000)).toEqual({ phase: 'failed', visible: true, wakeAt: null });
  });

  it('a finish that comes after the timeout is too late', () => {
    const model = createLoadingModel();
    model.start(0);
    model.finish(25_000);
    expect(model.view(25_000).phase).toBe('failed');
  });

  it('a finish just before the timeout wins', () => {
    const model = createLoadingModel();
    model.start(0);
    model.finish(19_999);
    expect(model.view(25_000).phase).toBe('ready');
  });

  it('only the first start, finish and fail count', () => {
    const model = createLoadingModel();
    model.start(0);
    model.start(10_000);
    model.finish(100);
    model.finish(5000);
    expect(model.view(300).phase).toBe('ready');
    expect(model.view(30_000).phase).toBe('ready'); // start stayed 0, finish stayed 100: no timeout
  });

  it('finish and fail before start are remembered but nothing shows before start', () => {
    const model = createLoadingModel();
    model.finish(5);
    expect(model.view(10).phase).toBe('idle');
    model.start(20);
    // finished at 5, before it started: it is over at once
    expect(model.view(21).visible).toBe(false);
  });

  it('wakeAt in the waiting phase is the earlier of the show time and the timeout', () => {
    const model = createLoadingModel();
    model.start(0);
    expect(model.view(10).wakeAt).toBe(300);
  });

  it('reports no wake time when only a call can change the view', () => {
    const model = createLoadingModel();
    model.start(0);
    model.finish(10);
    expect(model.view(20).wakeAt).toBeNull();
  });
});

describe('createLoadingModel with no delay (the first board, D55)', () => {
  it('shows at once and stays at least 600 ms', () => {
    const model = createLoadingModel({ showDelayMs: 0 });
    model.start(1000);
    expect(model.view(1000)).toMatchObject({ phase: 'shown', visible: true });
    model.finish(1100);
    expect(model.view(1599).visible).toBe(true);
    expect(model.view(1600)).toMatchObject({ phase: 'ready', visible: false });
  });

  it('a load that ends at the very same moment shows nothing', () => {
    const model = createLoadingModel({ showDelayMs: 0 });
    model.start(0);
    model.finish(0);
    expect(model.view(0).visible).toBe(false);
  });

  it('still fails by itself after 20 s and on fail()', () => {
    const slow = createLoadingModel({ showDelayMs: 0 });
    slow.start(0);
    expect(slow.view(20_000).phase).toBe('failed');
    const broken = createLoadingModel({ showDelayMs: 0 });
    broken.start(0);
    broken.fail(5);
    expect(broken.view(5)).toMatchObject({ phase: 'failed', visible: true });
  });
});
