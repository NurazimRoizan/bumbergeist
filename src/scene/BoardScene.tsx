import { useMemo } from 'react';
import { CritterLayer } from './CritterLayer';
import { EffectPlayer } from './EffectPlayer';
import { createSceneRegistry, SceneRegistryContext } from './sceneRegistry';
import { AmbientParticles } from './stage/AmbientParticles';
import { BoardFrame } from './stage/BoardFrame';
import { Props } from './stage/Props';
import { ThemeTransition } from './ThemeTransition';
import { TileGrid } from './TileGrid';

/** The 8x8 floor plus the Critters standing on it. */
export function BoardScene() {
  const registry = useMemo(() => createSceneRegistry(), []);
  return (
    <SceneRegistryContext.Provider value={registry}>
      <group name="stats:tiles">
        <TileGrid />
      </group>
      <group name="stats:frame">
        <BoardFrame />
      </group>
      <group name="stats:props">
        <Props />
      </group>
      <group name="stats:particles">
        <AmbientParticles />
      </group>
      <group name="stats:critters">
        <CritterLayer />
      </group>
      <group name="stats:effects">
        <EffectPlayer />
      </group>
      <ThemeTransition />
    </SceneRegistryContext.Provider>
  );
}
