import { LockSimple, Star } from '@phosphor-icons/react';
import type { Stars } from '../../campaign/stars';
import type { MapNode } from './mapLayout';
import { nodeLabel } from './nodeLabel';
import type { NodeState } from './nodeLabel';

interface LevelNodeProps {
  node: MapNode;
  state: NodeState;
  stars: Stars;
  onSelect: (id: string) => void;
}

/** One level on the map: a round button with its number (or a lock) and up to three stars under it. */
export function LevelNode({ node, state, stars, onSelect }: LevelNodeProps) {
  return (
    <button
      type="button"
      className={`nb-button level-node level-node--${state}`}
      style={{ left: node.x - node.size / 2, top: node.y - node.size / 2, width: node.size, height: node.size }}
      aria-label={nodeLabel(node.number, state, stars)}
      aria-haspopup="dialog"
      data-level={node.id}
      onClick={() => onSelect(node.id)}
    >
      {state === 'current' && <span className="level-node__halo" aria-hidden="true" />}
      {state === 'locked' ? (
        <LockSimple size={26} weight="bold" aria-hidden="true" />
      ) : (
        <span className="level-node__number" aria-hidden="true">
          {node.number}
        </span>
      )}
      {state !== 'locked' && (
        <span className="level-node__stars" aria-hidden="true">
          {[1, 2, 3].map((n) => (
            <Star key={n} size={16} weight={n <= stars ? 'fill' : 'bold'} className={n <= stars ? 'level-node__star--on' : 'level-node__star--off'} />
          ))}
        </span>
      )}
    </button>
  );
}
