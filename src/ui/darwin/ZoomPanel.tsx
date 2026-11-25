import { MagnifyingGlassMinus, MagnifyingGlassPlus } from '@phosphor-icons/react';
import { MAX_ZOOM, MIN_ZOOM, magnifierOn } from './arena/zoom';
import { useZoom, zoomStore } from './arena/zoomStore';

/**
 * What the Zoom button opens (spec `darwin-game-shell` 3.2, 3.3): a slider from the whole arena to 8 times, buttons
 * for a step each way, "Whole arena", and the magnifier switch. The arena itself also answers to + and -, 0 and M.
 */
export function ZoomPanel() {
  const { level, magnifier, tile } = useZoom();
  const on = magnifierOn(magnifier, tile);
  return (
    <div className="drawer-stack zoompanel">
      <div className="zoompanel__row">
        <button type="button" className="nb-button icon-button" aria-label="Zoom out" disabled={level <= MIN_ZOOM} onClick={() => zoomStore.step(-1)}>
          <MagnifyingGlassMinus size={26} weight="bold" aria-hidden="true" />
        </button>
        <input
          type="range"
          className="zoompanel__slider"
          aria-label="Zoom"
          aria-valuetext={level === 1 ? 'Whole arena' : `${level} times`}
          min={MIN_ZOOM}
          max={MAX_ZOOM}
          step={0.25}
          value={level}
          onChange={(event) => zoomStore.setLevel(Number(event.target.value))}
        />
        <button type="button" className="nb-button icon-button" aria-label="Zoom in" disabled={level >= MAX_ZOOM} onClick={() => zoomStore.step(1)}>
          <MagnifyingGlassPlus size={26} weight="bold" aria-hidden="true" />
        </button>
      </div>
      <p className="zoompanel__level">{level === 1 ? 'Whole arena' : `${level} times`}</p>
      <button type="button" className="nb-button" disabled={level === 1} onClick={() => zoomStore.reset()}>
        Whole arena
      </button>
      <label className="darwin__check">
        <input type="checkbox" checked={on} onChange={(event) => zoomStore.setMagnifier(event.target.checked ? 'on' : 'off')} /> Magnifier
      </label>
      <p className="darwin__hint">Drag the arena to move it. The magnifier follows your pointer, or a finger held down.</p>
      <p className="darwin__hint">Keys: + and - to zoom, 0 for the whole arena, M for the magnifier.</p>
    </div>
  );
}
