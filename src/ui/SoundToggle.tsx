import { animate } from 'animejs';
import type { JSAnimation } from 'animejs';
import { SpeakerHigh, SpeakerSlash } from '@phosphor-icons/react';
import { useEffect, useRef } from 'react';
import { useSoundStore } from '../audio/soundStore';
import { SoundSettingsPanel } from './SoundSettingsPanel';
import { useHeaderPopover } from './useHeaderPopover';

const PULSE_MS = 300;

const prefersReducedMotion = (): boolean =>
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * The sound button in the header (themed-audio requirement 4, decision D31). Its icon shows whether sound is on;
 * a plain tap or click opens a small menu with the Sound switch, volume and Music. No long-press.
 * When sound is switched on or off the icon pulses (anime.js on the icon's own span, so React never owns the
 * animated transform). It only reads and writes the sound store; it never touches the game state.
 */
export function SoundToggle() {
  const muted = useSoundStore((s) => s.muted);
  const iconRef = useRef<HTMLSpanElement>(null);
  const pulse = useRef<JSAnimation | null>(null);
  const firstMuted = useRef(muted);
  const { open, toggle, anchorRef, popoverRef, firstRef, style, className } = useHeaderPopover();

  // Pulse on every change of the mute state (not on mount).
  useEffect(() => {
    if (muted === firstMuted.current) return;
    firstMuted.current = muted;
    const icon = iconRef.current;
    if (!icon || prefersReducedMotion()) return;
    pulse.current?.cancel();
    pulse.current = animate(icon, { scale: [1, 1.3, 1], duration: PULSE_MS, ease: 'outBack' });
  }, [muted]);
  useEffect(() => () => void pulse.current?.cancel(), []);

  return (
    <div className="sound-toggle">
      <button
        ref={anchorRef}
        type="button"
        aria-label="Sound"
        aria-haspopup="dialog"
        aria-expanded={open}
        className="nb-button sound-toggle__main"
        onClick={toggle}
      >
        <span ref={iconRef} className="sound-toggle__icon">
          {muted ? <SpeakerSlash size={28} weight="bold" aria-hidden="true" /> : <SpeakerHigh size={28} weight="bold" aria-hidden="true" />}
        </span>
      </button>
      {open && (
        <div ref={popoverRef} role="dialog" aria-label="Sound" className={className('sound-popover')} style={style}>
          <SoundSettingsPanel firstRef={firstRef} />
        </div>
      )}
    </div>
  );
}
