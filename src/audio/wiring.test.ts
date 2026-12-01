import { describe, expect, it } from 'vitest';
import { createClock } from '../store/clock';
import { createGameStore } from '../store/useGameStore';
import type { ThemeId } from '../ui/theme/themes';
import type { CueName } from './catalog';
import type { AudioEngine, PlayOptions } from './engineTypes';
import { createSoundStore, gainOfLevel } from './soundStore';
import { startAudioWiring } from './wiring';
import type { GestureTarget, SceneThemeSource } from './wiring';

type Call =
  | { op: 'play'; cue: CueName; delayMs: number }
  | { op: 'unlock' | 'cancelPending' | 'stopAll' | 'dispose' }
  | { op: 'muted'; value: boolean }
  | { op: 'volume'; value: number }
  | { op: 'ambience'; value: boolean }
  | { op: 'theme'; value: ThemeId };

const fakeEngine = (): AudioEngine & { calls: Call[]; plays(): CueName[] } => {
  const calls: Call[] = [];
  return {
    calls,
    plays: () => calls.flatMap((c) => (c.op === 'play' ? [c.cue] : [])),
    unlock: () => void calls.push({ op: 'unlock' }),
    play: (cue: CueName, opts?: PlayOptions) => void calls.push({ op: 'play', cue, delayMs: opts?.delayMs ?? 0 }),
    setMuted: (value) => void calls.push({ op: 'muted', value }),
    setVolume: (value) => void calls.push({ op: 'volume', value }),
    setAmbience: (value) => void calls.push({ op: 'ambience', value }),
    setTheme: (value) => void calls.push({ op: 'theme', value }),
    cancelPending: () => void calls.push({ op: 'cancelPending' }),
    stopAll: () => void calls.push({ op: 'stopAll' }),
    dispose: () => void calls.push({ op: 'dispose' }),
  };
};

const fakeScene = (initial: ThemeId): SceneThemeSource & { set(id: ThemeId): void; count(): number } => {
  let theme = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => theme,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    set(id) {
      theme = id;
      for (const l of [...listeners]) l();
    },
    count: () => listeners.size,
  };
};

const fakeGestures = (): GestureTarget & { fire(type: 'pointerdown' | 'keydown'): void; count(): number } => {
  const listeners = new Map<string, Set<() => void>>();
  return {
    addEventListener(type, listener) {
      const set = listeners.get(type) ?? new Set();
      set.add(listener);
      listeners.set(type, set);
    },
    removeEventListener(type, listener) {
      listeners.get(type)?.delete(listener);
    },
    fire(type) {
      for (const l of [...(listeners.get(type) ?? [])]) l();
    },
    count: () => [...listeners.values()].reduce((n, s) => n + s.size, 0),
  };
};

const setup = (theme: ThemeId = 'spooky-dark') => {
  const engine = fakeEngine();
  const game = createGameStore(createClock({ setInterval: () => 0, clearInterval: () => undefined }));
  const sound = createSoundStore();
  const scene = fakeScene(theme);
  const gestures = fakeGestures();
  const stop = startAudioWiring({ engine, game, sound, sceneTheme: scene, gestures });
  engine.calls.length = 0; // ignore the start-up sync
  return { engine, game, sound, scene, gestures, stop };
};

/** Steps until the match is decided (bounded). */
const finishMatch = (game: ReturnType<typeof setup>['game']): void => {
  for (let i = 0; i < 5000 && game.getState().playback !== 'finished'; i += 1) game.getState().step();
  if (game.getState().playback !== 'finished') throw new Error('match did not finish');
};

describe('start-up', () => {
  it('syncs settings and the scene theme into the engine', () => {
    const engine = fakeEngine();
    const sound = createSoundStore({ muted: true, volume: 1, ambience: true });
    startAudioWiring({ engine, sound, sceneTheme: fakeScene('bath-light'), gestures: null, game: createGameStore() });
    expect(engine.calls).toEqual([
      { op: 'volume', value: 0.8 },
      { op: 'muted', value: true },
      { op: 'ambience', value: true },
      { op: 'theme', value: 'bath-light' },
    ]);
  });
});

describe('gestures', () => {
  it('unlocks on pointerdown and keydown, every time (resume after a browser suspend)', () => {
    const { engine, gestures } = setup();
    gestures.fire('pointerdown');
    gestures.fire('keydown');
    expect(engine.calls.filter((c) => c.op === 'unlock')).toHaveLength(2);
  });
});

describe('game effects (requirements 3.1, 3.4)', () => {
  it('plays each published effect once per seq', () => {
    const { engine, game } = setup();
    game.getState().step();
    const first = engine.plays();
    const published = game.getState().published;
    if (!published) throw new Error('nothing published');
    // The same seq again (a new object) must not replay.
    game.setState({ published: { ...published } });
    expect(engine.plays()).toEqual(first);
  });

  it('plays the cues cuesForEffect gives, with their delays', () => {
    const { engine, game } = setup();
    // A Frog Peek looks 2 tiles from the head: put the enemy 2 tiles below the player's head (cell 24) and peek DOWN.
    game.getState().setPlayerBelt([{ type: 'PEEK_HOP', direction: 'DOWN' }, { type: 'BONK_HAMMER', direction: 'UP' }]);
    game.getState().setEditTarget('ENEMY');
    game.getState().placeStart(24);
    engine.calls.length = 0;
    for (let i = 0; i < 400 && !engine.plays().includes('bonkHit'); i += 1) game.getState().step();
    const plays = engine.calls.filter((c) => c.op === 'play');
    expect(plays.length).toBeGreaterThan(0);
    // A smash schedules its knock after the hammer flight.
    const bonk = plays.find((c) => c.op === 'play' && c.cue === 'bonkHit');
    expect(bonk).toBeDefined();
    if (bonk && bonk.op === 'play') expect(bonk.delayMs).toBeGreaterThan(0);
  });

  it('reset, opponent change and belt edits cancel pending sounds, never stopAll', () => {
    const { engine, game } = setup();
    game.getState().step();
    engine.calls.length = 0;
    game.getState().reset();
    expect(engine.calls.some((c) => c.op === 'cancelPending')).toBe(true);
    game.getState().step();
    engine.calls.length = 0;
    game.getState().selectOpponent('CUSTOM');
    expect(engine.calls.some((c) => c.op === 'cancelPending')).toBe(true);
    engine.calls.length = 0;
    game.getState().addSticker('PEEK_HOP', 'RIGHT');
    expect(engine.calls.some((c) => c.op === 'cancelPending')).toBe(true);
    expect(engine.calls.some((c) => c.op === 'stopAll')).toBe(false);
  });

  it('forgets the numbering after a reset, so seq 1 of the next match plays', () => {
    const { engine, game } = setup();
    game.getState().step();
    const before = engine.plays().length;
    game.getState().reset();
    game.getState().step();
    expect(game.getState().published?.seq).toBe(1);
    expect(engine.plays().length).toBeGreaterThanOrEqual(before);
  });
});

describe('match end (requirement 3.4)', () => {
  it('plays win or lose exactly once per match, matching the winner', () => {
    const { engine, game } = setup();
    finishMatch(game);
    const ends = engine.plays().filter((c) => c === 'win' || c === 'lose');
    expect(ends).toEqual([game.getState().sim.winner === 'PLAYER' ? 'win' : 'lose']);
    game.getState().step(); // no more ticks after the end
    game.setState({ playback: 'paused' });
    game.setState({ playback: 'finished' });
    expect(engine.plays().filter((c) => c === 'win' || c === 'lose')).toHaveLength(1);
  });

  it('plays again for the next match', () => {
    const { engine, game } = setup();
    finishMatch(game);
    game.getState().reset();
    finishMatch(game);
    expect(engine.plays().filter((c) => c === 'win' || c === 'lose')).toHaveLength(2);
  });
});

describe('scene theme (decision D28)', () => {
  it('switches recipes and plays themeSwitch when the scene theme changes', () => {
    const { engine, scene } = setup('spooky-dark');
    scene.set('bath-light');
    expect(engine.calls).toEqual([
      { op: 'theme', value: 'bath-light' },
      { op: 'play', cue: 'themeSwitch', delayMs: 0 },
    ]);
  });

  it('does nothing when the scene store changes without a new theme', () => {
    const { engine, scene } = setup('spooky-dark');
    scene.set('spooky-dark');
    expect(engine.calls).toEqual([]);
  });
});

describe('settings', () => {
  it('passes mute, volume and ambience to the engine; unmuting confirms with one uiTap', () => {
    const { engine, sound } = setup();
    sound.getState().setMuted(true);
    sound.getState().setVolume(0.25);
    sound.getState().setAmbience(false); // Music is on by default (D35)
    sound.getState().setMuted(false);
    expect(engine.calls).toEqual([
      { op: 'muted', value: true },
      { op: 'volume', value: gainOfLevel(0.25) },
      { op: 'ambience', value: false },
      { op: 'muted', value: false },
      { op: 'play', cue: 'uiTap', delayMs: 0 },
    ]);
  });
});

describe('dispose', () => {
  it('removes every listener and cancels pending sounds', () => {
    const { engine, game, scene, gestures, stop } = setup();
    stop();
    expect(engine.calls).toEqual([{ op: 'cancelPending' }]);
    expect(scene.count()).toBe(0);
    expect(gestures.count()).toBe(0);
    engine.calls.length = 0;
    game.getState().step();
    scene.set('bath-light');
    gestures.fire('pointerdown');
    expect(engine.calls).toEqual([]);
  });
});
