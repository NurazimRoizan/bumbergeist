/** The four screen recordings for the bonus scene, in play order. Trim them here (frames at 30 fps, counted in the source file). */
export type BonusClip = {
  file: string;
  /** The chip above the video. */
  label: string;
  /** First source frame shown. */
  from: number;
  /** Source frame after the last one shown. */
  to: number;
};

export const BONUS_CLIPS: readonly BonusClip[] = [
  { file: 'campaign-1-map.mp4', label: 'Pick a level', from: 12, to: 168 },
  { file: 'campaign-2-build.mp4', label: 'Build your belt', from: 9, to: 255 },
  { file: 'campaign-3-play.mp4', label: 'Press play and win', from: 0, to: 264 },
  { file: 'campaign-6-dupes.mp4', label: 'Make copies', from: 9, to: 330 },
];

/** The title card before the first clip. */
export const BONUS_LEAD = 40;

export const BONUS_FRAMES = BONUS_LEAD + BONUS_CLIPS.reduce((sum, c) => sum + (c.to - c.from), 0);
