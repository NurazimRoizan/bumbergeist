import { useThemeStore } from '../store/themeStore';
import { FigureSolo } from '../ui/banner/WinnerArt';

/**
 * The guide who "speaks" the bubbles: the player's mother, a ghost in Spooky Toybox and a duck in Bath Time
 * (the winner figures, reused; tutorial requirement 6.4). Decorative: the words are in the bubble.
 */
export function Guide() {
  const themeId = useThemeStore((s) => s.themeId);
  return (
    <span className="coach__guide" aria-hidden="true">
      <FigureSolo themeId={themeId} species="PLAYER" />
    </span>
  );
}
