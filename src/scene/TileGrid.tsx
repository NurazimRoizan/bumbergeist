import { RoundedBox } from '@react-three/drei';
import { animate } from 'animejs';
import type { JSAnimation } from 'animejs';
import { memo, useEffect, useRef } from 'react';
import { Color } from 'three';
import type { Mesh, MeshStandardMaterial } from 'three';
import { BONK_RANGE, torusDistance } from '../core';
import { useEditorStore } from '../store/editorStore';
import { getPalette, useThemeStore } from '../store/themeStore';
import { useGameStore } from '../store/useGameStore';
import { THEMES } from '../ui/theme/themes';
import type { ThemeId } from '../ui/theme/themes';
import { BOARD_HALF_EXTENT, cellToWorld } from './boardLayout';
import { disposeTileTextures, getTileTexture } from './stage/tileTextures';
import { tileColor } from './stage/tileColors';

const TILE_SIZE = 0.94;
const TILE_THICKNESS = 0.2;
/** How long the tiles take to fade to the new theme's colors. */
const TILE_RETINT_MS = 350;
const INDICES = Array.from({ length: 64 }, (_, i) => i);
/** A touch or click that moved more than this many pixels is a drag, not a tap. */
const TAP_MAX_MOVE_PX = 10;
const NO_ROOM_MESSAGE = 'Not enough room there!';

const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * In the Custom Sandbox, before the first turn, the tiles within Bonk reach of the edit
 * target's head are tinted in its color, so the player can see where it could hit from.
 * Returns the head cell and species to tint around, or null when there is nothing to show.
 */
const reachSource = (): { head: number; species: 'PLAYER' | 'ENEMY' } | null => {
  const { opponentId, sim, editTarget } = useGameStore.getState();
  if (opponentId !== 'CUSTOM' || sim.turnNumber !== 0) return null;
  const head = sim.critters[editTarget === 'PLAYER' ? 'P-0' : 'E-0']?.bodyCells[0];
  return head === undefined ? null : { head, species: editTarget };
};

/**
 * The 64 floor tiles. In the Custom Sandbox, before the match starts, tapping a tile
 * makes it the edit target's start cell (the store ignores the tap everywhere else).
 * Tile colors change through material refs outside React's render path, and the tap
 * handler reads the store on demand, so the tiles never re-render.
 */
function TileGridImpl() {
  const materials = useRef<(MeshStandardMaterial | null)[]>([]);
  const tiles = useRef<(Mesh | null)[]>([]);
  const grout = useRef<MeshStandardMaterial | null>(null);
  const running = useRef<JSAnimation[]>([]);

  // Tap feedback is animated on the mesh itself (never through React props), so re-renders can't snap it back.
  const feedback = (index: number, accepted: boolean): void => {
    const mesh = tiles.current[index];
    if (!mesh || prefersReducedMotion()) return;
    if (accepted) {
      running.current.push(animate(mesh.scale, { x: [1, 1.14, 1], z: [1, 1.14, 1], duration: 240, ease: 'outQuad' }));
      return;
    }
    const baseX = cellToWorld(index)[0];
    running.current.push(
      animate(mesh.position, { x: [baseX, baseX - 0.09, baseX + 0.09, baseX - 0.05, baseX], duration: 260, ease: 'outQuad' }),
    );
  };

  /** A tile tap in the sandbox: place the start cell, or explain why it did not fit. Elsewhere it is ignored. */
  const onTileTap = (index: number): void => {
    const store = useGameStore.getState();
    const inSandbox = store.opponentId === 'CUSTOM' && store.sim.turnNumber === 0;
    const placed = store.placeStart(index);
    if (!inSandbox) return;
    feedback(index, placed);
    if (!placed) useEditorStore.getState().showNotice(NO_ROOM_MESSAGE);
  };

  useEffect(() => {
    const animations = running.current;
    return () => animations.forEach((a) => a.pause());
  }, []);

  useEffect(() => {
    let lastKey = '';
    let tween: JSAnimation | null = null;
    const from = Array.from({ length: 64 }, () => new Color());
    const to = Array.from({ length: 64 }, () => new Color());
    const groutFrom = new Color();
    const groutTo = new Color();
    const stop = (): void => {
      tween?.cancel();
      tween = null;
    };
    const setShared = (themeId: ThemeId): void => {
      const { tiles: look } = THEMES[themeId].scene;
      const map = getTileTexture(look.texture);
      materials.current.forEach((material) => {
        if (!material) return;
        material.map = map;
        material.roughness = look.roughness;
        material.needsUpdate = true;
      });
    };
    const paint = (animated: boolean): void => {
      const themeId = useThemeStore.getState().themeId;
      const source = reachSource();
      const key = `${themeId}|${source === null ? '' : `${source.species}:${source.head}`}`;
      if (key === lastKey) return;
      const themeChanged = lastKey.split('|')[0] !== themeId;
      lastKey = key;
      const { palette } = THEMES[themeId];
      materials.current.forEach((material, index) => {
        if (!material) return;
        const inReach = source !== null && torusDistance(source.head, index) <= BONK_RANGE;
        from[index].copy(material.color);
        to[index].set(tileColor(palette, index, source !== null && inReach ? source.species : null));
      });
      if (grout.current) {
        groutFrom.copy(grout.current.color);
        groutTo.set(palette.grout);
      }
      stop();
      if (themeChanged) setShared(themeId);
      const write = (t: number): void => {
        grout.current?.color.lerpColors(groutFrom, groutTo, t);
        materials.current.forEach((material, index) => {
          if (material) material.color.lerpColors(from[index], to[index], t);
        });
      };
      if (!themeChanged || !animated || prefersReducedMotion()) {
        write(1);
        return;
      }
      const progress = { t: 0 };
      tween = animate(progress, {
        t: 1,
        duration: TILE_RETINT_MS,
        ease: 'inOutSine',
        onUpdate: () => write(progress.t),
        onComplete: () => write(1),
      });
    };
    paint(false);
    // Game changes (the sandbox reach tint) repaint at once. A theme change fades the colors, outside React's render path.
    // TEMPORARY: themed-scene-fx task 6.2 (ThemeTransition) replaces this theme subscription and drives the retint from
    // its shared progress object, so it stays in step with the stage.
    const unsubscribeGame = useGameStore.subscribe(() => paint(false));
    const unsubscribeTheme = useThemeStore.subscribe(() => paint(true));
    return () => {
      unsubscribeGame();
      unsubscribeTheme();
      stop();
      disposeTileTextures();
    };
  }, []);

  return (
    <group>
      {/* The grout: a slab just under the tiles, seen through the gaps between them. */}
      <mesh position={[0, -0.15, 0]} receiveShadow>
        <boxGeometry args={[BOARD_HALF_EXTENT * 2, 0.1, BOARD_HALF_EXTENT * 2]} />
        <meshStandardMaterial ref={grout} color={getPalette().grout} roughness={0.9} metalness={0} />
      </mesh>
      {INDICES.map((index) => {
        const [x, , z] = cellToWorld(index);
        return (
          <RoundedBox
            key={index}
            args={[TILE_SIZE, TILE_THICKNESS, TILE_SIZE]}
            radius={0.05}
            smoothness={3}
            position={[x, -TILE_THICKNESS / 2, z]}
            receiveShadow
            ref={(mesh: Mesh | null) => {
              tiles.current[index] = mesh;
            }}
            onClick={(event) => {
              event.stopPropagation();
              if (event.delta > TAP_MAX_MOVE_PX) return; // a drag, not a tap
              onTileTap(index);
            }}
          >
            <meshStandardMaterial
              ref={(material: MeshStandardMaterial | null) => {
                materials.current[index] = material;
              }}
              color={tileColor(getPalette(), index, null)}
              roughness={0.8}
              metalness={0}
            />
          </RoundedBox>
        );
      })}
    </group>
  );
}

export const TileGrid = memo(TileGridImpl);
