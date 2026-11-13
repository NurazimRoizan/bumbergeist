import { DEFAULT_THEME_ID, isThemeId } from './themes';
import type { ThemeId } from './themes';

/**
 * Which theme the game starts in: the player's saved choice when it is a valid theme id,
 * otherwise dark (decision D11). The system color scheme is deliberately not an input.
 */
export const resolveInitialTheme = ({ saved }: { saved: string | null | undefined }): ThemeId =>
  isThemeId(saved) ? saved : DEFAULT_THEME_ID;
