import type { GameEvent } from '../core/darwin';
import type { CueName } from './catalog';

/**
 * Sounds for Darwin 1961 (darwin-1961 requirement 11.5, task 8.2), reusing the game's cues: a kill is the bonk, a
 * claim is the clone sound, a removal for a broken rule is the missed bonk, and the end is the win sting when
 * species 1 wins and the lose sting otherwise. A fast game makes thousands of events, so at most `maxPerSecond`
 * cues play in any second; the end always plays. The sound menu (mute, volume) applies in the engine as usual.
 */

export const DARWIN_CUE_LIMIT = 4;

/** The cue for an event, or null for events that stay quiet (probes, changes of control, a draw). */
export const cueForEvent = (event: GameEvent): CueName | null => {
  switch (event.kind) {
    case 'kill':
      return 'bonkHit';
    case 'claim':
      return 'clone';
    case 'exterminated':
      return 'bonkMiss';
    case 'end':
      return event.result.winner === 'draw' ? 'pause' : event.result.winner === 1 ? 'win' : 'lose';
    case 'probe':
    case 'control':
      return null;
  }
};

export interface DarwinCueOptions {
  readonly play: (cue: CueName) => void;
  /** Milliseconds; `performance.now` in the browser. */
  readonly now: () => number;
  readonly maxPerSecond?: number;
}

/** Returns the event handler: plays the cue of each event, keeping within the rate limit. */
export const createDarwinCues = ({ play, now, maxPerSecond = DARWIN_CUE_LIMIT }: DarwinCueOptions): ((event: GameEvent) => void) => {
  const recent: number[] = [];
  return (event) => {
    const cue = cueForEvent(event);
    if (cue === null) return;
    const time = now();
    while (recent.length > 0 && time - recent[0] >= 1000) recent.shift();
    if (event.kind !== 'end' && recent.length >= maxPerSecond) return;
    recent.push(time);
    play(cue);
  };
};
