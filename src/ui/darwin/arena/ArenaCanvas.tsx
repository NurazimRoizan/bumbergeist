import { useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import { darwinRunner, onDarwinEvent, onDarwinTick, useDarwinStore } from '../../../store/darwinRuntime';
import { useThemeStore } from '../../../store/themeStore';
import { arenaColors } from './arenaColors';
import { arenaDrawStats, drawArena } from './draw';
import { createEffectQueue, drawEffects, effectForEvent } from './effects';
import { cellInfo, cellText, moveCursor } from './inspect';
import { cellAt, cellRect, computeLayout } from './layout';
import { viewOfGame } from './view';

/**
 * The live arena (requirement 7, design 8). The canvas is drawn by a plain function from the game, in an animation
 * frame that only runs while something changed or an effect is playing. Drawing never sets React state or a store.
 * React state here is only the hover cell and the canvas width, which change on pointer moves and resizes.
 *
 * Keyboard: the arena is one focus stop; arrows move a cursor cell by cell and row by row, Home and End go to the
 * ends of the row, Page Up and Page Down move ten rows, Escape clears the cursor. The cell under the cursor (or the
 * pointer) is described in the inspector, and the cursor's cell is read out by a polite live region.
 */


const prefersReducedMotion = (): boolean => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function ArenaCanvas({ cells }: { cells: number }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState<number | null>(null);
  const cursor = useDarwinStore((s) => s.cursor);
  const version = useDarwinStore((s) => s.view.version);
  const themeId = useThemeStore((s) => s.themeId);
  const colors = arenaColors(themeId);
  const layout = useMemo(
    () => computeLayout({ cells, width: Math.max(320, width), maxHeight: cells > 2000 ? Math.max(400, Math.round(window.innerHeight * 0.75)) : undefined }),
    [cells, width],
  );

  // The latest values for the frame loop, which lives outside React's render.
  // Updated by an effect below, never during render.
  const live = useRef<{ layout: typeof layout; colors: typeof colors; cursor: number | null; dirty: boolean; frame: number; redraw: () => void }>({
    layout,
    colors,
    cursor,
    dirty: true,
    frame: 0,
    redraw: () => undefined,
  });
  const effects = useMemo(() => createEffectQueue(), []);

  useEffect(() => {
    const element = wrapRef.current;
    if (element === null) return undefined;
    const observer = new ResizeObserver((entries) => {
      const next = Math.floor(entries[0]?.contentRect.width ?? 0);
      setWidth((previous) => (previous === next ? previous : next));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const state = live.current;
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
      const { layout: l } = state;
      const pixelWidth = Math.ceil(l.width * ratio);
      const pixelHeight = Math.ceil(l.height * ratio);
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
        canvas.style.width = `${l.width}px`;
        canvas.style.height = `${l.height}px`;
      }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      if (session === null) ctx.clearRect(0, 0, l.width, l.height);
      else {
        drawArena(ctx, l, viewOfGame(session.game), state.colors, { cursor: state.cursor });
        drawEffects(ctx, l, playing, state.colors, now, reduced);
      }
      state.dirty = false;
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
    const stopTick = onDarwinTick(markDirty);
    const stopEvents = onDarwinEvent((event) => {
      const session = darwinRunner.session;
      if (session === null) return;
      const effect = effectForEvent(event, session.game, performance.now(), prefersReducedMotion());
      if (effect !== null) effects.push(effect);
    });
    state.redraw = markDirty;
    if (new URLSearchParams(window.location.search).has('darwin-debug')) (window as unknown as { darwinArenaStats: typeof arenaDrawStats }).darwinArenaStats = arenaDrawStats;
    markDirty();
    return () => {
      stopTick();
      stopEvents();
      if (state.frame !== 0) cancelAnimationFrame(state.frame);
      state.frame = 0;
    };
  }, [effects]);

  // Redraw when the layout, the colors, the cursor or the published view change.
  useEffect(() => {
    live.current.layout = layout;
    live.current.colors = colors;
    live.current.cursor = cursor;
    live.current.redraw();
  }, [layout, colors, cursor, version]);

  const session = darwinRunner.session;
  const shown = hover ?? cursor;
  const info = session !== null && shown !== null && shown < session.game.arena.size ? cellInfo(session.game, shown) : null;
  const cursorText = session !== null && cursor !== null && cursor < session.game.arena.size ? cellText(cellInfo(session.game, cursor)) : '';

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'Escape') {
      useDarwinStore.getState().setCursor(null);
      return;
    }
    // Read the cursor from the store, not this render: a held key repeats faster than React renders.
    const next = moveCursor(event.key, useDarwinStore.getState().cursor, layout.cols, cells);
    if (next === null) return;
    event.preventDefault();
    useDarwinStore.getState().setCursor(next);
    // Keep the cursor in view when the arena scrolls (large arenas).
    const rect = cellRect(layout, next);
    canvasRef.current?.parentElement?.scrollTo?.({ top: Math.max(0, rect.y - 40) });
  };

  const pointCell = (event: PointerEvent<HTMLCanvasElement>): number | null => {
    const box = event.currentTarget.getBoundingClientRect();
    return cellAt(layout, event.clientX - box.left, event.clientY - box.top);
  };

  return (
    <div className="arena">
      <div
        ref={wrapRef}
        className="arena__frame"
        tabIndex={0}
        role="group"
        aria-label="Arena. Use the arrow keys to move between cells."
        aria-describedby="arena-cursor"
        onKeyDown={onKeyDown}
        style={{ background: colors.background }}
      >
        <canvas
          ref={canvasRef}
          className="arena__canvas"
          role="img"
          aria-label={`The arena: ${cells.toLocaleString('en-US')} cells in rows of ${layout.cols}.`}
          onPointerMove={(event) => setHover(pointCell(event))}
          onPointerLeave={() => setHover(null)}
          onPointerDown={(event) => {
            const cell = pointCell(event);
            if (cell !== null) useDarwinStore.getState().setCursor(cell);
          }}
        />
      </div>
      <p id="arena-cursor" className="arena__cursor-text" aria-live="polite">
        {cursorText}
      </p>
      <Inspector info={info} />
      <GoToAddress cells={cells} />
    </div>
  );
}

function Inspector({ info }: { info: ReturnType<typeof cellInfo> | null }) {
  if (info === null) return <p className="arena__inspector arena__inspector--empty">Point at a cell, tap it, or use the arrow keys to see what it holds.</p>;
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

function GoToAddress({ cells }: { cells: number }) {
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
