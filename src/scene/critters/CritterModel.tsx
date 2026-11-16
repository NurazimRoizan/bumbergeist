import { SLEEP_SETTLE } from './critterSpec';
import type { ModelAssets } from './modelTypes';

/** Both eyes: open or closed (sleeping), and wider when the creature has spotted a target. Only `visible` and `scale` change, never the meshes. */
function Face({ face, sleepy, locked, hidden }: { face: ModelAssets['face']; sleepy: boolean; locked: boolean; hidden: boolean }) {
  const { spec } = face;
  return (
    <>
      {[-1, 1].map((side) => (
        <group key={side} position={[side * spec.eye.x, spec.eye.y, spec.eye.z]} rotation={[0, 0, side * spec.tilt]}>
          <mesh visible={!sleepy && !hidden} geometry={face.open} material={face.material} scale={locked ? 1.3 : 1} dispose={null} />
          <mesh visible={sleepy && !hidden} geometry={face.closed} material={face.material} dispose={null} />
        </group>
      ))}
    </>
  );
}

/**
 * One character role drawn from its shared, cached geometry. Nothing here is disposed on unmount: the geometries and
 * materials belong to the asset cache (`dispose={null}`).
 */
export function CritterModel({ model, sleepy, locked, shielded }: { model: ModelAssets; sleepy: boolean; locked: boolean; shielded: boolean }) {
  return (
    // The settle group sinks a hair when asleep. It is not animated by anime.js (idle and the theme swap move the
    // visual root above it), so a plain React prop is safe here.
    <group position={[0, sleepy ? -SLEEP_SETTLE : 0, 0]}>
      <mesh geometry={model.body.geometry} material={model.body.material} castShadow dispose={null} />
      <mesh geometry={model.details.geometry} material={model.details.material} castShadow dispose={null} />
      {model.accessory && <mesh geometry={model.accessory} material={model.details.material} visible={!shielded} castShadow dispose={null} />}
      {model.glow && <mesh geometry={model.glow.geometry} material={model.glow.material} dispose={null} />}
      <Face face={model.face} sleepy={sleepy} locked={locked} hidden={shielded && model.shield?.hidesEyes === true} />
      {model.shield && <mesh geometry={model.shield.geometry} material={model.shield.material} visible={shielded} castShadow dispose={null} />}
    </group>
  );
}

/** The themed joint toward the next cell: low and thin, rotated about y to point at it. */
export function CritterJoint({ model, dx, dz }: { model: ModelAssets; dx: number; dz: number }) {
  return <mesh geometry={model.joint.geometry} material={model.joint.material} rotation={[0, Math.atan2(-dz, dx), 0]} castShadow dispose={null} />;
}