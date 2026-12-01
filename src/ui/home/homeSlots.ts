import { useScreenStore } from '../../store/screenStore';
import { howToPlay } from '../../tutorial/entry';

/**
 * The buttons of the next specs (home-and-settings requirement 2.8, decision D52): How to play (tutorial) and Today's
 * puzzle (daily puzzle, a real button since task 5.1). The campaign's button moved up next to Sandbox, where Levels was (D96). They are visible from the start so they are not
 * forgotten, and while `ready` is false a tap only pops out a "not ready yet" message. A later spec sets
 * `ready: true` and gives its slot a real `onSelect`. The row wraps, so adding one needs no layout change.
 */
export interface HomeSlot {
  readonly id: 'tutorial' | 'daily';
  readonly label: string;
  /** False until the spec that owns this button has landed. */
  readonly ready: boolean;
  /** Drawn or not; kept so a slot can still be hidden if the owner asks. */
  readonly visible: boolean;
  onSelect(): void;
}

const openDaily = (): void => useScreenStore.getState().goDaily();

export const HOME_SLOTS: readonly HomeSlot[] = [
  // The tutorial spec made this one real: it starts lesson 1 at any time (requirement 1.2).
  { id: 'tutorial', label: 'How to play', ready: true, visible: true, onSelect: howToPlay },
  // The daily puzzle spec made this one real (task 5.1): it opens the Daily screen.
  { id: 'daily', label: "Today's puzzle", ready: true, visible: true, onSelect: openDaily },
];

/**
 * The Darwin 1961 button under Today's puzzle (darwin-1961 requirement 1.1, D117): the owner's tagline "Darwin 1961 -
 * the original rules, nearly as the Bell Labs engineers played it", with the name as the title and the rest below it.
 */
export const DARWIN_TITLE = 'Darwin 1961';
export const DARWIN_SUBTITLE = 'The original rules, nearly as the Bell Labs engineers played it';

/** The heads-up sheet shown before Darwin 1961 opens. */
export const DARWIN_WARNING_LEAD = 'Not for the faint of heart.';
export const DARWIN_WARNING_BODY =
  'This is a real programming game, made for developers who love a hard puzzle, like the Bell Labs engineers who invented it in 1961. It is much harder than the rest of bumbergeist. Ready to take it on?';
export const DARWIN_WARNING_DECLINE = 'Not now';
export const DARWIN_WARNING_CONFIRM = "I'm ready";

/** The slots to draw. */
export const visibleHomeSlots = (slots: readonly HomeSlot[] = HOME_SLOTS): readonly HomeSlot[] =>
  slots.filter((slot) => slot.visible);

/** The message a tap on a slot that is not ready pops out. */
export const notReadyMessage = (slot: Pick<HomeSlot, 'label'>): string => `${slot.label} is not ready yet. Coming soon!`;
