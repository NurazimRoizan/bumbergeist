import { animate } from 'animejs';
import type { JSAnimation } from 'animejs';
import { MoonStars, Sun } from '@phosphor-icons/react';
import { useEffect, useRef } from 'react';
import { useThemeStore } from '../../store/themeStore';

const SPIN_MS = 350;

const prefersReducedMotion = (): boolean =>
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Night/day switch. Dark mode shows a Sun (tap = go to light); light mode shows a Moon (tap = go to
 * dark). The glyph swaps at once through normal React rendering; the turn-and-pulse is anime.js on
 * the wrapping span only, so React never owns the animated transform.
 */
export function ThemeToggle() {
  const isDark = useThemeStore((s) => s.themeId === 'spooky-dark');
  const toggleTheme = useThemeStore((s) => s.toggleTheme);
  const iconRef = useRef<HTMLSpanElement>(null);
  const spin = useRef<JSAnimation | null>(null);

  useEffect(() => () => void spin.current?.cancel(), []);

  const onClick = (): void => {
    toggleTheme();
    const icon = iconRef.current;
    if (!icon || prefersReducedMotion()) return;
    spin.current?.cancel(); // a repeat tap replaces the running turn
    spin.current = animate(icon, { rotate: [0, 360], scale: [1, 0.6, 1], duration: SPIN_MS, ease: 'outBack' });
  };

  return (
    <button type="button" role="switch" aria-checked={isDark} aria-label="Dark mode" className="nb-button theme-toggle" onClick={onClick}>
      <span ref={iconRef} className="theme-toggle__icon">
        {isDark ? <Sun size={28} weight="bold" aria-hidden="true" /> : <MoonStars size={28} weight="bold" aria-hidden="true" />}
      </span>
    </button>
  );
}