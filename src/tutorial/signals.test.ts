import { describe, expect, it } from 'vitest';
import { toBeltKey } from '../store/beltModel';
import { createEditorStore } from '../store/editorStore';
import { createGameStore } from '../store/useGameStore';
import { signalsFrom, snapshotFrom } from './signals';
import type { TutorialSnapshot } from './signals';
import { FIXED_BELT, START_BELT } from './tutorialBelts';

const FIXED_KEY = toBeltKey(FIXED_BELT);
const START_KEY = toBeltKey(START_BELT);

const snap = (over: Partial<TutorialSnapshot> = {}): TutorialSnapshot => ({
  selectedSlot: null,
  cardsShown: false,
  playerBeltKey: START_KEY,
  playback: 'idle',
  turnNumber: 0,
  playerHasLock: false,
  lastEffect: null,
  winner: null,
  ...over,
});

describe('signalsFrom', () => {
  it('has no signal for a fresh match with the starting belt', () => {
    expect([...signalsFrom(snap(), FIXED_KEY)]).toEqual([]);
  });

  it('slotSelected uses 1-based positions', () => {
    expect([...signalsFrom(snap({ selectedSlot: 0 }), FIXED_KEY)]).toEqual(['slotSelected:1']);
    expect([...signalsFrom(snap({ selectedSlot: 2 }), FIXED_KEY)]).toEqual(['slotSelected:3']);
    expect(signalsFrom(snap({ selectedSlot: 6 }), FIXED_KEY).size).toBe(0); // there is no slot 7
  });

  it('beltFixed only when the belt equals the fixed belt, so a wrong direction does not count', () => {
    expect(signalsFrom(snap({ playerBeltKey: FIXED_KEY }), FIXED_KEY).has('beltFixed')).toBe(true);
    const wrong = toBeltKey([{ type: 'PEEK_HOP', direction: 'UP' }, { type: 'BONK_HAMMER', direction: 'UP' }]);
    expect(signalsFrom(snap({ playerBeltKey: wrong }), FIXED_KEY).has('beltFixed')).toBe(false);
    expect(signalsFrom(snap({ playerBeltKey: START_KEY }), FIXED_KEY).has('beltFixed')).toBe(false);
  });

  it('playbackStarted when playing, after a turn, or finished; not when idle or reset', () => {
    expect(signalsFrom(snap({ playback: 'playing' }), FIXED_KEY).has('playbackStarted')).toBe(true);
    expect(signalsFrom(snap({ playback: 'paused', turnNumber: 4 }), FIXED_KEY).has('playbackStarted')).toBe(true);
    expect(signalsFrom(snap({ playback: 'finished', turnNumber: 8, winner: 'PLAYER' }), FIXED_KEY).has('playbackStarted')).toBe(true);
    expect(signalsFrom(snap({ playback: 'idle' }), FIXED_KEY).has('playbackStarted')).toBe(false);
    expect(signalsFrom(snap({ playback: 'paused' }), FIXED_KEY).has('playbackStarted')).toBe(false);
  });

  it('locked while the player holds a lock, and on the step that spotted the enemy', () => {
    expect(signalsFrom(snap({ playerHasLock: true }), FIXED_KEY).has('locked')).toBe(true);
    const spotted = snap({
      lastEffect: { type: 'PEEK_PING', critterId: 'P-0', species: 'PLAYER', cell: 3, hit: true, targetCritterId: 'E-0', direction: 'DOWN', stoleLock: false, comboStep: 1 },
    });
    expect(signalsFrom(spotted, FIXED_KEY).has('locked')).toBe(true);
    const miss = snap({
      lastEffect: { type: 'PEEK_PING', critterId: 'P-0', species: 'PLAYER', cell: 3, hit: false, targetCritterId: null, direction: 'DOWN', stoleLock: false, comboStep: 0 },
    });
    expect(signalsFrom(miss, FIXED_KEY).has('locked')).toBe(false);
    const enemySpot = snap({
      lastEffect: { type: 'PEEK_PING', critterId: 'E-0', species: 'ENEMY', cell: 9, hit: true, targetCritterId: 'P-0', direction: 'UP', stoleLock: false, comboStep: 1 },
    });
    expect(signalsFrom(enemySpot, FIXED_KEY).has('locked')).toBe(false);
  });

  it('pickerOpened while the sticker cards can be tapped', () => {
    expect(signalsFrom(snap({ cardsShown: true }), FIXED_KEY).has('pickerOpened')).toBe(true);
    expect(signalsFrom(snap({ cardsShown: false }), FIXED_KEY).has('pickerOpened')).toBe(false);
  });

  it('tooFar, nothingSpotted and bonked come from the latest effect, and only for the right side', () => {
    const far = snap({ lastEffect: { type: 'BONK_FIZZLE', critterId: 'P-0', reason: 'OUT_OF_RANGE', targetCell: 40 } });
    expect(signalsFrom(far, FIXED_KEY).has('tooFar')).toBe(true);
    expect(signalsFrom(far, FIXED_KEY).has('nothingSpotted')).toBe(false);
    const none = snap({ lastEffect: { type: 'BONK_FIZZLE', critterId: 'P-1', reason: 'NO_LOCK', targetCell: null } });
    expect(signalsFrom(none, FIXED_KEY).has('nothingSpotted')).toBe(true);
    const enemyWhiff = snap({ lastEffect: { type: 'BONK_FIZZLE', critterId: 'E-0', reason: 'NO_LOCK', targetCell: null } });
    expect(signalsFrom(enemyWhiff, FIXED_KEY).size).toBe(0);
    const bonked = snap({ lastEffect: { type: 'HAMMER_SMASH', critterId: 'E-0', targetCritterId: 'P-0', cells: [8, 9] } });
    expect(signalsFrom(bonked, FIXED_KEY).has('bonked')).toBe(true);
    const weBonk = snap({ lastEffect: { type: 'HAMMER_SMASH', critterId: 'P-0', targetCritterId: 'E-0', cells: [40] } });
    expect(signalsFrom(weBonk, FIXED_KEY).has('bonked')).toBe(false);
  });

  it('matchFinished and won', () => {
    const won = signalsFrom(snap({ playback: 'finished', winner: 'PLAYER', turnNumber: 8 }), FIXED_KEY);
    expect(won.has('matchFinished')).toBe(true);
    expect(won.has('won')).toBe(true);
    const lost = signalsFrom(snap({ playback: 'finished', winner: 'ENEMY', turnNumber: 40 }), FIXED_KEY);
    expect(lost.has('matchFinished')).toBe(true);
    expect(lost.has('won')).toBe(false);
    const draw = signalsFrom(snap({ playback: 'finished', winner: 'DRAW', turnNumber: 40 }), FIXED_KEY);
    expect(draw.has('won')).toBe(false);
    expect(signalsFrom(snap({ playback: 'playing', turnNumber: 3 }), FIXED_KEY).has('matchFinished')).toBe(false);
  });
});

describe('snapshotFrom with the real stores', () => {
  it('reads the selection only while it belongs to this match', () => {
    const game = createGameStore();
    const editor = createEditorStore();
    const matchId = game.getState().matchId;
    editor.getState().select({ index: 0, matchId, species: 'PLAYER' });
    expect(snapshotFrom(game.getState(), editor.getState()).selectedSlot).toBe(0);
    game.getState().setPlayerBelt(START_BELT); // a new match: the old selection no longer counts
    expect(snapshotFrom(game.getState(), editor.getState()).selectedSlot).toBeNull();
    game.getState().stopClock();
  });

  it('turns the player belt into a key that matches the fixed belt, and signals follow the match', () => {
    const game = createGameStore();
    const editor = createEditorStore();
    game.getState().setPlayerBelt(START_BELT);
    let signals = signalsFrom(snapshotFrom(game.getState(), editor.getState()), FIXED_KEY);
    expect(signals.has('beltFixed')).toBe(false);
    expect(signals.has('playbackStarted')).toBe(false);

    game.getState().setPlayerBelt(FIXED_BELT);
    signals = signalsFrom(snapshotFrom(game.getState(), editor.getState()), FIXED_KEY);
    expect(signals.has('beltFixed')).toBe(true);

    // Step the real match. The sandbox start has nothing in reach of a Frog Peek, so the enemy is moved 2 tiles below the
    // player's head (cell 24) and the belt looks DOWN: only the signals are checked, not the lesson's own belt.
    game.getState().setPlayerBelt([{ type: 'PEEK_HOP', direction: 'DOWN' }, { type: 'BONK_HAMMER', direction: 'UP' }]);
    game.getState().setEditTarget('ENEMY');
    game.getState().placeStart(24);
    const seen = new Set<string>();
    for (let i = 0; i < 400 && game.getState().sim.winner === null; i++) {
      game.getState().step();
      for (const s of signalsFrom(snapshotFrom(game.getState(), editor.getState()), FIXED_KEY)) seen.add(s);
    }
    expect(seen.has('playbackStarted')).toBe(true);
    expect(seen.has('locked')).toBe(true);
    game.getState().stopClock();
  });
});
