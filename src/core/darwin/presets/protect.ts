/** The `.protect` line for the first `wanted` cells, cut down to the game's limit (a comment when it is 0). */
export const protectLine = (wanted: number, protectedLimit: number): string => {
  const count = Math.max(0, Math.min(wanted, protectedLimit));
  return count === 0 ? '; no protected cells: the limit is 0' : `.protect 0-${count - 1}`;
};
