/**
 * Pure math for framing the whole board on any screen shape. No three.js
 * imports so it can be unit-tested directly.
 *
 * The camera looks at the origin from `tiltDeg` away from straight-down, on the
 * +z side (so row 0 appears at the top of the screen).
 */
export interface CameraFitOptions {
  /** Viewport width / height. */
  aspect: number;
  /** Vertical field of view in degrees. */
  fovDeg: number;
  /** Angle from straight-down, in degrees (0 = top-down). */
  tiltDeg: number;
  /** Half the board width, including the outer tile edge. */
  halfExtent: number;
  /** Height above the ground of the tallest thing that must stay in view. */
  topHeight?: number;
  /** Extra breathing room, e.g. 1.08 = 8% margin. */
  margin?: number;
}

const toRad = (deg: number): number => (deg * Math.PI) / 180;

/** Whether all board corners (ground and raised) project inside the screen at distance `d`. */
export const boardFitsAtDistance = (d: number, o: CameraFitOptions): boolean => {
  const tilt = toRad(o.tiltDeg);
  const tanHalfFov = Math.tan(toRad(o.fovDeg) / 2);
  const camY = d * Math.cos(tilt);
  const camZ = d * Math.sin(tilt);
  // Camera basis: forward f = (0, -cos, -sin), up u = (0, sin, -cos), right = (1, 0, 0).
  const heights = [0, o.topHeight ?? 0.5];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      for (const y of heights) {
        const vx = sx * o.halfExtent;
        const vy = y - camY;
        const vz = sz * o.halfExtent - camZ;
        const depth = -vy * Math.cos(tilt) - vz * Math.sin(tilt);
        if (depth <= 0) return false;
        const upCoord = vy * Math.sin(tilt) - vz * Math.cos(tilt);
        const ndcX = vx / (depth * tanHalfFov * o.aspect);
        const ndcY = upCoord / (depth * tanHalfFov);
        if (Math.abs(ndcX) > 1 || Math.abs(ndcY) > 1) return false;
      }
    }
  }
  return true;
};

/** Smallest camera distance (with margin) that keeps the whole board on screen. */
export const computeCameraDistance = (o: CameraFitOptions): number => {
  let lo = o.halfExtent;
  let hi = 1000;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (boardFitsAtDistance(mid, o)) hi = mid;
    else lo = mid;
  }
  return hi * (o.margin ?? 1.08);
};
