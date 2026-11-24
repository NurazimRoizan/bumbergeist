/**
 * Lets "Reset saved data" reset Darwin 1961 without loading its code. The Darwin runtime registers its reset when
 * its chunk loads; if the player never opened the mode there is nothing in memory, and the saved keys are cleared
 * by `resetSavedData` like every other `chompchomp.` key.
 */
let reset: (() => void) | null = null;

export const registerDarwinReset = (fn: () => void): void => {
  reset = fn;
};

export const resetDarwinInMemory = (): void => {
  reset?.();
};
