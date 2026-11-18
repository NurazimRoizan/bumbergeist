import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CREDITS, NOT_CREDITED } from './credits';

interface PackageJson {
  readonly dependencies: Readonly<Record<string, string>>;
}

const pkg = JSON.parse(readFileSync(new URL('../../../package.json', import.meta.url), 'utf8')) as PackageJson;
const runtime = Object.keys(pkg.dependencies);
const creditedPackages = CREDITS.flatMap((credit) => credit.packages);
const notCredited = NOT_CREDITED.map((entry) => entry.name);

describe('credits', () => {
  it('has runtime dependencies to check', () => {
    expect(runtime.length).toBeGreaterThan(0);
  });

  it('every runtime dependency is credited or explicitly not credited', () => {
    const missing = runtime.filter((name) => !creditedPackages.includes(name) && !notCredited.includes(name));
    expect(missing, `add these to CREDITS (or NOT_CREDITED with a reason): ${missing.join(', ')}`).toEqual([]);
  });

  it('names no package that is not a runtime dependency (the list does not go stale)', () => {
    const stale = [...creditedPackages, ...notCredited].filter((name) => !runtime.includes(name));
    expect(stale, `remove these from the credits: ${stale.join(', ')}`).toEqual([]);
  });

  it('lists no package twice, or both credited and not credited', () => {
    const all = [...creditedPackages, ...notCredited];
    expect(new Set(all).size).toBe(all.length);
  });

  it('every credit has a name, a role and a licence, and the names are unique', () => {
    for (const credit of CREDITS) {
      expect(credit.name.trim()).not.toBe('');
      expect(credit.role.trim()).not.toBe('');
      expect(credit.licence.trim()).not.toBe('');
      expect(credit.packages.length).toBeGreaterThan(0);
    }
    const names = CREDITS.map((credit) => credit.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('every excluded package has a reason', () => {
    for (const entry of NOT_CREDITED) expect(entry.reason.trim()).not.toBe('');
  });

  it('the bundled font and the icon library are credited (requirement 4.1)', () => {
    expect(creditedPackages).toContain('@fontsource-variable/fredoka');
    expect(creditedPackages).toContain('@phosphor-icons/react');
  });

  it('the licences match the installed packages', () => {
    for (const credit of CREDITS) {
      for (const name of credit.packages) {
        const installed = JSON.parse(
          readFileSync(new URL(`../../../node_modules/${name}/package.json`, import.meta.url), 'utf8'),
        ) as { license?: string };
        expect(installed.license, name).toBe(credit.licence);
      }
    }
  });
});
