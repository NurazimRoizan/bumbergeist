import { getSticker, STICKER_TYPES } from '../core';
import type { StickerType } from '../core';

interface ToyboxProps {
  /** Disables every button (belt full, or a restart confirmation is open). */
  disabled: boolean;
  onAdd: (type: StickerType) => void;
  /** Called when a sticker is hovered, focused or pressed, to show its description. */
  onPreview: (type: StickerType) => void;
}

/** The palette: one button per sticker type. */
export function Toybox({ disabled, onAdd, onPreview }: ToyboxProps) {
  return (
    <div className="toybox" role="group" aria-label="Sticker toybox">
      {STICKER_TYPES.map((type) => {
        const sticker = getSticker(type);
        return (
          <button
            key={type}
            type="button"
            className="nb-button sticker-button"
            aria-label={`Add ${sticker.name}`}
            disabled={disabled}
            onClick={() => onAdd(type)}
            onPointerEnter={() => onPreview(type)}
            onPointerDown={() => onPreview(type)}
            onFocus={() => onPreview(type)}
          >
            <span className="sticker-button__icon" aria-hidden="true">
              {sticker.emoji}
            </span>
            <span className="sticker-button__name" aria-hidden="true">
              {sticker.name}
            </span>
          </button>
        );
      })}
    </div>
  );
}
