import type { BeltEntry, SpeciesId, StartFacing } from '../core';

/** How long the Undo toast stays available. */
export const UNDO_WINDOW_MS = 5000;

/** What to put back, with the value as it was before the edit. Pure data, no store access. */
export type UndoEntry =
  | { kind: 'BELT'; species: SpeciesId; previous: readonly BeltEntry[]; expiresAt: number }
  | { kind: 'FACING'; species: SpeciesId; previous: StartFacing; expiresAt: number }
  | { kind: 'PATIENCE'; species: SpeciesId; previous: number; expiresAt: number };

export const captureBelt = (species: SpeciesId, previous: readonly BeltEntry[], now: number): UndoEntry => ({
  kind: 'BELT',
  species,
  previous: [...previous],
  expiresAt: now + UNDO_WINDOW_MS,
});

export const captureFacing = (species: SpeciesId, previous: StartFacing, now: number): UndoEntry => ({
  kind: 'FACING',
  species,
  previous,
  expiresAt: now + UNDO_WINDOW_MS,
});

export const capturePatience = (species: SpeciesId, previous: number, now: number): UndoEntry => ({
  kind: 'PATIENCE',
  species,
  previous,
  expiresAt: now + UNDO_WINDOW_MS,
});

export const isExpired = (entry: UndoEntry, now: number): boolean => now >= entry.expiresAt;

/**
 * Merges a new edit into the toast that is still showing. Edits of the same kind on the same
 * species keep the ORIGINAL previous value and take the new expiry, so one Undo after several
 * quick taps goes back to before the first tap. Anything else replaces the old entry.
 */
export const coalesce = (existing: UndoEntry | null, next: UndoEntry, now: number): UndoEntry => {
  if (existing === null || isExpired(existing, now)) return next;
  if (existing.kind !== next.kind || existing.species !== next.species) return next;
  return { ...existing, expiresAt: next.expiresAt } as UndoEntry;
};
