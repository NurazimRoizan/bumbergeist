import type { SafeStorage } from '../../store/keyValueStorage';
import { isThemeId } from './themes';
import type { ThemeId } from './themes';

export const THEME_STORAGE_KEY = 'bumbergeist.theme';

/** The saved theme, or null when nothing valid is saved (missing, corrupt or unreadable). */
export const loadTheme = (storage: SafeStorage): ThemeId | null => {
  const raw = storage.get(THEME_STORAGE_KEY);
  return isThemeId(raw) ? raw : null;
};

/** Saves the theme. Returns false (never throws) when the browser refuses the write. */
export const saveTheme = (storage: SafeStorage, id: ThemeId): boolean => storage.set(THEME_STORAGE_KEY, id);
