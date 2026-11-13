import { describe, expect, it } from 'vitest';
import { placePopover } from './popoverPlacement';
import type { PlacementInput } from './popoverPlacement';

const base = (over: Partial<PlacementInput> = {}): PlacementInput => ({
  anchor: { left: 300, top: 500, width: 60, height: 60 },
  size: { width: 200, height: 160 },
  viewport: { width: 800, height: 700 },
  insets: { top: 0, right: 0, bottom: 0, left: 0 },
  keepClear: [],
  gap: 10,
  ...over,
});

describe('placePopover', () => {
  it('prefers above and centres on the anchor', () => {
    const p = placePopover(base());
    expect(p.side).toBe('above');
    expect(p.x).toBe(330 - 100);
    expect(p.y).toBe(500 - 10 - 160);
    expect(p.arrowOffset).toBe(100);
  });

  it('goes left when above would cover a keep-clear area', () => {
    const toybox = { left: 0, top: 300, width: 800, height: 100 };
    const p = placePopover(base({ keepClear: [toybox], anchor: { left: 500, top: 450, width: 60, height: 60 } }));
    expect(p.side).toBe('left');
    expect(p.x).toBe(500 - 10 - 200);
  });

  it('goes left when above is off screen and left has room', () => {
    const p = placePopover(base({ anchor: { left: 300, top: 20, width: 60, height: 60 }, viewport: { width: 400, height: 500 } }));
    expect(p.side).toBe('left');
    expect(p.y).toBe(0); // centred on the anchor, clamped to the top
    expect(p.arrowOffset).toBe(50);
  });

  it('uses below when neither above nor left fit', () => {
    const p = placePopover(
      base({ anchor: { left: 20, top: 20, width: 60, height: 60 }, viewport: { width: 400, height: 500 } }),
    );
    expect(p.side).toBe('below');
    expect(p.y).toBe(20 + 60 + 10);
  });

  it('places beside the whole band, not the anchor, when going left', () => {
    const band = { left: 600, top: 150, width: 380, height: 60 };
    const p = placePopover(
      base({
        anchor: { left: 800, top: 150, width: 60, height: 60 },
        band,
        viewport: { width: 1000, height: 700 },
        keepClear: [{ left: 600, top: 300, width: 380, height: 300 }],
      }),
    );
    expect(p.side).toBe('left');
    expect(p.x).toBe(600 - 10 - 200);
  });

  it('clamps horizontally to the viewport and keeps the arrow on the anchor', () => {
    const p = placePopover(base({ anchor: { left: 10, top: 500, width: 60, height: 60 } }));
    expect(p.side).toBe('above');
    expect(p.x).toBe(0);
    expect(p.arrowOffset).toBe(40);
  });

  it('respects safe-area insets', () => {
    const p = placePopover(
      base({
        anchor: { left: 10, top: 500, width: 60, height: 60 },
        insets: { top: 0, right: 0, bottom: 0, left: 24 },
      }),
    );
    expect(p.x).toBe(24);
  });

  it('falls back to the side with the most room, clamped on screen, when nothing fits', () => {
    const p = placePopover(
      base({
        anchor: { left: 40, top: 40, width: 60, height: 60 },
        size: { width: 300, height: 300 },
        viewport: { width: 320, height: 360 },
      }),
    );
    expect(p.x).toBeGreaterThanOrEqual(0);
    expect(p.y).toBeGreaterThanOrEqual(0);
    expect(p.x + 300).toBeLessThanOrEqual(320);
    expect(p.y + 300).toBeLessThanOrEqual(360);
  });
});
