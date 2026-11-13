import { create } from 'zustand';
import type { StickerCategory } from '../stickerStyle';
import type { DragSource, DropResult, Rect } from './dragModel';

/** What the floating ghost looks like. */
export interface GhostInfo {
  emoji: string;
  category: StickerCategory;
  width: number;
  height: number;
}

/**
 * UI-only state of a drag in progress. It changes when a drag starts or ends and when the hovered
 * slot changes, never per pointer move (the ghost is moved through a ref by the controller).
 */
export interface DragState {
  active: DragSource | null;
  ghost: GhostInfo | null;
  /** What a drop right now would do. The belt previews it. */
  result: DropResult;
  /** Where the six slots sit (measured when the drag starts), and how many are filled. */
  slotRects: readonly Rect[];
  filled: number;
  /** Where the trash zone is drawn (over the message area), or null when there is none. */
  trashRect: Rect | null;
  canRemove: boolean;

  begin(info: {
    active: DragSource;
    ghost: GhostInfo;
    trashRect: Rect | null;
    canRemove: boolean;
    slotRects: readonly Rect[];
    filled: number;
  }): void;
  setResult(result: DropResult): void;
  end(): void;
}

const NO_DROP: DropResult = { kind: 'NONE' };

const sameResult = (a: DropResult, b: DropResult): boolean => JSON.stringify(a) === JSON.stringify(b);

const IDLE = {
  active: null,
  ghost: null,
  result: NO_DROP,
  slotRects: [] as readonly Rect[],
  filled: 0,
  trashRect: null,
  canRemove: true,
} as const;

export const createDragStore = () =>
  create<DragState>()((set, get) => ({
    ...IDLE,
    begin: (info) => set({ ...IDLE, ...info }),
    setResult: (result) => {
      if (!sameResult(get().result, result)) set({ result });
    },
    end: () => set({ ...IDLE }),
  }));

export const useDragStore = createDragStore();

