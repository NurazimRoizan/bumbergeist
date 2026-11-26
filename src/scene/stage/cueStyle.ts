import { contrastRatio } from '../../ui/theme/contrast';
import type { OverlayLabel } from '../effects';
import { SCENE_CONFIGS } from './sceneConfig';
import type { CueStyle, LabelStyle, SceneThemeKey } from './sceneConfig';

/**
 * Read access and checks for the themed effect cues (themed-scene-fx design section 6). The styles themselves are data in
 * `sceneConfig.ts`; this module is where the rules about them live, so a new label or theme cannot slip past them.
 * Pure, no three.js: the textures that draw these styles come in task 5.2.
 */

/** Every floating label the effect player can show (kept in step with `OverlayLabel` by the type below). */
export const ALL_LABELS: readonly OverlayLabel[] = [
  'BONK',
  'MISS',
  'ZZZ',
  'SHELL',
  'LOCK_LOST',
  'TOO_FAR',
  'SPOTTED',
  'NO_TARGET',
  'BLOCKED',
  'NO_ROOM',
  'SHIELDED',
];

// Compile-time guard: adding a label to `OverlayLabel` without listing it above is a type error.
type MissingLabel = Exclude<OverlayLabel, (typeof ALL_LABELS)[number]>;
const labelsAreComplete: [MissingLabel] extends [never] ? true : never = true;
void labelsAreComplete;

/**
 * The only text a label may draw: the cartoon words and symbols from docs/assets-required.md (`BONK!`, `Zzz`, `?`, `!`,
 * and the short `TOO FAR` tag it allows), plus `BOO!` (decision D15). The empty string means "no text, the art carries it"
 * (the shield badge).
 */
export const ALLOWED_LABEL_TEXT: readonly string[] = ['BONK!', 'BOO!', 'Zzz', '?', '!', 'TOO FAR', ''];

/** Fill and glyph color must keep this contrast (WCAG large text / graphics), so a label reads in both themes. */
export const MIN_LABEL_CONTRAST = 3;

export const cueStyleOf = (theme: SceneThemeKey): CueStyle => SCENE_CONFIGS[theme].cues;

export const labelStyleOf = (theme: SceneThemeKey, label: OverlayLabel): LabelStyle => SCENE_CONFIGS[theme].cues.labels[label];

/** Problems with a cue style (empty when it is fine). */
export const validateCueStyle = (style: CueStyle): string[] => {
  const problems: string[] = [];
  for (const label of ALL_LABELS) {
    const entry = style.labels[label] as LabelStyle | undefined;
    if (!entry) {
      problems.push(`labels.${label}: missing`);
      continue;
    }
    if (!ALLOWED_LABEL_TEXT.includes(entry.text)) problems.push(`labels.${label}.text: "${entry.text}" is not an allowed label text`);
    const ratio = contrastRatio(entry.fill, entry.stroke);
    if (ratio < MIN_LABEL_CONTRAST) problems.push(`labels.${label}: fill and stroke contrast ${ratio.toFixed(2)} is below ${MIN_LABEL_CONTRAST}`);
  }
  const extra = Object.keys(style.labels).filter((key) => !(ALL_LABELS as readonly string[]).includes(key));
  if (extra.length > 0) problems.push(`labels: unknown label(s) ${extra.join(', ')}`);
  return problems;
};
