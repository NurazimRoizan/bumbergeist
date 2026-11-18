import { useEffect, useRef, useState } from 'react';
import type { AmbientLight, DirectionalLight, Fog, HemisphereLight } from 'three';
import { LIGHT_LEVEL_SCALE } from '../../store/lightLevel';
import { useSettingsStore } from '../../store/settingsStore';
import { useThemeStore } from '../../store/themeStore';
import { THEMES } from '../../ui/theme/themes';
import { createLightLevelDriver } from './lightLevelDriver';
import { setStageController } from './stageBridge';
import { createStageController } from './stageController';

/**
 * Lights and fog for the active theme (themed-scene-fx design section 3). There is no Three.js background: the canvas is
 * transparent and the CSS ArenaBackdrop is the sky (decision D12). The JSX values are only the first-frame values; every
 * later change is written to the light and fog objects by ref, so this component never re-renders.
 *
 * Tone mapping and color space are left at R3F's defaults in both themes (requirement 2.7).
 */
export function ThemedStage() {
  // Read once: the initial theme only. Later changes go through the controller, never through props.
  const [initial] = useState(() => {
    const theme = THEMES[useThemeStore.getState().themeId];
    return { scene: theme.scene, fog: theme.palette.sceneFog };
  });
  const { lights } = initial.scene;

  const ambient = useRef<AmbientLight>(null);
  const hemisphere = useRef<HemisphereLight>(null);
  const key = useRef<DirectionalLight>(null);
  const rim = useRef<DirectionalLight>(null);
  const fog = useRef<Fog>(null);

  useEffect(() => {
    if (!ambient.current || !hemisphere.current || !key.current || !rim.current || !fog.current) return undefined;
    const controller = createStageController(
      {
        ambient: ambient.current,
        hemisphere: hemisphere.current,
        key: key.current,
        rim: rim.current,
        fog: fog.current,
      },
      useThemeStore.getState().themeId,
    );
    setStageController(controller);

    // The player's light level (requirement 9): the saved one is applied as soon as the controller exists, so the
    // board never shows Normal for a moment first; later changes blend. Both write to the lights by ref.
    const driver = createLightLevelDriver(controller);
    const reducedMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const saved = useSettingsStore.getState().lightLevel;
    if (LIGHT_LEVEL_SCALE[saved] !== 1) driver.set(saved, false);
    const stopWatching = useSettingsStore.subscribe(
      (s) => s.lightLevel,
      (level) => driver.set(level, !reducedMotion()),
    );

    return () => {
      stopWatching();
      driver.dispose();
      setStageController(null, controller);
    };
  }, []);

  return (
    <>
      <fog ref={fog} attach="fog" args={[initial.fog, initial.scene.fog.near, initial.scene.fog.far]} />
      <ambientLight ref={ambient} color={lights.ambient.color} intensity={lights.ambient.intensity} />
      <hemisphereLight
        ref={hemisphere}
        color={lights.hemisphere.sky}
        groundColor={lights.hemisphere.ground}
        intensity={lights.hemisphere.intensity}
      />
      <directionalLight
        ref={key}
        color={lights.key.color}
        intensity={lights.key.intensity}
        position={lights.key.position}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-6}
        shadow-camera-right={6}
        shadow-camera-top={6}
        shadow-camera-bottom={-6}
      />
      {/* Always present, so the rim never has to be added or removed: it fades to 0 in light mode. Casts no shadow. */}
      <directionalLight
        ref={rim}
        color={lights.rim?.color ?? '#FFFFFF'}
        intensity={lights.rim?.intensity ?? 0}
        position={lights.rim?.position ?? [5, 3, -3]}
      />
    </>
  );
}
