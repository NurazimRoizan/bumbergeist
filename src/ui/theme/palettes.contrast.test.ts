import { describe, expect, it } from 'vitest';
import { AA_LARGE_TEXT_AND_UI, AA_TEXT, contrastRatio } from './contrast';
import type { PaletteKey } from './palettes';
import { THEME_IDS, THEMES } from './themes';
import type { ThemeId } from './themes';

/**
 * Every foreground/background pair the UI is allowed to use, with the minimum contrast it must
 * meet (WCAG 2.2 AA: 4.5 for normal text, 3 for large text and UI components). The hex values in
 * palettes.ts are proposals; these tests are the gate (theme-foundation requirement 7).
 */
interface Pair {
  readonly fg: PaletteKey;
  readonly bg: PaletteKey;
  readonly min: number;
  readonly use: string;
}

const text = (fg: PaletteKey, bg: PaletteKey, use: string): Pair => ({ fg, bg, min: AA_TEXT, use });
const ui = (fg: PaletteKey, bg: PaletteKey, use: string): Pair => ({ fg, bg, min: AA_LARGE_TEXT_AND_UI, use });

/** Pairs that must hold in both themes. */
const SHARED: readonly Pair[] = [
  text('ink', 'canvas', 'body text on the page'),
  text('ink', 'surface', 'text on panels and cards'),
  text('ink', 'surface2', 'text on secondary panels'),
  text('ink', 'surface3', 'text on tertiary panels'),
  text('inkSoft', 'canvas', 'secondary text on the page'),
  text('inkSoft', 'surface', 'secondary text on panels'),
  text('inkSoft', 'surface2', 'secondary text on secondary panels'),
  ui('border', 'canvas', 'control borders on the page'),
  ui('border', 'surface', 'control borders on panels'),
  ui('border', 'surface2', 'control borders on secondary panels'),
  ui('focus', 'canvas', 'focus ring on the page (requirement 7.4)'),
  ui('focus', 'surface', 'focus ring on panels (requirement 7.4)'),
  ui('focus', 'surface2', 'focus ring on secondary panels (requirement 7.4)'),
  ui('focus', 'surface3', 'focus ring on tertiary panels (requirement 7.4)'),
  ui('danger', 'surface', 'error icons and borders on panels'),
  ui('lock', 'surface', 'target-lock marker on panels'),
];

/** Pairs that differ because the two themes use their colors differently. */
const PER_THEME: Readonly<Record<ThemeId, readonly Pair[]>> = {
  'spooky-dark': [
    // Dark mode puts dark text on the bright accent fills.
    text('canvas', 'go', 'label on the Play button'),
    text('canvas', 'peek', 'label on the Peek-miss pill'),
    // Sticker family colors are accent strokes/plates on dark panels, not text backgrounds.
    ui('catSee', 'surface', 'sticker family accent: see'),
    ui('catHit', 'surface', 'sticker family accent: hit'),
    ui('catMove', 'surface', 'sticker family accent: move'),
    ui('catMake', 'surface', 'sticker family accent: make'),
    ui('catProtect', 'surface', 'sticker family accent: protect'),
  ],
  'bath-light': [
    text('ink', 'go', 'label on the Play button'),
    text('ink', 'peek', 'label on the Peek-miss pill'),
    // Light mode uses the pastel family colors as card faces with dark text.
    text('ink', 'catSee', 'text on a see-family card'),
    text('ink', 'catHit', 'text on a hit-family card'),
    text('ink', 'catMove', 'text on a move-family card'),
    text('ink', 'catMake', 'text on a make-family card'),
    text('ink', 'catProtect', 'text on a protect-family card'),
  ],
};

describe.each(THEME_IDS)('palette contrast: %s', (id) => {
  const palette = THEMES[id].palette;
  const pairs = [...SHARED, ...PER_THEME[id]];

  it.each(pairs.map((p) => [`${p.fg} on ${p.bg} (${p.use}) >= ${p.min}`, p] as const))('%s', (_name, pair) => {
    const ratio = contrastRatio(palette[pair.fg], palette[pair.bg]);
    expect(ratio, `${palette[pair.fg]} on ${palette[pair.bg]} = ${ratio.toFixed(2)}`).toBeGreaterThanOrEqual(pair.min);
  });
});

describe.each(THEME_IDS)('board readability: %s', (id) => {
  const { tile, tileAlt, grout } = THEMES[id].palette;

  // themed-scene-fx requirement 3.1: the 8x8 checker must stay clearly visible.
  it('alternating tiles differ by at least 1.15:1', () => {
    expect(contrastRatio(tile, tileAlt)).toBeGreaterThanOrEqual(1.15);
  });

  it('tiles are at least 1.3:1 from the grout', () => {
    expect(contrastRatio(tile, grout)).toBeGreaterThanOrEqual(1.3);
    expect(contrastRatio(tileAlt, grout)).toBeGreaterThanOrEqual(1.3);
  });
});

describe.each(THEME_IDS)('creatures stay visible on the board: %s', (id) => {
  const p = THEMES[id].palette;
  const tiles = [p.tile, p.tileAlt];

  // Decision D18: the light board is deep pool blue because yellow and coral on pale tiles
  // measured only 1.1-1.3:1 (duck) and 2.2-2.6:1 (crab).
  it('heads reach 3:1 against both tile colors', () => {
    for (const head of [p.player, p.enemy]) {
      for (const tile of tiles) expect(contrastRatio(head, tile), `${head} on ${tile}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('body segments reach 2:1 against both tile colors', () => {
    for (const body of [p.playerBody, p.enemyBody]) {
      for (const tile of tiles) expect(contrastRatio(body, tile), `${body} on ${tile}`).toBeGreaterThanOrEqual(2);
    }
  });

  it('sandbox reach tints are distinguishable from the tiles', () => {
    for (const tint of [p.reachPlayer, p.reachEnemy]) {
      expect(contrastRatio(tint, p.tile), `${tint} on tile`).toBeGreaterThanOrEqual(1.5);
      expect(contrastRatio(tint, p.tileAlt), `${tint} on tileAlt`).toBeGreaterThanOrEqual(1.25);
    }
  });

  it('heads stay visible on the reach tints', () => {
    for (const head of [p.player, p.enemy]) {
      for (const tint of [p.reachPlayer, p.reachEnemy]) {
        expect(contrastRatio(head, tint), `${head} on ${tint}`).toBeGreaterThanOrEqual(1.6);
      }
    }
  });
});
