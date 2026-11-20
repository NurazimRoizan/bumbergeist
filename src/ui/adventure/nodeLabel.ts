import type { Stars } from '../../campaign/stars';

export type NodeState = 'locked' | 'open' | 'current';

/** The words a screen reader hears for a node (campaign requirement 9.2): never stars alone. */
export function nodeLabel(number: number, state: NodeState, stars: Stars): string {
  if (state === 'locked') return `Level ${number}, locked`;
  const starText = stars === 0 ? 'no stars yet' : `${stars} ${stars === 1 ? 'star' : 'stars'}`;
  return `Level ${number}, ${state === 'current' ? 'next up' : 'open'}, ${starText}`;
}

/** The map's scroll position, kept across trips to a level and back (requirement 6.6). Null until the map first opens. */
let savedScrollTop: number | null = null;

export const mapScroll = {
  get: (): number | null => savedScrollTop,
  set: (top: number): void => {
    savedScrollTop = top;
  },
  /** Forgets it (Reset saved data, tests). */
  forget: (): void => {
    savedScrollTop = null;
  },
};
