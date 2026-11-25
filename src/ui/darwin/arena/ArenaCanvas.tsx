import { useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import { darwinRunner, onDarwinEvent, onDarwinTick, useDarwinStore } from '../../../store/darwinRuntime';
import { useThemeStore } from '../../../store/themeStore';
import { arenaColors } from './arenaColors';
import type { ArenaColors } from './arenaColors';
import { arenaDrawStats, drawArena } from './draw';
import { createEffectQueue, drawEffects, effectForEvent } from './effects';
import { cellInfo, cellText, moveCursor } from './inspect';
import { cellRect, computeLayout } from './layout';
import type { ArenaLayout } from './layout';
import { drawMagnifier, drawOverview, MAGNIFIER_SIZE, overviewSize } from './overlays';
import { viewOfGame } from './view';
import type { ArenaView } from './view';
import { boxToLayout, cellAtPoint, clampPan, keepCellVisible, magnifierOn, originOf, panAfterZoom, panToCenter, viewRect, zoomedLayout } from './zoom';
import type { Box, Point } from './zoom';
import { useZoom, zoomStore } from './zoomStore';

/**
 * The live arena (requirement 7, design 8). The canvas is drawn by a plain function from the game, in an animation
 * frame that only runs while something changed or an effect is playing. Drawing never sets React state or a store.
 * React state here is only the hover cell and the size of the box, which change on pointer moves and resizes, and
 * the zoom level, which changes when the player moves the slider.
 *
 * The arena fits its box (spec `darwin-game-shell` 3.1): the canvas is as big as the box the screen leaves it, and the
 * layout, the largest tile that fits both ways, is drawn centered inside it. Nothing scrolls.
 *
 * Zoom, pan and the magnifier (3.2, 3.3): zoom keeps the rows and columns and makes the tiles bigger; the part on
 * screen is drawn through a translation (the pan). Pointer moves, drags and the wheel only change refs and ask for a
 * redraw; no React state is set per pointer move except the hover cell, which React skips when it did not change.
 * While zoomed, an overview map shows the whole arena and a frame for the part in view; the magnifier shows the cells
 * around the pointer about five times bigger (a finger held for a moment on touch, the cursor on the keyboard).
 *
 * Keyboard: the arena is one focus stop; arrows move a cursor cell by cell and row by row, Home and End go to the
 * ends of the row, Page Up and Page Down move ten rows, Escape clears the cursor; + and - zoom, 0 shows the whole
 * arena, M turns the magnifier on or off. The cell under the cursor (or the pointer) is described in the inspector,
 * and the cursor's cell is read out by a polite live region.
 */

const prefersReducedMotion = (): boolean => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** How long a finger stays on the arena before the magnifier shows, in milliseconds. */
const HOLD_MS = 300;
/** A finger or pointer that moved less than this many pixels has tapped. */
const TAP_SLOP = 6;

interface Live {
  layout: ArenaLayout;
  fit: ArenaLayout;
  box: Box;
  colors: ArenaColors;
  cursor: number | null;
  level: number;
  magOn: boolean;
  pan: Point;
  /** Where a zoom keeps the picture still; the middle of the box when null. */
  anchor: Point | null;
  dirty: boolean;
  mapDirty: boolean;
  frames: number;
  frame: number;
  overlayFrame: number;
  /** The pointer in the box, and whether it is over the arena. */
  pointer: Point | null;
  pointerKind: 'mouse' | 'touch';
  touchHold: boolean;
  keyboardActive: boolean;
  lastLabelCell: number;
  redraw: () => void;
  overlays: () => void;
}

export function ArenaCanvas({ cells }: { cells: number }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mapRef = useRef<HTMLCanvasElement>(null);
  const magRef = useRef<HTMLDivElement>(null);
  const magCanvasRef = useRef<HTMLCanvasElement>(null);
  const magLabelRef = useRef<HTMLParagraphElement>(null);
  const [box, setBox] = useState({ width: 0, height: 0 });
  const [hover, setHover] = useState<number | null>(null);
  const cursor = useDarwinStore((s) => s.cursor);
  const version = useDarwinStore((s) => s.view.version);
  const themeId = useThemeStore((s) => s.themeId);
  const { level, magnifier } = useZoom();
  const colors = arenaColors(themeId);
  const fit = useMemo(() => computeLayout({ cells, width: Math.max(120, box.width), maxHeight: Math.max(80, box.height), minTile: 2 }), [cells, box]);
  const layout = useMemo(() => zoomedLayout(fit, level), [fit, level]);
  const map = useMemo(() => overviewSize(fit), [fit]);

  // The latest values for the frame loop, which lives outside React's render.
  // Updated by an effect below, never during render.
  const live = useRef<Live>({
    layout,
    fit,
    box,
    colors,
    cursor,
    level,
    magOn: false,
    pan: { x: 0, y: 0 },
    anchor: null,
    dirty: true,
    mapDirty: true,
    frames: 0,
    frame: 0,
    overlayFrame: 0,
    pointer: null,
    pointerKind: 'mouse',
    touchHold: false,
    keyboardActive: false,
    lastLabelCell: -1,
    redraw: () => undefined,
    overlays: () => undefined,
  });
  const effects = useMemo(() => createEffectQueue(), []);
  const pointers = useRef(new Map<number, { x: number; y: number; startX: number; startY: number; moved: boolean }>());
  const holdTimer = useRef(0);

  useEffect(() => {
    const element = wrapRef.current;
    if (element === null) return undefined;
    const observer = new ResizeObserver((entries) => {
      const width = Math.floor(entries[0]?.contentRect.width ?? 0);
      const height = Math.floor(entries[0]?.contentRect.height ?? 0);
      setBox((previous) => (previous.width === width && previous.height === height ? previous : { width, height }));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const state = live.current;

    /** The magnifier and the overview map; cheap, and drawn on their own when only the pointer moved. */
    const drawOverlays = (view: ArenaView | null): void => {
      const session = darwinRunner.session;
      const shownView = view ?? (session === null ? null : viewOfGame(session.game));
      const ratio = window.devicePixelRatio || 1;
      // The overview map.
      const mapCanvas = mapRef.current;
      if (mapCanvas !== null && state.level > 1 && shownView !== null) {
        const size = overviewSize(state.fit);
        const pixelWidth = Math.ceil(size.width * ratio);
        const pixelHeight = Math.ceil(size.height * ratio);
        if (mapCanvas.width !== pixelWidth || mapCanvas.height !== pixelHeight) {
          mapCanvas.width = pixelWidth;
          mapCanvas.height = pixelHeight;
          mapCanvas.style.width = `${size.width}px`;
          mapCanvas.style.height = `${size.height}px`;
          state.mapDirty = true;
        }
        if (state.mapDirty || state.frames % 4 === 0) {
          const ctx = mapCanvas.getContext('2d');
          if (ctx !== null) {
            ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
            const shown = viewRect(state.box, state.layout, state.pan);
            const across = state.fit.width / state.layout.width;
            const down = state.fit.height / state.layout.height;
            drawOverview(ctx, state.fit, shownView, state.colors, { x: shown.x * across, y: shown.y * down, w: shown.w * across, h: shown.h * down });
          }
          state.mapDirty = false;
        }
      }
      // The magnifier: at the pointer (a held finger, or a mouse when it is on), or at the keyboard's cursor cell.
      const magnifier = magRef.current;
      const magCanvas = magCanvasRef.current;
      if (magnifier === null || magCanvas === null) return;
      let at: Point | null = null; // a point of the layout
      if (state.pointer !== null && (state.touchHold || (state.pointerKind === 'mouse' && state.magOn))) at = boxToLayout(state.box, state.layout, state.pan, state.pointer);
      else if (state.magOn && state.keyboardActive && state.cursor !== null && state.cursor < state.layout.cells) {
        const rect = cellRect(state.layout, state.cursor);
        at = { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 };
      }
      if (at === null || shownView === null) {
        magnifier.hidden = true;
        return;
      }
      magnifier.hidden = false;
      const pixels = Math.ceil(MAGNIFIER_SIZE * ratio);
      if (magCanvas.width !== pixels) {
        magCanvas.width = pixels;
        magCanvas.height = pixels;
      }
      const ctx = magCanvas.getContext('2d');
      if (ctx !== null) {
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        drawMagnifier(ctx, state.layout, shownView, state.colors, at, state.cursor);
      }
      // Beside the point: above it, or below when there is no room; always inside the box.
      const origin = originOf(state.box, state.layout, state.pan);
      const inBox = { x: at.x + origin.x, y: at.y + origin.y };
      const left = Math.min(Math.max(0, inBox.x - MAGNIFIER_SIZE / 2), Math.max(0, state.box.width - MAGNIFIER_SIZE));
      const above = inBox.y - MAGNIFIER_SIZE - (state.touchHold ? 40 : 20);
      const top = above >= 0 ? above : Math.min(inBox.y + 24, Math.max(0, state.box.height - MAGNIFIER_SIZE - 40));
      magnifier.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
      // The address and the owner, as the inspector says them; the text only changes when the cell does.
      const label = magLabelRef.current;
      const cell = cellAtPoint(state.box, state.layout, state.pan, { x: inBox.x, y: inBox.y });
      if (label !== null && session !== null && cell !== state.lastLabelCell) {
        state.lastLabelCell = cell ?? -1;
        if (cell === null) label.textContent = '';
        else {
          const info = cellInfo(session.game, cell);
          label.textContent = `Cell ${info.address}: ${info.occupant === null ? 'free' : info.occupant.species}`;
        }
      }
    };

    const draw = (now: number): void => {
      state.frame = 0;
      const canvas = canvasRef.current;
      const session = darwinRunner.session;
      if (canvas === null) return;
      const ctx = canvas.getContext('2d');
      if (ctx === null) return;
      const reduced = prefersReducedMotion();
      const playing = effects.alive(now);
      if (!state.dirty && playing.length === 0) return;
      const started = performance.now();
      const ratio = window.devicePixelRatio || 1;
      const { layout: l, box: b } = state;
      const pixelWidth = Math.max(1, Math.ceil(b.width * ratio));
      const pixelHeight = Math.max(1, Math.ceil(b.height * ratio));
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
        canvas.style.width = `${b.width}px`;
        canvas.style.height = `${b.height}px`;
      }
      const at = originOf(b, l, state.pan);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, b.width, b.height);
      ctx.translate(at.x, at.y);
      let view: ArenaView | null = null;
      if (session !== null) {
        view = viewOfGame(session.game);
        drawArena(ctx, l, view, state.colors, { cursor: state.cursor, viewport: viewRect(b, l, state.pan) });
        drawEffects(ctx, l, playing, state.colors, now, reduced);
      }
      state.dirty = false;
      state.frames += 1;
      drawOverlays(view);
      const spent = performance.now() - started;
      arenaDrawStats.frames += 1;
      arenaDrawStats.totalMs += spent;
      arenaDrawStats.maxMs = Math.max(arenaDrawStats.maxMs, spent);
      if (playing.length > 0) schedule();
    };
    const schedule = (): void => {
      if (state.frame === 0) state.frame = requestAnimationFrame(draw);
    };
    const markDirty = (): void => {
      state.dirty = true;
      schedule();
    };
    const scheduleOverlays = (): void => {
      if (state.overlayFrame !== 0 || state.frame !== 0) return; // a full draw is coming and draws them too
      state.overlayFrame = requestAnimationFrame(() => {
        state.overlayFrame = 0;
        drawOverlays(null);
      });
    };
    const stopTick = onDarwinTick(markDirty);
    const stopEvents = onDarwinEvent((event) => {
      const session = darwinRunner.session;
      if (session === null) return;
      const effect = effectForEvent(event, session.game, performance.now(), prefersReducedMotion());
      if (effect !== null) effects.push(effect);
    });
    state.redraw = markDirty;
    state.overlays = scheduleOverlays;
    if (new URLSearchParams(window.location.search).has('darwin-debug')) (window as unknown as { darwinArenaStats: typeof arenaDrawStats }).darwinArenaStats = arenaDrawStats;
    markDirty();
    return () => {
      stopTick();
      stopEvents();
      if (state.frame !== 0) cancelAnimationFrame(state.frame);
      if (state.overlayFrame !== 0) cancelAnimationFrame(state.overlayFrame);
      state.frame = 0;
      state.overlayFrame = 0;
    };
  }, [effects]);

  // Redraw when the layout, the colors, the cursor or the published view change. A new zoom keeps what is under the
  // anchor (the middle of the box, or where the wheel turned) still.
  useEffect(() => {
    const state = live.current;
    const anchor = state.anchor ?? { x: box.width / 2, y: box.height / 2 };
    if (state.layout !== layout || state.box !== box) state.pan = panAfterZoom(box, state.layout, layout, state.pan, anchor);
    state.anchor = null;
    state.layout = layout;
    state.fit = fit;
    state.box = box;
    state.colors = colors;
    state.cursor = cursor;
    state.level = level;
    state.magOn = magnifierOn(magnifier, layout.tile);
    state.mapDirty = true;
    zoomStore.publishTile(layout.tile);
    state.redraw();
  }, [layout, fit, box, colors, cursor, level, magnifier, version]);

  // The view follows the keyboard cursor, and a cell chosen in the log or the timeline, when it is off screen.
  useEffect(() => {
    const state = live.current;
    if (cursor === null || cursor >= state.layout.cells || state.level <= 1) return;
    state.pan = keepCellVisible(state.box, state.layout, state.pan, cursor);
    state.mapDirty = true;
    state.redraw();
  }, [cursor]);

  // The wheel pans a zoomed arena; with Ctrl (or a pinch on a trackpad) it zooms where the pointer is. It is a native
  // listener because React's wheel handlers cannot stop the browser from zooming the page.
  useEffect(() => {
    const element = wrapRef.current;
    if (element === null) return undefined;
    const onWheel = (event: WheelEvent): void => {
      const state = live.current;
      event.preventDefault();
      const rect = element.getBoundingClientRect();
      if (event.ctrlKey || event.metaKey) {
        state.anchor = { x: event.clientX - rect.left, y: event.clientY - rect.top };
        zoomStore.step(event.deltaY < 0 ? 1 : -1);
        return;
      }
      if (state.level <= 1) return;
      const scale = event.deltaMode === 1 ? 16 : 1;
      state.pan = clampPan(state.box, state.layout, { x: state.pan.x + event.deltaX * scale, y: state.pan.y + event.deltaY * scale });
      state.mapDirty = true;
      state.redraw();
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  }, []);

  const session = darwinRunner.session;
  const shown = hover ?? cursor;
  const info = session !== null && shown !== null && shown < session.game.arena.size ? cellInfo(session.game, shown) : null;
  const cursorText = session !== null && cursor !== null && cursor < session.game.arena.size ? cellText(cellInfo(session.game, cursor)) : '';

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const state = live.current;
    if (event.key === 'Escape') {
      useDarwinStore.getState().setCursor(null);
      return;
    }
    if (!event.ctrlKey && !event.metaKey && !event.altKey) {
      const zoomKey = event.key === '+' || event.key === '=' ? 'in' : event.key === '-' || event.key === '_' ? 'out' : event.key === '0' ? 'whole' : null;
      if (zoomKey !== null) {
        event.preventDefault();
        state.anchor = null;
        if (zoomKey === 'whole') zoomStore.reset();
        else zoomStore.step(zoomKey === 'in' ? 1 : -1);
        return;
      }
      if (event.key === 'm' || event.key === 'M') {
        event.preventDefault();
        state.keyboardActive = true;
        zoomStore.toggleMagnifier();
        return;
      }
    }
    // Read the cursor from the store, not this render: a held key repeats faster than React renders.
    const next = moveCursor(event.key, useDarwinStore.getState().cursor, layout.cols, cells);
    if (next === null) return;
    event.preventDefault();
    state.keyboardActive = true;
    useDarwinStore.getState().setCursor(next);
    state.overlays();
  };

  const pointInBox = (event: PointerEvent<HTMLElement>): Point => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };
  const cellUnder = (point: Point): number | null => cellAtPoint(live.current.box, live.current.layout, live.current.pan, point);

  const stopHold = (): void => {
    window.clearTimeout(holdTimer.current);
    holdTimer.current = 0;
  };

  const onPointerDown = (event: PointerEvent<HTMLCanvasElement>): void => {
    const state = live.current;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // A pointer that is already gone (it cannot be captured); the drag still works while it stays over the arena.
    }
    state.keyboardActive = false;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY, moved: false });
    state.pointer = pointInBox(event);
    state.pointerKind = event.pointerType === 'touch' ? 'touch' : 'mouse';
    if (event.pointerType === 'touch') {
      stopHold();
      holdTimer.current = window.setTimeout(() => {
        const only = pointers.current.size === 1 ? [...pointers.current.values()][0] : undefined;
        if (only === undefined || only.moved) return;
        state.touchHold = true;
        state.overlays();
      }, HOLD_MS);
    }
  };

  const onPointerMove = (event: PointerEvent<HTMLCanvasElement>): void => {
    const state = live.current;
    const point = pointInBox(event);
    state.pointer = point;
    state.pointerKind = event.pointerType === 'touch' ? 'touch' : 'mouse';
    const record = pointers.current.get(event.pointerId);
    if (record === undefined) {
      setHover(cellUnder(point));
    } else {
      const dx = event.clientX - record.x;
      const dy = event.clientY - record.y;
      record.x = event.clientX;
      record.y = event.clientY;
      if (!record.moved && Math.hypot(event.clientX - record.startX, event.clientY - record.startY) > TAP_SLOP) {
        record.moved = true;
        if (!state.touchHold) stopHold();
      }
      // One pointer drags the picture; two fingers drag it together, each moving half. A held finger moves the magnifier.
      if (record.moved && !state.touchHold && state.level > 1) {
        const share = pointers.current.size >= 2 ? 2 : 1;
        state.pan = clampPan(state.box, state.layout, { x: state.pan.x - dx / share, y: state.pan.y - dy / share });
        state.mapDirty = true;
        state.redraw();
      }
    }
    state.overlays();
  };

  const onPointerUp = (event: PointerEvent<HTMLCanvasElement>): void => {
    const state = live.current;
    const record = pointers.current.get(event.pointerId);
    pointers.current.delete(event.pointerId);
    stopHold();
    const point = pointInBox(event);
    // A tap, or a held finger lifted: choose the cell under it.
    if (record !== undefined && (!record.moved || state.touchHold)) {
      const cell = cellUnder(point);
      if (cell !== null) useDarwinStore.getState().setCursor(cell);
    }
    state.touchHold = false;
    if (event.pointerType === 'touch') state.pointer = null;
    state.overlays();
  };

  const onPointerEnd = (event: PointerEvent<HTMLCanvasElement>): void => {
    const state = live.current;
    pointers.current.delete(event.pointerId);
    stopHold();
    state.touchHold = false;
    if (event.type === 'pointerleave' || event.pointerType === 'touch') {
      state.pointer = null;
      setHover(null);
    }
    state.overlays();
  };

  // The overview map: a tap or a drag on it moves the view there.
  const moveViewTo = (event: PointerEvent<HTMLCanvasElement>): void => {
    const state = live.current;
    const point = pointInBox(event);
    const across = state.layout.width / state.fit.width;
    const down = state.layout.height / state.fit.height;
    state.pan = panToCenter(state.box, state.layout, { x: (point.x / map.scale) * across, y: (point.y / map.scale) * down });
    state.mapDirty = true;
    state.redraw();
  };

  return (
    <div className="arena">
      <div
        ref={wrapRef}
        className="arena__frame"
        tabIndex={0}
        role="group"
        aria-label="Arena. Use the arrow keys to move between cells. Plus and minus zoom, 0 shows the whole arena, M turns the magnifier on or off."
        aria-describedby="arena-cursor"
        onKeyDown={onKeyDown}
        onBlur={() => {
          live.current.keyboardActive = false;
          live.current.overlays();
        }}
        style={{ background: colors.background }}
      >
        <canvas
          ref={canvasRef}
          className={level > 1 ? 'arena__canvas arena__canvas--zoomed' : 'arena__canvas'}
          role="img"
          aria-label={`The arena: ${cells.toLocaleString('en-US')} cells in rows of ${layout.cols}.`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerEnd}
          onPointerLeave={onPointerEnd}
        />
        {level > 1 && (
          <canvas
            ref={mapRef}
            className="arena__map"
            aria-hidden="true"
            style={{ width: map.width, height: map.height }}
            onPointerDown={(event) => {
              try {
                event.currentTarget.setPointerCapture(event.pointerId);
              } catch {
                // see the arena's own handler
              }
              moveViewTo(event);
            }}
            onPointerMove={(event) => {
              if (event.buttons !== 0) moveViewTo(event);
            }}
          />
        )}
        <div ref={magRef} className="arena__magnifier" aria-hidden="true" hidden>
          <canvas ref={magCanvasRef} className="arena__magnifier-canvas" style={{ width: MAGNIFIER_SIZE, height: MAGNIFIER_SIZE }} />
          <p ref={magLabelRef} className="arena__magnifier-label" />
        </div>
      </div>
      <p id="arena-cursor" className="arena__cursor-text" aria-live="polite">
        {cursorText}
      </p>
      <Inspector info={info} />
    </div>
  );
}

function Inspector({ info }: { info: ReturnType<typeof cellInfo> | null }) {
  if (info === null) return <p className="arena__inspector arena__inspector--empty">Tap a cell to see what it holds.</p>;
  const o = info.occupant;
  return (
    <dl className="arena__inspector">
      <div>
        <dt>Cell</dt>
        <dd>{info.address}</dd>
      </div>
      <div>
        <dt>Owner</dt>
        <dd>{o === null ? (info.corpse ? 'Free (dead code left here)' : 'Free') : `${o.species}, individual at ${o.origin}`}</dd>
      </div>
      {o !== null && (
        <div>
          <dt>Place</dt>
          <dd>
            Word {o.offset + 1} of {o.size}
            {o.entry ? ', entry point' : ''}
            {o.protected ? ', protected' : ''}
            {o.hasControl ? ', has control' : ''}
          </dd>
        </div>
      )}
      <div>
        <dt>Holds</dt>
        <dd>
          <code>{info.word}</code>
          {info.runningNow ? ' (runs next)' : ''}
        </dd>
      </div>
    </dl>
  );
}

export function GoToAddress({ cells }: { cells: number }) {
  const [value, setValue] = useState('');
  const go = (): void => {
    const cell = Number.parseInt(value, 10);
    if (Number.isInteger(cell) && cell >= 0 && cell < cells) useDarwinStore.getState().setCursor(cell);
  };
  return (
    <form
      className="arena__goto"
      onSubmit={(event) => {
        event.preventDefault();
        go();
      }}
    >
      <label>
        Go to cell{' '}
        <input type="number" min={0} max={cells - 1} value={value} onChange={(event) => setValue(event.target.value)} />
      </label>
      <button type="submit" className="nb-button">
        Go
      </button>
    </form>
  );
}
