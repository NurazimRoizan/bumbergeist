import type { Speed } from '../store/useGameStore';
import { speedLockText } from './campaign/resultCopy';

export interface SpeedButtonView {
  /** True when the button shows a padlock and the level to win instead of the speed. */
  locked: boolean;
  label: string;
  ariaLabel: string;
}

/**
 * What the speed button shows. Only 1x is open until C1-6 is won, then 2x until C2-6 is won. The padlock text shows
 * only while no faster speed is open at all, naming the level that opens 2x.
 */
export function speedButtonView(speed: Speed, maxSpeed: Speed): SpeedButtonView {
  if (maxSpeed === 1) {
    const lock = speedLockText(2);
    return { locked: true, label: lock.label, ariaLabel: lock.ariaLabel };
  }
  if (maxSpeed === 2) {
    // The speed stays visible; the way to 4x is told to screen readers (the padlock text would hide the current speed).
    const lock = speedLockText(4);
    return { locked: false, label: `${speed}\u00d7`, ariaLabel: `Change speed, currently ${speed} times. ${lock.ariaLabel}` };
  }
  return { locked: false, label: `${speed}×`, ariaLabel: `Change speed, currently ${speed} times` };
}
