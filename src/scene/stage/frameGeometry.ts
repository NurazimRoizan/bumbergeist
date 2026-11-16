import { BOARD_HALF_EXTENT } from '../boardLayout';

/**
 * Where the pieces of the board frame go. Pure numbers (no Three.js), so the layout is testable.
 *
 * The frame hugs the 8x8 board and stays inside the camera's fit margin (`BOARD_HALF_EXTENT * 1.05`, see GameCanvas):
 * a wider frame would be cropped on tall screens or force the camera back. Design section 4 suggested +0.25; the margin rule wins.
 */
/** Gap between the outer tile edges and the frame, so the frame never overlaps a playable cell. */
export const FRAME_GAP = 0.02;
export const FRAME_WIDTH = 0.18;
/** The frame stands slightly above the tiles (their top is y = 0) and reaches down to the tile bottoms. */
export const FRAME_TOP = 0.1;
export const FRAME_BOTTOM = -0.2;
export const FRAME_INNER = BOARD_HALF_EXTENT + FRAME_GAP;
export const FRAME_OUTER = FRAME_INNER + FRAME_WIDTH;
/** The widest the frame may be: the camera fit margin from `GameCanvas`. */
export const FRAME_MAX_OUTER = BOARD_HALF_EXTENT * 1.05;

export interface FrameBox {
  /** Center x, y, z. */
  readonly position: readonly [number, number, number];
  /** Full width (x), height (y) and depth (z). */
  readonly size: readonly [number, number, number];
}

const HEIGHT = FRAME_TOP - FRAME_BOTTOM;
const CENTER_Y = (FRAME_TOP + FRAME_BOTTOM) / 2;
const MID = FRAME_INNER + FRAME_WIDTH / 2;

/** Four bars that meet at the corners: the top and bottom bars run the full outer width, the side bars fit between them. */
export const frameBars = (): readonly FrameBox[] => [
  { position: [0, CENTER_Y, -MID], size: [FRAME_OUTER * 2, HEIGHT, FRAME_WIDTH] },
  { position: [0, CENTER_Y, MID], size: [FRAME_OUTER * 2, HEIGHT, FRAME_WIDTH] },
  { position: [-MID, CENTER_Y, 0], size: [FRAME_WIDTH, HEIGHT, FRAME_INNER * 2] },
  { position: [MID, CENTER_Y, 0], size: [FRAME_WIDTH, HEIGHT, FRAME_INNER * 2] },
];

/** Corner piece centers on the top of the frame (stitched puffs in dark, chrome knobs in light). */
export const frameCorners = (): readonly (readonly [number, number, number])[] => [
  [-MID, FRAME_TOP, -MID],
  [MID, FRAME_TOP, -MID],
  [-MID, FRAME_TOP, MID],
  [MID, FRAME_TOP, MID],
];

/** A thin strip along the top of each bar (a shine line; not used by the fence). */
export const frameStrips = (): readonly FrameBox[] =>
  frameBars().map((bar) => {
    const alongX = bar.size[0] > bar.size[2];
    const thin = FRAME_WIDTH * 0.18;
    const inset = FRAME_WIDTH * 0.9;
    return {
      position: [bar.position[0], FRAME_TOP + 0.005, bar.position[2]],
      size: alongX ? [bar.size[0] - inset, 0.01, thin] : [thin, 0.01, bar.size[2] - inset],
    };
  });

/** Fence: picket height above the top of the base rail, picket width and the gap pitch between picket centers. */
export const PICKET_HEIGHT = 0.3;
export const PICKET_WIDTH = 0.13;
export const PICKET_THICKNESS = 0.04;
export const PICKET_PITCH = 0.3;
/** Corner posts are as wide as the frame, so they stay inside the camera margin. */
export const POST_SIZE = FRAME_WIDTH;
export const POST_HEIGHT = 0.35;

export interface PicketPlacement {
  readonly x: number;
  readonly z: number;
  /** Rotation about the vertical axis: 0 for the top and bottom sides, a quarter turn for the left and right sides. */
  readonly rotationY: number;
}

/**
 * Pickets along the four sides, evenly spaced between the corner posts and centered on the frame bar. Pure, so tests can
 * check that none stands on the board or outside the camera margin.
 */
export const fencePickets = (): readonly PicketPlacement[] => {
  const span = MID * 2 - POST_SIZE; // free length between the posts' inner faces
  const count = Math.max(1, Math.floor(span / PICKET_PITCH));
  const step = span / count;
  const start = -MID + POST_SIZE / 2 + step / 2;
  const out: PicketPlacement[] = [];
  for (let i = 0; i < count; i += 1) {
    const along = start + i * step;
    out.push({ x: along, z: -MID, rotationY: 0 });
    out.push({ x: along, z: MID, rotationY: 0 });
    out.push({ x: -MID, z: along, rotationY: Math.PI / 2 });
    out.push({ x: MID, z: along, rotationY: Math.PI / 2 });
  }
  return out;
};