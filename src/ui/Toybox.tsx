import { STICKER_TYPES } from '../core';
import type { StickerType } from '../core';
import type { AvailabilityMap, StickerAvailability } from '../campaign/availability';
import { StickerCard } from './StickerCard';

interface ToyboxProps {
  /** The belt is full. Cards stay tappable so they can explain why nothing was added. */
  full: boolean;
  /** Which stickers can be used here (a campaign level limits them, D91); all of them when absent. */
  availability?: AvailabilityMap;
  onAdd: (type: StickerType) => void;
  /** Shows a sticker's description (focus or long-press). */
  onPreview: (type: StickerType) => void;
  /** A tap on a locked or undiscovered card. */
  onLocked?: (type: StickerType, availability: Exclude<StickerAvailability, 'usable'>) => void;
}

/** The palette: one big card per sticker type. Always visible. */
export function Toybox({ full, availability, onAdd, onPreview, onLocked }: ToyboxProps) {
  return (
    <div className="toybox" role="group" aria-label="Sticker toybox" data-keep-clear="">
      {STICKER_TYPES.map((type) => (
        <StickerCard
          key={type}
          type={type}
          full={full}
          availability={availability?.[type]}
          onAdd={onAdd}
          onPreview={onPreview}
          onLocked={onLocked}
        />
      ))}
    </div>
  );
}
