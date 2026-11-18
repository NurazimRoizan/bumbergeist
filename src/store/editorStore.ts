import { create } from 'zustand';
import type { SpeciesId, StickerType } from '../core';
import { coalesce, isExpired } from './undoModel';
import type { UndoEntry } from './undoModel';

/** UI-only state of the belt editor. Game truth stays in `useGameStore`. */

export interface Selection {
  index: number;
  /** The match the selection was made in; a new match drops it unless the editor re-selects. */
  matchId: number;
  species: SpeciesId;
}

export interface EditorState {
  selection: Selection | null;
  /** Bumped on every tap-select so the wobble animation restarts. */
  wobbleToken: number;
  /** The slot that is wobbling right now, or null. Only tap-select and add start a wobble; edits of the selected slot do not. */
  wobbleSlot: number | null;
  /** The sticker whose description is shown. */
  captionType: StickerType | null;
  /** A short "why not" message, or null. */
  notice: string | null;
  /** The Undo toast, or null. */
  undo: UndoEntry | null;
  /** Phone layout: the sticker picker panel is open over the arena (decision D41). */
  pickerOpen: boolean;
  /** The picker has been opened at least once this session; until then the first empty slot pulses. */
  pickerSeen: boolean;
  /** Phone layout: the selected slot's direction cross is showing in the panel (set by tapping a slot, never by adding). */
  directionOpen: boolean;

  /** Selects a slot. `wobble` restarts the wobble animation (tap or add; not for edits of the selected slot). */
  select(selection: Selection, options?: { wobble?: boolean; direction?: boolean }): void;
  /** Clears the selection and closes the direction cross (the picker stays as it is). */
  clearSelection(): void;
  openPicker(): void;
  closePicker(): void;
  setCaption(type: StickerType | null): void;
  showNotice(text: string): void;
  clearNotice(): void;
  /** Records an edit for Undo, merging it into the toast that is still showing. */
  pushUndo(entry: UndoEntry, now: number): void;
  clearUndo(): void;
}

export const createEditorStore = () =>
  create<EditorState>()((set) => ({
    selection: null,
    wobbleToken: 0,
    wobbleSlot: null,
    captionType: null,
    notice: null,
    undo: null,
    pickerOpen: false,
    pickerSeen: false,
    directionOpen: false,

    select(selection, options) {
      const wobble = options?.wobble === true;
      set((s) => ({
        selection,
        wobbleToken: wobble ? s.wobbleToken + 1 : s.wobbleToken,
        wobbleSlot: wobble ? selection.index : null,
        directionOpen: options?.direction === true,
      }));
    },
    openPicker() {
      set({ pickerOpen: true, pickerSeen: true, selection: null, wobbleSlot: null, directionOpen: false });
    },
    closePicker() {
      set({ pickerOpen: false });
    },
    clearSelection() {
      set({ selection: null, wobbleSlot: null, directionOpen: false });
    },
    setCaption(type) {
      set({ captionType: type });
    },
    showNotice(text) {
      set({ notice: text });
    },
    clearNotice() {
      set({ notice: null });
    },
    pushUndo(entry, now) {
      set((s) => ({ undo: coalesce(s.undo, entry, now) }));
    },
    clearUndo() {
      set({ undo: null });
    },
  }));

export const useEditorStore = createEditorStore();

/** The selected slot index if the selection belongs to this match, species and a valid slot; else null. */
export const validSelectionIndex = (
  selection: Selection | null,
  matchId: number,
  species: SpeciesId,
  beltLength: number,
): number | null =>
  selection !== null &&
  selection.matchId === matchId &&
  selection.species === species &&
  selection.index >= 0 &&
  selection.index < beltLength
    ? selection.index
    : null;

/** True when the toast should still be shown at `now`. */
export const undoActive = (undo: UndoEntry | null, now: number): boolean => undo !== null && !isExpired(undo, now);

