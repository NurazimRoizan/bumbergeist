import { entriesOf } from '../core';
import type { SpeciesId, VisualEffect } from '../core';
import { toBeltKey } from '../store/beltModel';
import { validSelectionIndex } from '../store/editorStore';
import type { EditorState } from '../store/editorStore';
import type { GameStore, PlaybackState } from '../store/useGameStore';
import type { Signal, SlotPosition } from './tutorialScript';
import { SLOT_POSITIONS } from './tutorialScript';

/**
 * What the tutorial reads from the game and editor stores, as plain values (design section 5). `signalsFrom` turns it
 * into the signals a step can wait for. Both are pure, so they run in Vitest's node environment; `snapshotFrom` is
 * the thin adapter from the real stores.
 */
export interface TutorialSnapshot {
  /** The selected belt slot of the player's belt, 0-based, or null (a selection from another match does not count). */
  readonly selectedSlot: number | null;
  /** The sticker cards can be tapped: the phone's picker panel is open, or the screen is wide enough to always show them. */
  readonly cardsShown: boolean;
  /** The player's belt as a comma-joined key (`toBeltKey`), compared with the lesson's fixed belt. */
  readonly playerBeltKey: string;
  readonly playback: PlaybackState;
  /** Engine turns played in this match; 0 for a fresh match. */
  readonly turnNumber: number;
  /** The player's species holds a lock on an enemy right now. */
  readonly playerHasLock: boolean;
  /** The latest effect of the match, or null (after a reset). A lock is gone again by the time the Bonk lands. */
  readonly lastEffect: VisualEffect | null;
  readonly winner: SpeciesId | 'DRAW' | null;
}

const byPlayer = (effect: VisualEffect): boolean => 'critterId' in effect && effect.critterId.startsWith('P');
const byEnemy = (effect: VisualEffect): boolean => 'critterId' in effect && effect.critterId.startsWith('E');

/**
 * The signals that are true for this snapshot. Pure and stateless: a lock or a whiff lasts only one step, so the
 * reducer remembers a signal that came earlier than the step that waits for it (design section 5).
 */
export function signalsFrom(snapshot: TutorialSnapshot, fixedBeltKey: string): ReadonlySet<Signal> {
  const signals = new Set<Signal>();

  if (snapshot.selectedSlot !== null) {
    const position = snapshot.selectedSlot + 1;
    const slot = SLOT_POSITIONS.find((n): n is SlotPosition => n === position);
    if (slot !== undefined) signals.add(`slotSelected:${slot}`);
  }

  if (snapshot.cardsShown) signals.add('pickerOpened');
  if (snapshot.playerBeltKey === fixedBeltKey) signals.add('beltFixed');

  // A match that has moved on is "started" even when it is paused or finished again.
  if (snapshot.playback === 'playing' || snapshot.turnNumber > 0 || snapshot.winner !== null) signals.add('playbackStarted');

  const effect = snapshot.lastEffect;
  const justSpotted = effect?.type === 'PEEK_PING' && effect.hit && effect.species === 'PLAYER';
  if (snapshot.playerHasLock || justSpotted) signals.add('locked');
  if (effect?.type === 'BONK_FIZZLE' && byPlayer(effect)) signals.add(effect.reason === 'OUT_OF_RANGE' ? 'tooFar' : 'nothingSpotted');
  if (effect?.type === 'HAMMER_SMASH' && byEnemy(effect)) signals.add('bonked');

  if (snapshot.playback === 'finished' || snapshot.winner !== null) signals.add('matchFinished');
  if (snapshot.winner === 'PLAYER') signals.add('won');

  return signals;
}

/**
 * Reads the snapshot from the two real stores (the tutorial edits the player's belt, so the target is PLAYER).
 * `cardsAlwaysShown` is true on the wider layouts, where the sticker cards are always in the page.
 */
export function snapshotFrom(
  game: Pick<GameStore, 'sim' | 'playback' | 'matchId' | 'published'>,
  editor: Pick<EditorState, 'selection' | 'pickerOpen'>,
  cardsAlwaysShown = false,
): TutorialSnapshot {
  const belt = game.sim.species.PLAYER.belt;
  return {
    selectedSlot: validSelectionIndex(editor.selection, game.matchId, 'PLAYER', belt.length),
    cardsShown: cardsAlwaysShown || editor.pickerOpen,
    playerBeltKey: toBeltKey(entriesOf(belt)),
    playback: game.playback,
    turnNumber: game.sim.turnNumber,
    playerHasLock: game.sim.species.PLAYER.lockedTargetCritterId !== null,
    lastEffect: game.published?.effect ?? null,
    winner: game.sim.winner,
  };
}
