import { create } from 'zustand';

/**
 * Whether the settings sheet is open. UI-only, so the home screen's gear and the game header's gear (and the
 * shell, which pauses a running match while it is open) share one sheet without passing props around.
 */
export interface SettingsSheetState {
  open: boolean;
  openSheet(): void;
  closeSheet(): void;
}

export const createSettingsSheetStore = () =>
  create<SettingsSheetState>()((set, get) => ({
    open: false,
    openSheet() {
      if (!get().open) set({ open: true });
    },
    closeSheet() {
      if (get().open) set({ open: false });
    },
  }));

export const useSettingsSheetStore = createSettingsSheetStore();
