/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Theme-foundation requirement 6.4: the old species names ("Blue Blobs", "Orange Spikes") and the
 * `SPECIES_NAMES` constant are gone. Player-facing names come from the active theme
 * (`speciesName` / `useSpeciesName`). Reads sources as text; tests are skipped so they may mention the old names.
 */
const roots = [new URL('../ui', import.meta.url), new URL('../store', import.meta.url)];

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });

describe('retired species names', () => {
  const files = roots.flatMap((root) => sourceFiles(root.pathname.replace(/^\/([A-Za-z]:)/, '$1')));

  it('scans a real set of files', () => {
    expect(files.length).toBeGreaterThan(20);
  });

  it('no source in src/ui or src/store uses the old names', () => {
    // levelCopy.ts is keyed by the core preset ids (SLEEPY_BLOB ...), which it must spell out.
    const offenders = files
      .filter((file) => !file.endsWith('levelCopy.ts'))
      .filter((file) => /blob|spike|SPECIES_NAMES/i.test(readFileSync(file, 'utf8')));
    expect(offenders).toEqual([]);
  });
});