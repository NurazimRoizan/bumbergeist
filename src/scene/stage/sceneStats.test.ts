import { describe, expect, it } from 'vitest';
import { BoxGeometry, Group, InstancedMesh, Mesh, MeshBasicMaterial, Scene, Sprite } from 'three';
import { collectSceneStats, sumStats } from './sceneStats';

const box = (): Mesh => new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial());

describe('collectSceneStats', () => {
  it('counts one call and the triangles of a mesh', () => {
    const scene = new Scene();
    scene.add(box());
    expect(collectSceneStats(scene)).toEqual({ other: { calls: 1, triangles: 12 } });
  });

  it('multiplies by the instance count', () => {
    const scene = new Scene();
    scene.add(new InstancedMesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial(), 10));
    expect(collectSceneStats(scene).other).toEqual({ calls: 1, triangles: 120 });
  });

  it('counts a sprite as two triangles', () => {
    const scene = new Scene();
    scene.add(new Sprite());
    expect(collectSceneStats(scene).other).toEqual({ calls: 1, triangles: 2 });
  });

  it('groups by the nearest stats: group and ignores hidden objects', () => {
    const scene = new Scene();
    const props = new Group();
    props.name = 'stats:props';
    props.add(box(), box());
    const hidden = new Group();
    hidden.name = 'stats:frame';
    hidden.visible = false;
    hidden.add(box());
    const nested = new Group();
    props.add(nested);
    nested.add(box());
    scene.add(props, hidden);
    const report = collectSceneStats(scene);
    expect(report.props).toEqual({ calls: 3, triangles: 36 });
    expect(report.frame).toBeUndefined();
  });

  it('sums everything except the excluded parts', () => {
    const report = { tiles: { calls: 2, triangles: 20 }, critters: { calls: 5, triangles: 500 } };
    expect(sumStats(report)).toEqual({ calls: 7, triangles: 520 });
    expect(sumStats(report, ['critters'])).toEqual({ calls: 2, triangles: 20 });
  });
});
