import { useThemeStore } from '../../store/themeStore';
import { FigureSolo } from '../banner/WinnerArt';

export type LoadingMessage = 'app' | 'board';

const MESSAGE: Readonly<Record<LoadingMessage, string>> = {
  app: 'Getting ready...',
  board: 'Getting the board ready...',
};

interface LoadingScreenProps {
  /** Which words go under the dots: the app start or the first board. */
  message: LoadingMessage;
  /** The friendly "toys got stuck" message with Try again (requirement 8.6) instead of the dots. */
  failed?: boolean;
  /** Fades the screen out (the caller unmounts it afterwards); the fade is CSS and does not run under reduced motion. */
  leaving?: boolean;
  /** What Try again does; the default reloads the page. */
  onRetry?: () => void;
}

/**
 * The loading screen (home-and-settings requirement 8): the same picture as the splash in `index.html` (the
 * player's mother, the name, three dots and a few words), drawn with the palette variables. It is announced once
 * to screen readers, does not trap focus, and only Try again can be pressed. No percentage, no progress bar: the
 * real time is not known. The technical reason for a failure goes to `console.error` by the caller, never here.
 */
export function LoadingScreen({ message, failed = false, leaving = false, onRetry }: LoadingScreenProps) {
  const themeId = useThemeStore((s) => s.themeId);

  return (
    <div className={`loading${leaving ? ' loading--leaving' : ''}${failed ? ' loading--failed' : ''}`}>
      <span className="loading__sr" role="status">
        {failed ? 'The game could not start' : 'Loading the game'}
      </span>
      <div className="loading__mascot" aria-hidden="true">
        <FigureSolo themeId={themeId} species="PLAYER" />
      </div>
      <p className="loading__name" aria-hidden="true">
        Bumbergeist
      </p>
      {failed ? (
        <div className="loading__group">
          <p className="loading__text">Oops, the toys got stuck!</p>
          <button type="button" className="nb-button loading__again" onClick={onRetry ?? (() => window.location.reload())}>
            Try again
          </button>
        </div>
      ) : (
        <div className="loading__group" aria-hidden="true">
          <div className="loading__dots">
            <span />
            <span />
            <span />
          </div>
          <p className="loading__text">{MESSAGE[message]}</p>
        </div>
      )}
    </div>
  );
}
