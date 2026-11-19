import { create } from 'zustand';

/** Whether the How to play lesson list is open (UI-only; opened by the home screen's How to play button). */
export const useLessonsSheetStore = create<{ open: boolean; openSheet(): void; closeSheet(): void }>()((set) => ({
  open: false,
  openSheet: () => set({ open: true }),
  closeSheet: () => set({ open: false }),
}));
