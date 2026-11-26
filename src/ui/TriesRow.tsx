import { MagnifyingGlass, Minus, Plus } from '@phosphor-icons/react';
import { MAX_PEEK_PATIENCE, MIN_PEEK_PATIENCE } from '../core';

interface TriesRowProps {
  /** The tries now (1 to 16): the slot's own, or the Critter's default when it has none. */
  tries: number;
  /** The sticker's name, used in the accessible names ("Frog Peek"). */
  name: string;
  onChange: (tries: number) => void;
}

/**
 * The "tries" row in the popup of a peek sticker (per-sticker-patience requirement 3.1): a magnifier, minus, the number
 * and plus. It has no store, so it can be tested on its own; the Dock owns the edit. It looks like the old Critter-wide
 * stepper. The buttons use aria-disabled (not `disabled`) at the ends, so they stay focusable and say why.
 */
export function TriesRow({ tries, name, onChange }: TriesRowProps) {
  return (
    <div className="sandbox__stepper tries-row" role="group" aria-label={`${name} tries`}>
      <MagnifyingGlass className="tries-row__icon" size={24} weight="bold" aria-hidden="true" />
      <button
        type="button"
        className="nb-button icon-button"
        aria-label={`${name} tries ${tries}, give up sooner`}
        title="Give up sooner"
        aria-disabled={tries <= MIN_PEEK_PATIENCE}
        onClick={() => {
          if (tries > MIN_PEEK_PATIENCE) onChange(tries - 1);
        }}
      >
        <Minus size={24} weight="bold" aria-hidden="true" />
      </button>
      <span className="sandbox__label tries-row__value">
        {tries} {tries === 1 ? 'try' : 'tries'}
      </span>
      <button
        type="button"
        className="nb-button icon-button"
        aria-label={`${name} tries ${tries}, search longer`}
        title="Search longer"
        aria-disabled={tries >= MAX_PEEK_PATIENCE}
        onClick={() => {
          if (tries < MAX_PEEK_PATIENCE) onChange(tries + 1);
        }}
      >
        <Plus size={24} weight="bold" aria-hidden="true" />
      </button>
    </div>
  );
}
