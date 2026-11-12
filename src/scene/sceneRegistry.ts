import { createContext, useContext } from 'react';
import type { Object3D } from 'three';

/**
 * Lets the effect player (a later task) find the 3D object of each board cell
 * so it can animate it imperatively with animejs, without React state.
 */
export interface SceneRegistry {
  /** Segment group per board cell (0..63). A group exists for every cell, visible or not. */
  readonly segments: Map<number, Object3D>;
  /** Ref-callback friendly: pass the object on mount and `null` on unmount. */
  registerSegment(index: number, object: Object3D | null): void;
}

export const createSceneRegistry = (): SceneRegistry => {
  const segments = new Map<number, Object3D>();
  return {
    segments,
    registerSegment(index, object) {
      if (object) segments.set(index, object);
      else segments.delete(index);
    },
  };
};

export const SceneRegistryContext = createContext<SceneRegistry | null>(null);

export const useSceneRegistry = (): SceneRegistry | null => useContext(SceneRegistryContext);
