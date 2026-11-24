/**
 * Component-level foreground/background pairs the stylesheet actually uses, derived from a palette.
 * Pure: no DOM. `uiContrast.test.ts` asserts every pair in both themes (themed-ui-restyle requirement 6.1).
 * When a rule in `src/index.css` puts text on a new kind of fill, add its pair here.
 */
import { AA_LARGE_TEXT_AND_UI, AA_TEXT, parseHex } from './contrast';
import type { Palette } from './palettes';
import type { ThemeMode } from './themes';

export interface UiPair {
  readonly name: string;
  readonly fg: string;
  readonly bg: string;
  /** Minimum contrast ratio: 4.5 for text, 3 for large text, icons and borders. */
  readonly min: number;
}

/** `top` drawn over `bottom` at `alpha` (0..1), like CSS opacity or `color-mix(..., transparent)`. */
export const blend = (top: string, bottom: string, alpha: number): string => {
  const a = parseHex(top);
  const b = parseHex(bottom);
  const channel = (i: 0 | 1 | 2): string =>
    Math.round(a[i] * alpha + b[i] * (1 - alpha))
      .toString(16)
      .padStart(2, '0');
  return `#${channel(0)}${channel(1)}${channel(2)}`;
};

/** The text color used on bright fills (`--on-bright` in index.css): canvas in dark, ink in light. */
export const onBright = (p: Palette, mode: ThemeMode): string => (mode === 'dark' ? p.canvas : p.ink);

/** Strength of the toy sheen highlight on slots and cards (`white 45%` in index.css). */
const SHEEN = 0.45;

/**
 * Light mode: dark text on the pastel family fills of slots and cards, including under the sheen.
 * Dark mode: those controls keep the normal surface fill and ink text (the family color is only the lip and glow),
 * which the surface pairs above already cover.
 */
const familyPairs = (p: Palette, mode: ThemeMode): UiPair[] => {
  if (mode === 'dark') return [];
  const families = { see: p.catSee, hit: p.catHit, move: p.catMove, make: p.catMake, protect: p.catProtect };
  const text = onBright(p, mode);
  return Object.entries(families).flatMap(([name, fill]): UiPair[] => [
    { name: `text on a ${name}-family fill`, fg: text, bg: fill, min: AA_TEXT },
    // The sheen lightens the top-left corner, where the slot number sits.
    { name: `text on a ${name}-family fill under the sheen`, fg: text, bg: blend('#ffffff', fill, SHEEN), min: AA_TEXT },
  ]);
};
/**
 * Error text on the Darwin screen: --color-danger is only 3.9:1 on white in Bath Time, so the stylesheet draws it as
 * color-mix(in srgb, var(--color-danger) 60%, var(--color-ink)). Keep the 0.6 equal to that percentage.
 */
export const DARWIN_ERROR_MIX = 0.6;
const darwinErrorText = (p: Palette): string => blend(p.danger, p.ink, DARWIN_ERROR_MIX);
/** Opacity values from `src/index.css` for disabled controls; keep equal to the stylesheet. */
export const DISABLED_OPACITY = { card: 0.55, iconButton: 0.55, button: 0.55 } as const;

/** A control drawn at `opacity` over the page: both its text and its fill fade toward `page`. */
const faded = (name: string, fg: string, bg: string, page: string, opacity: number): UiPair => ({
  name,
  fg: blend(fg, page, opacity),
  bg: blend(bg, page, opacity),
  min: AA_LARGE_TEXT_AND_UI,
});

export const uiContrastPairs = (p: Palette, mode: ThemeMode): readonly UiPair[] => {
  const dark = onBright(p, mode);
  const text = (name: string, fg: string, bg: string): UiPair => ({ name, fg, bg, min: AA_TEXT });
  const ui = (name: string, fg: string, bg: string): UiPair => ({ name, fg, bg, min: AA_LARGE_TEXT_AND_UI });

  return [
    // Text on the normal surfaces
    text('header and dock text on the page', p.ink, p.canvas),
    text('button, card and slot text on a surface', p.ink, p.surface),
    text('lock chip (idle) and secondary panels', p.ink, p.surface2),
    text('territory bar track and tertiary panels', p.ink, p.surface3),
    text('secondary text on a surface', p.inkSoft, p.surface),
    // Darwin 1961 screen (ui-polish-spacing 8.2): the tagline and hints, the editor gutter, and the error text.
    text('tagline and hints on the page', p.inkSoft, p.canvas),
    text('hints and editor line numbers on a secondary surface', p.inkSoft, p.surface2),
    text('error text on a surface', darwinErrorText(p), p.surface),
    text('error line number on the editor gutter', darwinErrorText(p), p.surface2),
    // Dark: a surface3 panel with ink text. Light: the inverted ink bar with canvas text.
    text('undo toast text', mode === 'dark' ? p.ink : p.canvas, mode === 'dark' ? p.surface3 : p.ink),
    text('current level card and picked species tab (dark mode)', p.ink, p.surface),
    text('lock hint text', blend(p.lock, p.ink, 0.75), p.canvas),
    text('winner banner and sandbox text on the page', p.ink, p.canvas),
    text('trash zone text', p.ink, blend(p.danger, p.surface, 0.18)),
    ...(mode === 'dark' ? [text('trash zone text while a sticker hovers', p.ink, blend(p.danger, p.surface, 0.35))] : []),

    // Dark text on bright fills (--on-bright)
    text('text on the Play button', dark, p.go),
    text('text on the peek pill and winner banner', dark, p.peek),
    text('text on the player species fill', dark, p.player),
    text('text on the enemy species fill', dark, p.enemy),
    ...familyPairs(p, mode),

    // Borders, focus and icons. The focus ring has a 2 px offset, so it sits against the page or panel
    // behind a control, never against the control's own fill.
    ui('control border on the page', p.border, p.canvas),
    ui('control border on a surface', p.border, p.surface),
    ui('focus ring on the page', p.focus, p.canvas),
    ui('focus ring on a surface', p.focus, p.surface),
    ui('icon on a surface', p.ink, p.surface),

    // Disabled controls: text and fill both fade toward the page
    faded('disabled sticker card', p.ink, p.surface, p.canvas, DISABLED_OPACITY.card),
    faded('disabled icon button', p.ink, p.surface, p.canvas, DISABLED_OPACITY.iconButton),
    faded('disabled button', p.ink, p.surface, p.canvas, DISABLED_OPACITY.button),
  ];
};