import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createClock } from './clock';
import { createGameStore, DEFAULT_PLAYER_BELT, TICK_MS } from './useGameStore';
import type { StickerType } from '../core';

const setup = () => {
  const clock = createClock();
  const store = createGameStore(clock);
  return { clock, store, get: store.getState };
};

const playerTypes = (s: ReturnType<ReturnType<typeof setup>['get']>): string[] =>
  s.sim.species.PLAYER.belt.map((b) => b.type);

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('initial state', () => {
  it('starts idle with the default belt against Level 1', () => {
    const { get } = setup();
    const s = get();
    expect(s.playback).toBe('idle');
    expect(s.speed).toBe(1);
    expect(s.opponentId).toBe('L1');
    expect(s.published).toBeNull();
    expect(playerTypes(s)).toEqual(DEFAULT_PLAYER_BELT.map((e) => e.type));
    expect(s.sim.species.ENEMY.belt.map((b) => b.type)).toEqual(['PEEK_HOP', 'SHELL_HIDE', 'CLONE_EGG']);
    expect(s.sim.turnNumber).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('play / pause / step transitions', () => {
  it('play ticks at 600 ms, publishing increasing seq numbers', () => {
    const { get, clock } = setup();
    get().play();
    expect(get().playback).toBe('playing');
    expect(clock.isRunning()).toBe(true);
    vi.advanceTimersByTime(TICK_MS[1] - 1);
    expect(get().published).toBeNull();
    vi.advanceTimersByTime(1);
    expect(get().published?.seq).toBe(1);
    vi.advanceTimersByTime(TICK_MS[1]);
    expect(get().published?.seq).toBe(2);
    get().stopClock();
  });

  it('pause stops ticking and play resumes', () => {
    const { get, clock } = setup();
    get().play();
    vi.advanceTimersByTime(600);
    get().pause();
    expect(get().playback).toBe('paused');
    expect(clock.isRunning()).toBe(false);
    vi.advanceTimersByTime(5000);
    expect(get().published?.seq).toBe(1);
    get().play();
    vi.advanceTimersByTime(600);
    expect(get().published?.seq).toBe(2);
    get().stopClock();
  });

  it('togglePlay alternates between playing and paused', () => {
    const { get } = setup();
    get().togglePlay();
    expect(get().playback).toBe('playing');
    get().togglePlay();
    expect(get().playback).toBe('paused');
    get().togglePlay();
    expect(get().playback).toBe('playing');
    get().stopClock();
  });

  it('step from idle performs exactly one tick and leaves the store paused', () => {
    const { get, clock } = setup();
    get().step();
    expect(get().playback).toBe('paused');
    expect(get().published?.seq).toBe(1);
    expect(clock.isRunning()).toBe(false);
    expect(get().published?.state).toBe(get().sim);
    vi.advanceTimersByTime(5000);
    expect(get().published?.seq).toBe(1);
  });

  it('step from paused ticks once more', () => {
    const { get } = setup();
    get().step();
    get().step();
    expect(get().published?.seq).toBe(2);
    expect(get().playback).toBe('paused');
  });

  it('ignored cases: pause when not playing, step and play while already playing', () => {
    const { get } = setup();
    get().pause();
    expect(get().playback).toBe('idle');

    get().play();
    get().play(); // second play must not start a second interval
    expect(vi.getTimerCount()).toBe(1);
    get().step(); // ignored while playing
    expect(get().published).toBeNull();
    expect(get().playback).toBe('playing');
    get().stopClock();
  });

  it('every tick publishes the state it produced', () => {
    const { get } = setup();
    for (let i = 0; i < 5; i++) {
      get().step();
      expect(get().published?.state).toBe(get().sim);
    }
  });
});

describe('finishing a match', () => {
  const finishByStepping = (get: ReturnType<typeof setup>['get']): void => {
    for (let i = 0; i < 20000 && get().playback !== 'finished'; i++) get().step();
  };

  it('a tick that decides the match enters finished and stops the clock', () => {
    const { get, clock } = setup();
    get().play();
    vi.advanceTimersByTime(600 * 3000);
    expect(get().sim.winner).not.toBeNull();
    expect(get().playback).toBe('finished');
    expect(clock.isRunning()).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('stepping to a decision also ends in finished', () => {
    const { get } = setup();
    finishByStepping(get);
    expect(get().playback).toBe('finished');
    expect(get().sim.winner).not.toBeNull();
  });

  it('play, pause and step do nothing once finished; state is frozen', () => {
    const { get, clock } = setup();
    finishByStepping(get);
    const before = get();
    get().play();
    get().pause();
    get().step();
    get().togglePlay();
    expect(get().playback).toBe('finished');
    expect(get().sim).toBe(before.sim);
    expect(get().published).toBe(before.published);
    expect(clock.isRunning()).toBe(false);
  });

  it('reset after finishing returns to idle', () => {
    const { get } = setup();
    finishByStepping(get);
    get().reset();
    expect(get().playback).toBe('idle');
    expect(get().sim.winner).toBeNull();
  });
});

describe('reset', () => {
  it('from playing: stops the clock, clears the effect, returns to idle, no stale ticks', () => {
    const { get, clock } = setup();
    get().play();
    vi.advanceTimersByTime(1800);
    get().reset();
    expect(get().playback).toBe('idle');
    expect(get().published).toBeNull();
    expect(get().sim.turnNumber).toBe(0);
    expect(clock.isRunning()).toBe(false);
    vi.advanceTimersByTime(5000);
    expect(get().published).toBeNull();
    expect(get().sim.turnNumber).toBe(0);
  });

  it('from paused and from idle', () => {
    const { get } = setup();
    get().step();
    get().reset();
    expect(get().playback).toBe('idle');
    expect(get().published).toBeNull();
    get().reset();
    expect(get().playback).toBe('idle');
  });

  it('keeps the same belts, the opponent and the speed', () => {
    const { get } = setup();
    get().selectOpponent('L3');
    get().cycleSpeed();
    get().step();
    get().reset();
    expect(get().opponentId).toBe('L3');
    expect(get().speed).toBe(2);
    expect(playerTypes(get())).toEqual(DEFAULT_PLAYER_BELT.map((e) => e.type));
  });

  it('restarts seq numbering at 1', () => {
    const { get } = setup();
    get().step();
    get().step();
    expect(get().published?.seq).toBe(2);
    get().reset();
    get().step();
    expect(get().published?.seq).toBe(1);
  });
});

describe('speed', () => {
  it('cycles 1 -> 2 -> 4 -> 1', () => {
    const { get } = setup();
    const seen = [get().speed];
    for (let i = 0; i < 3; i++) {
      get().cycleSpeed();
      seen.push(get().speed);
    }
    expect(seen).toEqual([1, 2, 4, 1]);
  });

  it.each([
    [1, 600],
    [2, 300],
    [4, 120],
  ] as const)('speed %ix ticks every %i ms', (speed, ms) => {
    const { get } = setup();
    while (get().speed !== speed) get().cycleSpeed();
    get().play();
    vi.advanceTimersByTime(ms - 1);
    expect(get().published).toBeNull();
    vi.advanceTimersByTime(1);
    expect(get().published?.seq).toBe(1);
    vi.advanceTimersByTime(ms * 3);
    expect(get().published?.seq).toBe(4);
    get().stopClock();
  });

  it('changing speed mid-play restarts one interval without double ticks', () => {
    const { get } = setup();
    get().play();
    vi.advanceTimersByTime(600); // seq 1
    get().cycleSpeed(); // 2x -> 300 ms
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(299);
    expect(get().published?.seq).toBe(1);
    vi.advanceTimersByTime(1);
    expect(get().published?.seq).toBe(2);
    get().cycleSpeed(); // 4x -> 120 ms
    vi.advanceTimersByTime(120 * 5);
    expect(get().published?.seq).toBe(7);
    expect(vi.getTimerCount()).toBe(1);
    get().stopClock();
  });

  it('changing speed while not playing does not start the clock', () => {
    const { get, clock } = setup();
    get().cycleSpeed();
    expect(clock.isRunning()).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('speed persists across reset and opponent changes', () => {
    const { get } = setup();
    get().cycleSpeed();
    get().cycleSpeed();
    get().reset();
    get().selectOpponent('L2');
    expect(get().speed).toBe(4);
  });
});

describe('rapid toggling', () => {
  it('never leaves more than one interval', () => {
    const { get } = setup();
    for (let i = 0; i < 40; i++) {
      get().togglePlay();
      expect(vi.getTimerCount()).toBeLessThanOrEqual(1);
      get().cycleSpeed();
      expect(vi.getTimerCount()).toBeLessThanOrEqual(1);
    }
    get().pause();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('selectOpponent', () => {
  it('loads each preset belt, keeps the player belt, resets to idle', () => {
    const { get } = setup();
    get().addSticker('SHELL_HIDE');
    const expected: Record<string, string[]> = {
      L1: ['PEEK_HOP', 'SHELL_HIDE', 'CLONE_EGG'],
      L2: ['PEEK_HOP', 'PEEK_HOP', 'CLONE_EGG', 'BONK_HAMMER'],
      L3: ['PEEK_FAR', 'BOOT_CHASE', 'BONK_HAMMER'],
      L4: ['PEEK_FAR', 'BOOT_CHASE', 'BONK_HAMMER', 'CLONE_EGG'],
    };
    for (const [id, belt] of Object.entries(expected)) {
      get().step();
      get().selectOpponent(id as 'L1' | 'L2' | 'L3' | 'L4');
      expect(get().opponentId).toBe(id);
      expect(get().sim.species.ENEMY.belt.map((b) => b.type)).toEqual(belt);
      expect(playerTypes(get())).toEqual([...DEFAULT_PLAYER_BELT.map((e) => e.type), 'SHELL_HIDE']);
      expect(get().playback).toBe('idle');
      expect(get().published).toBeNull();
      expect(get().sim.turnNumber).toBe(0);
    }
  });

  it('while playing: stops the clock and returns to idle', () => {
    const { get, clock } = setup();
    get().play();
    vi.advanceTimersByTime(1200);
    get().selectOpponent('L4');
    expect(get().playback).toBe('idle');
    expect(clock.isRunning()).toBe(false);
    vi.advanceTimersByTime(5000);
    expect(get().published).toBeNull();
  });

  it('CUSTOM uses the sandbox belt', () => {
    const { get } = setup();
    get().selectOpponent('CUSTOM');
    expect(get().sim.species.ENEMY.belt.map((b) => b.type)).toEqual(['PEEK_HOP', 'BONK_HAMMER']);
    get().setCustomEnemyBelt(['SHELL_HIDE', 'CLONE_EGG', 'PEEK_FAR']);
    expect(get().opponentId).toBe('CUSTOM');
    expect(get().sim.species.ENEMY.belt.map((b) => b.type)).toEqual(['SHELL_HIDE', 'CLONE_EGG', 'PEEK_FAR']);
    expect(get().playback).toBe('idle');
  });

  it('setCustomEnemyBelt while another opponent is selected only stores the belt', () => {
    const { get } = setup();
    get().step();
    const sim = get().sim;
    get().setCustomEnemyBelt(['PEEK_FAR', 'PEEK_FAR']);
    expect(get().sim).toBe(sim);
    expect(get().playback).toBe('paused');
    get().selectOpponent('CUSTOM');
    expect(get().sim.species.ENEMY.belt.map((b) => b.type)).toEqual(['PEEK_FAR', 'PEEK_FAR']);
  });

  it('an invalid custom belt changes nothing', () => {
    const { get } = setup();
    get().selectOpponent('CUSTOM');
    const sim = get().sim;
    get().setCustomEnemyBelt(['PEEK_FAR']);
    get().setCustomEnemyBelt(Array<StickerType>(7).fill('PEEK_FAR'));
    expect(get().sim).toBe(sim);
    expect(get().customEnemyBelt.map((e) => e.type)).toEqual(['PEEK_HOP', 'BONK_HAMMER']);
  });
});

describe('player belt editing', () => {
  it('addSticker resizes the Player Critter immediately and resets to idle', () => {
    const { get } = setup();
    expect(get().sim.critters['P-0']?.bodyCells).toHaveLength(3);
    get().addSticker('PEEK_FAR');
    expect(playerTypes(get())).toEqual([...DEFAULT_PLAYER_BELT.map((e) => e.type), 'PEEK_FAR']);
    expect(get().sim.critters['P-0']?.bodyCells).toHaveLength(4);
    expect(get().playback).toBe('idle');
    expect(get().published).toBeNull();
  });

  it('removeStickerAt removes by index and shrinks the body', () => {
    const { get } = setup();
    get().removeStickerAt(1);
    expect(playerTypes(get())).toEqual(['PEEK_HOP', 'CLONE_EGG']);
    expect(get().sim.critters['P-0']?.bodyCells).toHaveLength(2);
  });

  it('setPlayerBelt replaces the whole belt', () => {
    const { get } = setup();
    get().setPlayerBelt(['SHELL_HIDE', 'BOOT_SLIDE', 'PEEK_SPIN', 'BONK_HAMMER', 'CLONE_EGG', 'PEEK_FAR']);
    expect(get().sim.critters['P-0']?.bodyCells).toHaveLength(6);
  });

  it('mid-battle edits reset the match, stop the clock and cancel stale ticks', () => {
    const { get, clock } = setup();
    get().play();
    vi.advanceTimersByTime(1800);
    expect(get().sim.turnNumber).toBeGreaterThan(0);
    get().addSticker('SHELL_HIDE');
    expect(get().playback).toBe('idle');
    expect(get().sim.turnNumber).toBe(0);
    expect(get().published).toBeNull();
    expect(clock.isRunning()).toBe(false);
    vi.advanceTimersByTime(5000);
    expect(get().published).toBeNull();
  });

  it('keeps body length equal to belt length after every edit', () => {
    const { get } = setup();
    const check = () => {
      const s = get().sim;
      for (const c of Object.values(s.critters)) {
        expect(c.bodyCells.length).toBe(s.species[c.species].belt.length);
      }
    };
    get().addSticker('PEEK_FAR');
    check();
    get().addSticker('PEEK_SPIN');
    check();
    get().removeStickerAt(0);
    check();
    get().setPlayerBelt(['BONK_HAMMER', 'CLONE_EGG']);
    check();
  });

  it('invalid edits leave state, playback and the running clock untouched', () => {
    const { get, clock } = setup();
    get().setPlayerBelt(['PEEK_HOP', 'BONK_HAMMER']);
    get().play();
    vi.advanceTimersByTime(600);
    const before = get();

    get().removeStickerAt(0); // would leave 1 sticker
    get().removeStickerAt(5); // out of range
    get().removeStickerAt(-1);
    get().removeStickerAt(1.5);
    get().setPlayerBelt([]);
    get().setPlayerBelt(['PEEK_HOP']);
    expect(get().sim).toBe(before.sim);
    expect(get().playback).toBe('playing');
    expect(get().published).toBe(before.published);
    expect(clock.isRunning()).toBe(true);

    get().setPlayerBelt(Array<StickerType>(6).fill('PEEK_HOP'));
    const full = get().sim;
    get().addSticker('PEEK_FAR'); // 7th sticker
    expect(get().sim).toBe(full);
    get().stopClock();
  });
});

describe('invariants over long runs', () => {
  it('at most one species holds a Target Lock at any time', () => {
    for (const opponent of ['L1', 'L2', 'L3', 'L4'] as const) {
      const { get } = setup();
      get().selectOpponent(opponent);
      for (let i = 0; i < 400 && get().playback !== 'finished'; i++) {
        get().step();
        const { PLAYER, ENEMY } = get().sim.species;
        expect(PLAYER.lockedTargetCritterId !== null && ENEMY.lockedTargetCritterId !== null).toBe(false);
      }
    }
  });

  it('seq increases by exactly 1 per tick', () => {
    const { get } = setup();
    let last = 0;
    for (let i = 0; i < 50 && get().playback !== 'finished'; i++) {
      get().step();
      const seq = get().published?.seq ?? 0;
      expect(seq).toBe(last + 1);
      last = seq;
    }
  });
});

describe('matchId', () => {
  it('starts at 0, ignores ticks, and bumps on reset, opponent change and belt change', () => {
    const { get } = setup();
    expect(get().matchId).toBe(0);
    get().step();
    get().step();
    expect(get().matchId).toBe(0);
    get().reset();
    expect(get().matchId).toBe(1);
    get().selectOpponent('L2');
    expect(get().matchId).toBe(2);
    get().addSticker('PEEK_FAR');
    expect(get().matchId).toBe(3);
  });

  it('does not change when an invalid belt is rejected', () => {
    const { get } = setup();
    get().setPlayerBelt(['PEEK_HOP']);
    expect(get().matchId).toBe(0);
  });
});

describe('setSpeciesBelt', () => {
  it('replaces the Player belt and returns to idle', () => {
    const { get } = setup();
    get().step();
    get().setSpeciesBelt('PLAYER', ['PEEK_FAR', 'BONK_HAMMER']);
    expect(playerTypes(get())).toEqual(['PEEK_FAR', 'BONK_HAMMER']);
    expect(get().playback).toBe('idle');
    expect(get().sim.turnNumber).toBe(0);
  });

  it('ignores the Enemy belt unless the opponent is CUSTOM', () => {
    const { get } = setup();
    const before = get().sim;
    get().setSpeciesBelt('ENEMY', ['PEEK_FAR', 'BONK_HAMMER']);
    expect(get().sim).toBe(before);
    expect(get().matchId).toBe(0);
  });

  it('applies the Enemy belt in CUSTOM, stops the clock and returns to idle', () => {
    const { get, clock } = setup();
    get().selectOpponent('CUSTOM');
    get().play();
    expect(clock.isRunning()).toBe(true);
    get().setSpeciesBelt('ENEMY', ['PEEK_FAR', 'BONK_HAMMER', 'CLONE_EGG', 'SHELL_HIDE']);
    expect(get().sim.species.ENEMY.belt.map((b) => b.type)).toEqual([
      'PEEK_FAR',
      'BONK_HAMMER',
      'CLONE_EGG',
      'SHELL_HIDE',
    ]);
    expect(get().playback).toBe('idle');
    expect(clock.isRunning()).toBe(false);
    expect(get().customEnemyBelt).toHaveLength(4);
  });

  it('leaves state unchanged for invalid belts, for both species', () => {
    const { get } = setup();
    get().selectOpponent('CUSTOM');
    const before = get().sim;
    const matchId = get().matchId;
    get().setSpeciesBelt('PLAYER', ['PEEK_HOP']);
    get().setSpeciesBelt('ENEMY', ['PEEK_HOP']);
    const tooLong: StickerType[] = Array.from({ length: 7 }, () => 'PEEK_HOP');
    get().setSpeciesBelt('PLAYER', tooLong);
    get().setSpeciesBelt('ENEMY', tooLong);
    expect(get().sim).toBe(before);
    expect(get().matchId).toBe(matchId);
  });
});

describe('directions and facings (v2)', () => {
  it('addSticker uses the default direction unless one is given', () => {
    const { get } = setup();
    get().addSticker('BOOT_SLIDE');
    get().addSticker('CLONE_EGG', 'DOWN');
    get().addSticker('BONK_HAMMER', 'LEFT'); // direction-free: the engine keeps the canonical UP
    expect(get().sim.species.PLAYER.belt.map((s) => [s.type, s.direction])).toEqual([
      ['PEEK_HOP', 'RIGHT'],
      ['BONK_HAMMER', 'UP'],
      ['CLONE_EGG', 'RIGHT'],
      ['BOOT_SLIDE', 'LEFT'],
      ['CLONE_EGG', 'DOWN'],
      ['BONK_HAMMER', 'UP'],
    ]);
  });

  it('setPlayerBelt keeps chosen directions and resets to idle', () => {
    const { get } = setup();
    get().step();
    get().setPlayerBelt([
      { type: 'PEEK_HOP', direction: 'DOWN' },
      { type: 'BONK_HAMMER', direction: 'UP' },
    ]);
    expect(get().sim.species.PLAYER.belt.map((s) => s.direction)).toEqual(['DOWN', 'UP']);
    expect(get().playback).toBe('idle');
  });

  it('starts with both facings LEFT', () => {
    const { get } = setup();
    expect(get().facing).toEqual({ PLAYER: 'LEFT', ENEMY: 'LEFT' });
    expect(get().sim.startFacing).toEqual({ PLAYER: 'LEFT', ENEMY: 'LEFT' });
  });

  it('setFacing(PLAYER) lays the Player out vertically, resets to idle, stops the clock and bumps matchId (sandbox)', () => {
    const { get, clock } = setup();
    get().selectOpponent('CUSTOM');
    get().play();
    expect(clock.isRunning()).toBe(true);
    const id = get().matchId;
    get().setFacing('PLAYER', 'DOWN');
    expect(get().facing.PLAYER).toBe('DOWN');
    expect(get().sim.critters['P-0']?.bodyCells).toEqual([16, 8, 0]);
    expect(get().playback).toBe('idle');
    expect(clock.isRunning()).toBe(false);
    expect(get().matchId).toBe(id + 1);
  });

  it('belt edits and resets keep the facing', () => {
    const { get } = setup();
    get().selectOpponent('CUSTOM');
    get().setFacing('PLAYER', 'DOWN');
    get().addSticker('PEEK_FAR');
    expect(get().sim.critters['P-0']?.bodyCells).toEqual([24, 16, 8, 0]);
    get().reset();
    expect(get().sim.critters['P-0']?.bodyCells).toEqual([24, 16, 8, 0]);
    expect(get().facing.PLAYER).toBe('DOWN');
  });

  it('setFacing is ignored against a preset (the umpire places the Critters) and works in Custom Sandbox', () => {
    const { get } = setup();
    const sim = get().sim;
    get().setFacing('ENEMY', 'DOWN');
    get().setFacing('PLAYER', 'UP');
    expect(get().sim).toBe(sim);
    expect(get().facing).toEqual({ PLAYER: 'LEFT', ENEMY: 'LEFT' });

    get().selectOpponent('CUSTOM');
    get().setFacing('ENEMY', 'DOWN');
    expect(get().facing.ENEMY).toBe('DOWN');
    expect(get().sim.critters['E-0']?.bodyCells).toEqual([31, 23]);
  });

  it('choosing a preset sends both facings back to LEFT', () => {
    const { get } = setup();
    get().selectOpponent('CUSTOM');
    get().setFacing('ENEMY', 'DOWN');
    get().setFacing('PLAYER', 'DOWN');
    get().selectOpponent('L2');
    expect(get().facing).toEqual({ PLAYER: 'LEFT', ENEMY: 'LEFT' });
    expect(get().sim.startFacing).toEqual({ PLAYER: 'LEFT', ENEMY: 'LEFT' });
  });
  it('the custom Enemy belt keeps its directions', () => {
    const { get } = setup();
    get().selectOpponent('CUSTOM');
    get().setSpeciesBelt('ENEMY', [
      { type: 'PEEK_FAR', direction: 'DOWN' },
      { type: 'BONK_HAMMER', direction: 'UP' },
    ]);
    expect(get().customEnemyBelt).toEqual([
      { type: 'PEEK_FAR', direction: 'DOWN' },
      { type: 'BONK_HAMMER', direction: 'UP' },
    ]);
    expect(get().sim.species.ENEMY.belt.map((s) => s.direction)).toEqual(['DOWN', 'UP']);
  });
});

describe('start cell (sandbox)', () => {
  it('placeStart is ignored against a preset', () => {
    const { get } = setup();
    const sim = get().sim;
    expect(get().placeStart(30)).toBe(false);
    expect(get().sim).toBe(sim);
  });

  it('placeStart moves the edit target head, trailing opposite to its facing, and bumps matchId', () => {
    const { get } = setup();
    get().selectOpponent('CUSTOM');
    const id = get().matchId;
    expect(get().placeStart(27)).toBe(true);
    expect(get().sim.critters['P-0']?.bodyCells).toEqual([27, 28, 29]); // facing LEFT: body to the right
    expect(get().startHead.PLAYER).toBe(27);
    expect(get().matchId).toBe(id + 1);

    get().setEditTarget('ENEMY');
    expect(get().placeStart(46)).toBe(true);
    expect(get().sim.critters['E-0']?.bodyCells).toEqual([46, 47]); // wraps nothing; body to the right
  });

  it('placeStart refuses an overlap with the other Critter and changes nothing', () => {
    const { get } = setup();
    get().selectOpponent('CUSTOM');
    get().setEditTarget('ENEMY');
    get().placeStart(20);
    get().setEditTarget('PLAYER');
    const sim = get().sim;
    expect(get().placeStart(19)).toBe(false); // player body 19,20,21 would hit the enemy at 20
    expect(get().sim).toBe(sim);
  });

  it('wraps the body on the torus when the head is near an edge', () => {
    const { get } = setup();
    get().selectOpponent('CUSTOM');
    get().placeStart(7); // row 0, last column, facing LEFT: body continues at the start of the same row
    expect(get().sim.critters['P-0']?.bodyCells).toEqual([7, 0, 1]);
  });

  it('is refused once the match has started', () => {
    const { get } = setup();
    get().selectOpponent('CUSTOM');
    get().step();
    expect(get().placeStart(30)).toBe(false);
  });

  it('keeps the start cell through facing changes and resets, and drops it when a longer body would overlap', () => {
    const { get } = setup();
    get().selectOpponent('CUSTOM');
    get().placeStart(27);
    get().setFacing('PLAYER', 'DOWN');
    expect(get().sim.critters['P-0']?.bodyCells).toEqual([27, 19, 11]); // body trails upward
    get().reset();
    expect(get().sim.critters['P-0']?.bodyCells).toEqual([27, 19, 11]);

    // Enemy right where a 4th Player segment would land (facing DOWN: 27, 19, 11, 3).
    get().setEditTarget('ENEMY');
    get().placeStart(3);
    expect(get().startHead.ENEMY).toBe(3);
    get().addSticker('PEEK_FAR'); // Player body grows to 4 and would overlap: fall back to default layout
    expect(get().startHead).toEqual({ PLAYER: null, ENEMY: null });
  });

  it('choosing a preset returns to the umpire layout, and non-sandbox edit target is the Player', () => {
    const { get } = setup();
    get().selectOpponent('CUSTOM');
    get().placeStart(27);
    get().setEditTarget('ENEMY');
    get().selectOpponent('L1');
    expect(get().startHead).toEqual({ PLAYER: null, ENEMY: null });
    expect(get().editTarget).toBe('PLAYER');
    get().setEditTarget('ENEMY');
    expect(get().editTarget).toBe('PLAYER');
  });
});

describe('Peek patience (sandbox)', () => {
  it('is ignored against a preset', () => {
    const { get } = setup();
    const sim = get().sim;
    get().setPatience('PLAYER', 3);
    expect(get().sim).toBe(sim);
    expect(get().patience).toEqual({ PLAYER: 8, ENEMY: 8 });
  });

  it('sets a species patience, restarts the match and survives belt edits and resets', () => {
    const { get, clock } = setup();
    get().selectOpponent('CUSTOM');
    get().play();
    const id = get().matchId;
    get().setPatience('PLAYER', 3);
    expect(get().patience.PLAYER).toBe(3);
    expect(get().sim.species.PLAYER.maxPeekMisses).toBe(3);
    expect(get().playback).toBe('idle');
    expect(clock.isRunning()).toBe(false);
    expect(get().matchId).toBe(id + 1);

    get().addSticker('PEEK_FAR');
    expect(get().patience.PLAYER).toBe(3);
    get().reset();
    expect(get().sim.species.PLAYER.maxPeekMisses).toBe(3);
  });

  it('rejects out-of-range values, and choosing a preset restores 8', () => {
    const { get } = setup();
    get().selectOpponent('CUSTOM');
    get().setPatience('ENEMY', 0);
    get().setPatience('ENEMY', 17);
    expect(get().patience.ENEMY).toBe(8);
    get().setPatience('ENEMY', 16);
    expect(get().patience.ENEMY).toBe(16);
    get().selectOpponent('L2');
    expect(get().patience).toEqual({ PLAYER: 8, ENEMY: 8 });
  });
});