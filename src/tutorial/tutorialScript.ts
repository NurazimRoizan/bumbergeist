import { STICKER_TYPES } from '../core';
import type { Direction, StickerType } from '../core';

/**
 * The tutorial's scripts as data (tutorial requirement 2.5): the text lives here, not in components, so it can be
 * edited, translated and checked for length. Five lessons (D62 to D67); the wording is approved by the owner (lesson 1:
 * D70, D71; lessons 2 to 5: D73). Pure: no React, no stores.
 */

/** Slot positions are 1-based, like the numbers on the belt ("Slot 1"). */
export type SlotPosition = 1 | 2 | 3 | 4 | 5 | 6;

/** The `data-tour` names an overlay can spotlight. `none` is a centered message with no spotlight. */
export type TourAnchor =
  | 'none'
  | 'territory'
  | 'arena'
  | 'belt'
  | `slot-${SlotPosition}`
  | 'direction'
  | 'play'
  | 'lock-chip'
  | `card-${StickerType}`;

/** Facts read from the stores that can complete a step or make one appear (`signalsFrom` makes them). */
export type Signal =
  /** The slot at this 1-based position was selected (on a phone that also opens its direction cross). */
  | `slotSelected:${SlotPosition}`
  /** The sticker cards can be tapped: the picker panel is open on a phone; always on wider screens. */
  | 'pickerOpened'
  /** The player's belt equals the lesson's fixed belt, so a wrong direction or sticker does not count. */
  | 'beltFixed'
  | 'playbackStarted'
  /** The player's Critter has spotted the enemy (the lock chip shows). */
  | 'locked'
  /** The player's Bonk had a target but it was more than 3 tiles away. */
  | 'tooFar'
  /** The player's Bonk had nothing spotted to hit. */
  | 'nothingSpotted'
  /** The enemy bonked one of the player's Critters. */
  | 'bonked'
  | 'matchFinished'
  | 'won';

/** What the picture in the bubble shows: a sticker's own picture, or one of a few icons. */
export type StepPicture = 'guide' | 'territory' | 'belt' | 'play' | 'lock' | 'win' | 'plus' | 'down' | `sticker-${StickerType}`;

/** What the tutorial does for the child when a step stays stuck for 20 s (design section 5). */
export type Assist =
  | { readonly kind: 'selectSlot'; readonly slot: SlotPosition }
  | { readonly kind: 'openPicker' }
  | { readonly kind: 'fixBelt' }
  | { readonly kind: 'play' };

export interface TutorialStep {
  /** Stable name, used by tests and screenshots. */
  readonly id: string;
  readonly anchor: TourAnchor;
  /** Spotlighted instead when `anchor` is not in the page, so the child is never left with nothing to tap. */
  readonly fallbackAnchor?: TourAnchor;
  /** A part of the anchor the hand points at (a CSS selector inside it), e.g. the one arrow to tap on the cross. */
  readonly pointAt?: string;
  /** A second element to spotlight with the anchor, e.g. the board while the child watches the spotted chip. */
  readonly alsoSpot?: TourAnchor;
  /** Which side of the anchor the bubble prefers (below by default); the other side is used when this one has no room. */
  readonly bubble?: 'above' | 'below';
  /** At most `MAX_STEP_WORDS` words. `{mine}` and `{theirs}` become the species names of the current theme. */
  readonly text: string;
  readonly picture: StepPicture;
  /** `next` is a tap on Next (or the bubble); anything else ends the step by itself. */
  readonly waitFor: 'next' | Signal;
  /**
   * A Next step that stays out of sight while the child watches the match, and shows (and pauses the match) when this
   * signal comes: "Spotted! But the hammer can't reach." after the Bonk whiffs.
   */
  readonly appearOn?: Signal;
  /**
   * A second try starts here (the child fixes the belt after watching it fail): undoing the fix goes back no further
   * than this step, and the signals of the first try are forgotten.
   */
  readonly checkpoint?: true;
  /** Shown instead of the text when the child did something that does not help (at most `MAX_STEP_WORDS` words). */
  readonly nudge?: string;
  /** Runs for the child after 20 s without progress. Only steps that wait for a signal have one. */
  readonly assist?: Assist;
}

export const MAX_STEP_WORDS = 8;
export const MAX_LESSON_STEPS = 9;

export const SLOT_POSITIONS: readonly SlotPosition[] = [1, 2, 3, 4, 5, 6];

/** Every anchor a step may use (the overlay and the `data-tour` attributes agree with this list). */
export const KNOWN_ANCHORS: readonly TourAnchor[] = [
  'none',
  'territory',
  'arena',
  'belt',
  ...SLOT_POSITIONS.map((n): TourAnchor => `slot-${n}`),
  'direction',
  'play',
  'lock-chip',
  ...STICKER_TYPES.map((type): TourAnchor => `card-${type}`),
];

/** The arrow of the direction cross for `direction` (`DirectionPad` marks each with `data-dir`). */
const arrow = (direction: Direction): string => `[data-dir="${direction}"]`;

const PLAY_AGAIN: TutorialStep = {
  id: 'play-again',
  anchor: 'play',
  text: 'Press Play again!',
  picture: 'play',
  waitFor: 'playbackStarted',
  assist: { kind: 'play' },
};
const KNOCKOUT_WIN: TutorialStep = { id: 'win', anchor: 'none', text: 'Knocked out! You win!', picture: 'win', waitFor: 'next' };
/** The plus on the first empty slot opens the sticker picker (phones). On wider screens the cards are always there, so it passes at once. */
const tapPlus = (slot: SlotPosition, checkpoint: boolean): TutorialStep => ({
  id: 'tap-plus',
  anchor: `slot-${slot}`,
  text: 'Tap the plus!',
  picture: 'plus',
  waitFor: 'pickerOpened',
  ...(checkpoint ? { checkpoint: true as const } : {}),
  assist: { kind: 'openPicker' },
});
const addSticker = (type: StickerType, text: string): TutorialStep => ({
  id: 'add-sticker',
  anchor: `card-${type}`,
  text,
  picture: `sticker-${type}`,
  waitFor: 'beltFixed',
  assist: { kind: 'fixBelt' },
});

/**
 * Lesson 1, "Spot and bonk": the player's belt is Peek then Mega Bonk with the Peek turned the wrong way; the child
 * taps the Peek, turns it down, presses Play and watches. The Peek's direction is a sweep order, not an aim, so step 5
 * names a direction the cross shows, and the hand points at that arrow.
 */
export const LESSON_1_STEPS: readonly TutorialStep[] = [
  { id: 'hello', anchor: 'none', text: 'Help the {mine} win!', picture: 'guide', waitFor: 'next' },
  { id: 'territory', anchor: 'territory', text: 'More tiles wins! Or bonk them all!', picture: 'territory', waitFor: 'next' },
  { id: 'belt', anchor: 'belt', text: 'Your plan runs in order, then again!', picture: 'belt', waitFor: 'next' },
  {
    id: 'tap-peek',
    anchor: 'slot-1',
    text: 'Tap the Peek!',
    picture: 'sticker-PEEK_HOP',
    waitFor: 'slotSelected:1',
    assist: { kind: 'selectSlot', slot: 1 },
  },
  {
    id: 'point-peek',
    anchor: 'direction',
    pointAt: arrow('DOWN'),
    // On a phone a wrong tap closes the cross; then the Peek is spotlighted so the child can open it again.
    fallbackAnchor: 'slot-1',
    // Above the cross, so the bubble does not cover the belt where the Peek is.
    bubble: 'above',
    text: 'Make the Peek look down!',
    picture: 'sticker-PEEK_HOP',
    waitFor: 'beltFixed',
    nudge: 'Not that way. Look down!',
    assist: { kind: 'fixBelt' },
  },
  { id: 'play', anchor: 'play', text: 'Press Play and watch!', picture: 'play', waitFor: 'playbackStarted', assist: { kind: 'play' } },
  { id: 'spotted', anchor: 'lock-chip', alsoSpot: 'arena', text: 'Watch! It looks, then bonks.', picture: 'lock', waitFor: 'matchFinished' },
  KNOCKOUT_WIN,
];

/** Lesson 2, "Far away": Far Peek spots the enemy, the Bonk cannot reach it, a Chase Hop walks closer. */
export const LESSON_2_STEPS: readonly TutorialStep[] = [
  { id: 'far-peek', anchor: 'slot-1', text: 'Far Peek looks far away!', picture: 'sticker-PEEK_FAR', waitFor: 'next' },
  { id: 'play', anchor: 'play', text: 'Press Play and watch!', picture: 'play', waitFor: 'playbackStarted', assist: { kind: 'play' } },
  { id: 'too-far', anchor: 'lock-chip', alsoSpot: 'arena', text: "Spotted! But the hammer can't reach.", picture: 'lock', waitFor: 'next', appearOn: 'tooFar' },
  tapPlus(3, true),
  addSticker('BOOT_CHASE', 'Add the Chase Hop! It walks closer.'),
  { ...PLAY_AGAIN, text: 'Now press Play again!' },
  { id: 'watch', anchor: 'lock-chip', alsoSpot: 'arena', text: 'It walks up, then bonks!', picture: 'sticker-BOOT_CHASE', waitFor: 'matchFinished' },
  KNOCKOUT_WIN,
];

/** Lesson 3, "Close by": Dizzy Peek checks only the four tiles around; the Rocket Hop must walk next to the enemy first. */
export const LESSON_3_STEPS: readonly TutorialStep[] = [
  { id: 'dizzy', anchor: 'slot-2', text: 'Dizzy Peek looks all around you!', picture: 'sticker-PEEK_SPIN', waitFor: 'next' },
  { id: 'rocket', anchor: 'slot-1', text: 'Rocket Hop walks one tile first.', picture: 'sticker-BOOT_SLIDE', waitFor: 'next' },
  { id: 'play', anchor: 'play', text: 'Press Play and watch!', picture: 'play', waitFor: 'playbackStarted', assist: { kind: 'play' } },
  { id: 'nothing-near', anchor: 'lock-chip', alsoSpot: 'arena', text: 'Oops! It hopped away. Nothing near.', picture: 'sticker-BOOT_SLIDE', waitFor: 'next', appearOn: 'nothingSpotted' },
  {
    id: 'tap-rocket',
    anchor: 'slot-1',
    text: 'Tap the Rocket Hop!',
    picture: 'sticker-BOOT_SLIDE',
    waitFor: 'slotSelected:1',
    checkpoint: true,
    assist: { kind: 'selectSlot', slot: 1 },
  },
  {
    id: 'point-rocket',
    anchor: 'direction',
    pointAt: arrow('DOWN'),
    fallbackAnchor: 'slot-1',
    bubble: 'above',
    text: 'Make it hop down!',
    picture: 'down',
    waitFor: 'beltFixed',
    nudge: 'Not that way. Hop down!',
    assist: { kind: 'fixBelt' },
  },
  PLAY_AGAIN,
  { id: 'watch', anchor: 'lock-chip', alsoSpot: 'arena', text: 'Hop, look, bonk!', picture: 'sticker-BONK_HAMMER', waitFor: 'matchFinished' },
  KNOCKOUT_WIN,
];

/** Lesson 4, "Make more": the enemy always hides, so the only way to win is more tiles when time is up. */
export const LESSON_4_STEPS: readonly TutorialStep[] = [
  { id: 'hiding', anchor: 'none', text: 'They hide in shells. No bonking!', picture: 'sticker-SHELL_HIDE', waitFor: 'next' },
  { id: 'tiles', anchor: 'territory', text: 'Then more tiles wins!', picture: 'territory', waitFor: 'next' },
  tapPlus(3, false),
  addSticker('CLONE_EGG', 'Add a Clone Egg!'),
  { id: 'play', anchor: 'play', text: 'Press Play and watch!', picture: 'play', waitFor: 'playbackStarted', assist: { kind: 'play' } },
  { id: 'watch', anchor: 'territory', alsoSpot: 'arena', text: 'Babies make more tiles!', picture: 'sticker-CLONE_EGG', waitFor: 'matchFinished' },
  { id: 'win', anchor: 'none', text: "Time's up! More tiles! You win!", picture: 'win', waitFor: 'next' },
];

/** Lesson 5, "Hide!": the enemy hunts and bonks first; a Hidey Shell wipes its spot and keeps the Critter safe. */
export const LESSON_5_STEPS: readonly TutorialStep[] = [
  { id: 'hammer', anchor: 'none', text: 'Watch out! They have a hammer!', picture: 'sticker-BONK_HAMMER', waitFor: 'next' },
  { id: 'play', anchor: 'play', text: 'Press Play and watch!', picture: 'play', waitFor: 'playbackStarted', assist: { kind: 'play' } },
  { id: 'bonked', anchor: 'territory', alsoSpot: 'arena', text: 'Bonk! They spotted you first.', picture: 'lock', waitFor: 'next', appearOn: 'bonked' },
  tapPlus(3, true),
  addSticker('SHELL_HIDE', 'Add a Hidey Shell!'),
  PLAY_AGAIN,
  { id: 'watch', anchor: 'lock-chip', alsoSpot: 'arena', text: 'The shell hides you. Now bonk!', picture: 'sticker-SHELL_HIDE', waitFor: 'matchFinished' },
  KNOCKOUT_WIN,
];

/** The text with the species names put in. */
export const fillText = (text: string, names: { readonly mine: string; readonly theirs: string }): string =>
  text.replace(/\{mine\}/g, names.mine).replace(/\{theirs\}/g, names.theirs);

/**
 * True when the child has to tap the lit control to go on (a slot, the plus, a sticker card, an arrow, Play): only
 * then the hand points at it. On the other steps the child just looks (Next moves on, or the match plays), so a hand
 * would invite a tap that does nothing; the ring breathes slowly instead (owner, during the phone test).
 */
export const asksForTap = (step: TutorialStep): boolean =>
  step.waitFor === 'pickerOpened' || step.waitFor === 'beltFixed' || step.waitFor === 'playbackStarted' || step.waitFor.startsWith('slotSelected:');

/** True when nothing the child does can move the step on: the match is playing to its end. Not a "stuck" step. */
export const isWatching = (step: TutorialStep): boolean => step.waitFor === 'matchFinished';
