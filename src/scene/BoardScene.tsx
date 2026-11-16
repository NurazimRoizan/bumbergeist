import { useMemo } from 'react';
import { CritterLayer } from './CritterLayer';
import { EffectPlayer } from './EffectPlayer';
import { createSceneRegistry, SceneRegistryContext } from './sceneRegistry';
import { BoardFrame } from './stage/BoardFrame';
import { TileGrid } from './TileGrid';

/** The 8x8 floor plus the Critters standing on it. */
export function BoardScene() {
  const registry = useMemo(() => createSceneRegistry(), []);
  return (
    <SceneRegistryContext.Provider value={registry}>
      <TileGrid />
      <BoardFrame />
      <CritterLayer />
      <EffectPlayer />
    </SceneRegistryContext.Provider>
  );
}
