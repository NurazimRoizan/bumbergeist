import { useThemeStore } from '../../store/themeStore';
import { FigureSolo } from '../banner/WinnerArt';

/**
 * The home screen's mascot: one cheering critter of the player's species (the ghost in the
 * dark theme, the duck in the light one), drawn by the same code as the winner banner. Decoration only.
 * The calm entrance (task 3.3) is anime.js on this element's ref, never React props.
 */
export const Mascot = ({ rootRef }: { rootRef?: React.Ref<HTMLDivElement> }) => {
  const themeId = useThemeStore((s) => s.themeId);
  return (
    <div ref={rootRef} className="home__mascot" aria-hidden="true">
      <FigureSolo themeId={themeId} species="PLAYER" />
    </div>
  );
};
