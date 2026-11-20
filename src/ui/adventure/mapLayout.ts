/**
 * The Adventure map's geometry (campaign requirement 6, design section 7), as plain numbers so it is tested without a
 * DOM. The path runs from the BOTTOM (the Learn node, then level 1) UP, in a gentle wave, with a banner where each
 * chapter starts. Coordinates are CSS pixels inside the scrolling map: x from the left, y from the top.
 */

export interface MapLevelInput {
  readonly id: string;
  readonly number: number;
  readonly chapter: number;
}

export interface MapNode {
  readonly id: string;
  readonly number: number;
  readonly chapter: number;
  /** Centre of the node. */
  readonly x: number;
  readonly y: number;
  /** Diameter. */
  readonly size: number;
  readonly current: boolean;
}

export interface MapBanner {
  readonly chapter: number;
  /** Top of the banner and its height; it spans the map's width. */
  readonly y: number;
  readonly height: number;
}

export interface MapLayout {
  readonly width: number;
  readonly height: number;
  /** The Learn node (the lessons, D78), below level 1. */
  readonly learn: { readonly x: number; readonly y: number; readonly size: number };
  readonly nodes: readonly MapNode[];
  readonly banners: readonly MapBanner[];
  /** An SVG path through the Learn node and every level, in order. */
  readonly path: string;
}

export interface MapOptions {
  /** The current level (drawn larger); null for none. */
  readonly currentId?: string | null;
}

/** Sizes. A node is at least 56 px (requirement 6.4); the current one is larger. */
export const NODE_SIZE = 64;
export const CURRENT_SIZE = 84;
export const LEARN_SIZE = 64;
/** Distance between two nodes along y. */
export const STEP_Y = 92;
export const BANNER_HEIGHT = 48;
/** Gap between a banner and the nodes next to it. */
export const BANNER_GAP = 28;
export const PAD_TOP = 40;
export const PAD_BOTTOM = 40;
/** The map is never laid out wider than this, so a desktop gets a column, not a stretched wave. */
export const MAX_MAP_WIDTH = 520;
/** Narrowest width the layout is designed for (D39). */
export const MIN_MAP_WIDTH = 320;

/** The wave: where each node sits across the width, as a share of the free width (0 = left, 1 = right). */
const WAVE = [0.5, 0.78, 0.92, 0.78, 0.5, 0.22, 0.08, 0.22];

const round = (n: number): number => Math.round(n * 10) / 10;

export function mapLayout(levels: readonly MapLevelInput[], containerWidth: number, options: MapOptions = {}): MapLayout {
  const width = Math.min(MAX_MAP_WIDTH, Math.max(MIN_MAP_WIDTH, Math.floor(containerWidth)));
  const ordered = [...levels].sort((a, b) => a.number - b.number);
  const margin = CURRENT_SIZE / 2 + 12;
  const free = width - 2 * margin;
  const xAt = (i: number): number => round(margin + free * (WAVE[i % WAVE.length] ?? 0.5));

  // Build from the bottom up with a running "distance from the bottom", then flip to y from the top.
  let fromBottom = PAD_BOTTOM + LEARN_SIZE / 2;
  const learnFromBottom = fromBottom;
  const placed: { level: MapLevelInput; fromBottom: number }[] = [];
  const bannerSpots: { chapter: number; fromBottom: number }[] = [];
  let lastChapter: number | null = null;
  ordered.forEach((level) => {
    if (level.chapter !== lastChapter) {
      // A banner below the chapter's first node.
      fromBottom += BANNER_GAP + BANNER_HEIGHT / 2 + (lastChapter === null ? LEARN_SIZE / 2 : NODE_SIZE / 2);
      bannerSpots.push({ chapter: level.chapter, fromBottom });
      fromBottom += BANNER_HEIGHT / 2 + BANNER_GAP + CURRENT_SIZE / 2;
      lastChapter = level.chapter;
    } else {
      fromBottom += STEP_Y;
    }
    placed.push({ level, fromBottom });
  });
  const height = Math.ceil(fromBottom + CURRENT_SIZE / 2 + PAD_TOP);
  const y = (b: number): number => round(height - b);

  const learn = { x: xAt(0), y: y(learnFromBottom), size: LEARN_SIZE };
  const nodes: MapNode[] = placed.map(({ level, fromBottom: b }, i) => {
    const current = options.currentId === level.id;
    return { id: level.id, number: level.number, chapter: level.chapter, x: xAt(i + 1), y: y(b), size: current ? CURRENT_SIZE : NODE_SIZE, current };
  });
  const banners: MapBanner[] = bannerSpots.map((s) => ({ chapter: s.chapter, y: round(y(s.fromBottom) - BANNER_HEIGHT / 2), height: BANNER_HEIGHT }));

  // A smooth path: vertical-tangent cubic curves between consecutive points.
  const points = [learn, ...nodes];
  let path = points.length > 0 ? `M ${points[0]!.x} ${points[0]!.y}` : '';
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const midY = round((a.y + b.y) / 2);
    path += ` C ${a.x} ${midY} ${b.x} ${midY} ${b.x} ${b.y}`;
  }

  return { width, height, learn, nodes, banners, path };
}

/** The scroll offset that puts `y` in the middle of a viewport `viewHeight` tall, clamped to the map (requirement 6.6). */
export function scrollToCentre(y: number, viewHeight: number, mapHeight: number): number {
  const top = y - viewHeight / 2;
  return Math.round(Math.max(0, Math.min(mapHeight - viewHeight, top)));
}
