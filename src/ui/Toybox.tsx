import { STICKER_TYPES } from '../core';
import type { StickerType } from '../core';
import { StickerCard } from './StickerCard';

interface ToyboxProps {
  /** The belt is full. Cards stay tappable so they can explain why nothing was added. */
  full: boolean;
  onAdd: (type: StickerType) => void;
  /** Shows a sticker's description (focus or long-press). */
  onPreview: (type: StickerType) => void;
}

/** The palette: one big card per sticker type. Always visible. */
export function Toybox({ full, onAdd, onPreview }: ToyboxProps) {
  return (
    <div className="toybox" role="group" aria-label="Sticker toybox" data-keep-clear="">
      {STICKER_TYPES.map((type) => (
        <StickerCard key={type} type={type} full={full} onAdd={onAdd} onPreview={onPreview} />
      ))}
    </div>
  );
}
