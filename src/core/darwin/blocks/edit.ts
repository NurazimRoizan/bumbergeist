import type { Block, Brain } from './types';

/**
 * Pure edits of a brain for the workshop (requirement 2.1). Each returns a new brain; an unknown id returns the
 * brain unchanged. A "list" is the brain's top level (`parent` null) or the `then` list of an If.
 */

export type Parent = string | null;

const mapLists = (blocks: readonly Block[], parent: Parent, own: Parent, change: (list: readonly Block[]) => Block[]): Block[] => {
  const list = parent === own ? change(blocks) : [...blocks];
  return list.map((block) => (block.kind === 'if' ? { ...block, then: mapLists(block.then, parent, block.id, change) } : block));
};

const editList = (brain: Brain, parent: Parent, change: (list: readonly Block[]) => Block[]): Brain => ({
  ...brain,
  steps: mapLists(brain.steps, parent, null, change),
});

export interface Place {
  readonly parent: Parent;
  readonly index: number;
}

/** Where a block sits, or null. */
export const findPlace = (brain: Brain, id: string): Place | null => {
  const search = (blocks: readonly Block[], parent: Parent): Place | null => {
    for (let index = 0; index < blocks.length; index += 1) {
      const block = blocks[index];
      if (block.id === id) return { parent, index };
      if (block.kind === 'if') {
        const found = search(block.then, block.id);
        if (found !== null) return found;
      }
    }
    return null;
  };
  return search(brain.steps, null);
};

export const findBlock = (brain: Brain, id: string): Block | null => {
  const search = (blocks: readonly Block[]): Block | null => {
    for (const block of blocks) {
      if (block.id === id) return block;
      if (block.kind === 'if') {
        const found = search(block.then);
        if (found !== null) return found;
      }
    }
    return null;
  };
  return search(brain.steps);
};

/** Inserts a block in a list (at the end when `index` is past it). */
export const insertBlock = (brain: Brain, parent: Parent, index: number, block: Block): Brain =>
  editList(brain, parent, (list) => {
    const at = Math.max(0, Math.min(index, list.length));
    return [...list.slice(0, at), block, ...list.slice(at)];
  });

export const removeBlock = (brain: Brain, id: string): Brain => {
  const place = findPlace(brain, id);
  return place === null ? brain : editList(brain, place.parent, (list) => list.filter((block) => block.id !== id));
};

/**
 * Moves a block one step up or down. At the end of an If's list it steps out of the If; next to an If it stays in
 * its own list (going into an If is done with "Add block here" or drag), so the buttons never jump far.
 */
export const moveBlock = (brain: Brain, id: string, direction: -1 | 1): Brain => {
  const place = findPlace(brain, id);
  const block = findBlock(brain, id);
  if (place === null || block === null) return brain;
  const siblingsOf = (parent: Parent): readonly Block[] => {
    if (parent === null) return brain.steps;
    const owner = findBlock(brain, parent);
    return owner !== null && owner.kind === 'if' ? owner.then : [];
  };
  const siblings = siblingsOf(place.parent);
  const target = place.index + direction;
  if (target >= 0 && target < siblings.length) {
    return editList(brain, place.parent, (list) => {
      const next = [...list];
      [next[place.index], next[target]] = [next[target], next[place.index]];
      return next;
    });
  }
  // Step out of the If, just before or after it.
  if (place.parent === null) return brain;
  const outer = findPlace(brain, place.parent);
  if (outer === null) return brain;
  const without = removeBlock(brain, id);
  return insertBlock(without, outer.parent, direction === -1 ? outer.index : outer.index + 1, block);
};

/** Moves a block to another place (drag and drop). A block cannot go inside itself. */
export const moveBlockTo = (brain: Brain, id: string, parent: Parent, index: number): Brain => {
  const block = findBlock(brain, id);
  if (block === null) return brain;
  if (parent !== null && (parent === id || (block.kind === 'if' && findBlock({ ...brain, steps: block.then }, parent) !== null))) return brain;
  const place = findPlace(brain, id);
  // Removing the block first shifts later indexes of its own list by one.
  const adjusted = place !== null && place.parent === parent && place.index < index ? index - 1 : index;
  return insertBlock(removeBlock(brain, id), parent, adjusted, block);
};

/** Replaces a block with a changed copy (knobs). The id and kind must stay the same. */
export const replaceBlock = (brain: Brain, next: Block): Brain => {
  const current = findBlock(brain, next.id);
  if (current === null || current.kind !== next.kind) return brain;
  const change = (blocks: readonly Block[]): Block[] =>
    blocks.map((block) => {
      if (block.id === next.id) return next.kind === 'if' && block.kind === 'if' ? { ...next, then: block.then } : next;
      return block.kind === 'if' ? { ...block, then: change(block.then) } : block;
    });
  return { ...brain, steps: change(brain.steps) };
};

/** A text version of the brain for screen readers and export (requirement 7.3). */
export const brainOutline = (brain: Brain, sentence: (block: Block) => string): string[] => {
  const lines: string[] = [];
  const walk = (blocks: readonly Block[], prefix: string): void => {
    blocks.forEach((block, index) => {
      const number = `${prefix}${index + 1}`;
      lines.push(`Step ${number}: ${sentence(block)}`);
      if (block.kind === 'if') walk(block.then, `${number}.`);
    });
  };
  walk(brain.steps, '');
  return lines;
};
