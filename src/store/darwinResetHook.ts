/**
 * Lets the shell and "Reset saved data" talk to Darwin 1961 without loading its code. The Darwin runtime registers
 * these when its chunk loads; until then there is no game, nothing in memory, and nothing to pause. The saved keys
 * are cleared by `resetSavedData` like every other `bumbergeist.` key.
 */
export interface DarwinShellHooks {
  /** Drops the game and puts the store back to first launch. */
  reset(): void;
  /** True while a game is loaded and not finished: Back then asks first (D130). */
  inProgress(): boolean;
  /** Pauses a running game; returns true if it was running. */
  pause(): boolean;
  resume(): void;
}

let hooks: DarwinShellHooks | null = null;

export const registerDarwinHooks = (next: DarwinShellHooks): void => {
  hooks = next;
};

export const resetDarwinInMemory = (): void => hooks?.reset();
export const darwinGameInProgress = (): boolean => hooks?.inProgress() ?? false;
export const pauseDarwin = (): boolean => hooks?.pause() ?? false;
export const resumeDarwin = (): void => hooks?.resume();
