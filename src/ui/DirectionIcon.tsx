import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from '@phosphor-icons/react';
import type { Direction } from '../core';

interface DirectionIconProps {
  direction: Direction;
  size?: number;
}

/** An arrow icon for a direction. Decorative: the button or badge that holds it carries the name. */
export function DirectionIcon({ direction, size = 28 }: DirectionIconProps) {
  const props = { size, weight: 'bold', 'aria-hidden': true } as const;
  switch (direction) {
    case 'UP':
      return <ArrowUp {...props} />;
    case 'RIGHT':
      return <ArrowRight {...props} />;
    case 'DOWN':
      return <ArrowDown {...props} />;
    case 'LEFT':
      return <ArrowLeft {...props} />;
  }
}
