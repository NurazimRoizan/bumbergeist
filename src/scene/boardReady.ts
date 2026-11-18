/**
 * How the 3D scene tells the shell that the board is on screen (home-and-settings requirement 8.4). The scene
 * layer does not import the UI: the shell registers two plain callbacks here and the canvas calls them.
 * Nothing is set from `useFrame`; the first frame is found by looking at the renderer's counter in a plain
 * `requestAnimationFrame` loop.
 */
export interface BoardReadyHandlers {
  /** The first frame of the board has been drawn. */
  ready(): void;
  /** The scene cannot run (the WebGL context was lost). */
  lost(): void;
}

let handlers: BoardReadyHandlers | null = null;

/** The shell registers its callbacks, and passes null to remove them. */
export const setBoardReadyHandlers = (next: BoardReadyHandlers | null): void => {
  handlers = next;
};

export const notifyBoardReady = (): void => handlers?.ready();
export const notifyBoardLost = (): void => handlers?.lost();

/** What `watchFirstFrame` needs of the renderer. */
export interface FrameCounter {
  readonly info: { readonly render: { readonly frame: number } };
}

export interface FrameScheduler {
  request(callback: () => void): number;
  cancel(id: number): void;
}

/**
 * Waits until the renderer has drawn at least one frame, then one more animation frame (so the browser has had a
 * chance to present it), and calls `onReady` once. Returns a function that stops the watching.
 */
export function watchFirstFrame(gl: FrameCounter, onReady: () => void, scheduler: FrameScheduler): () => void {
  let id = 0;
  let stopped = false;
  const check = (): void => {
    if (stopped) return;
    if (gl.info.render.frame >= 1) {
      id = scheduler.request(() => {
        if (!stopped) onReady();
      });
    } else {
      id = scheduler.request(check);
    }
  };
  id = scheduler.request(check);
  return () => {
    stopped = true;
    scheduler.cancel(id);
  };
}
