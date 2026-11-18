import { Color, SRGBColorSpace } from 'three';
import type { AmbientLight, DirectionalLight, Fog, HemisphereLight } from 'three';
import { DEFAULT_THEME_ID, THEMES } from '../../ui/theme/themes';
import type { ThemeId } from '../../ui/theme/themes';
import { hexToRgb, lerp, lerpRgb, lerpVec3 } from './stageTween';
import type { Rgb } from './stageTween';

/** How long the lights and fog take to change theme (requirement 2.5). */
export const STAGE_TWEEN_MS = 350;

/** The Three.js objects the stage drives. All of them live for as long as the canvas does. */
export interface StageObjects {
  readonly ambient: AmbientLight;
  readonly hemisphere: HemisphereLight;
  readonly key: DirectionalLight;
  readonly rim: DirectionalLight;
  readonly fog: Fog;
}

/** Everything the stage animates, as plain numbers (sRGB channels 0..255). */
interface Snapshot {
  readonly ambientColor: Rgb;
  readonly skyColor: Rgb;
  readonly groundColor: Rgb;
  readonly keyColor: Rgb;
  readonly rimColor: Rgb;
  readonly fogColor: Rgb;
  ambient: number;
  hemisphere: number;
  key: number;
  rim: number;
  fogNear: number;
  fogFar: number;
  readonly keyPosition: [number, number, number];
  readonly rimPosition: [number, number, number];
}

const newRgb = (): Rgb => ({ r: 0, g: 0, b: 0 });

const newSnapshot = (): Snapshot => ({
  ambientColor: newRgb(),
  skyColor: newRgb(),
  groundColor: newRgb(),
  keyColor: newRgb(),
  rimColor: newRgb(),
  fogColor: newRgb(),
  ambient: 0,
  hemisphere: 0,
  key: 0,
  rim: 0,
  fogNear: 1,
  fogFar: 2,
  keyPosition: [0, 0, 0],
  rimPosition: [0, 0, 0],
});

const copyRgb = (from: Rgb, to: Rgb): void => {
  to.r = from.r;
  to.g = from.g;
  to.b = from.b;
};

const copyVec = (from: readonly [number, number, number], to: [number, number, number]): void => {
  to[0] = from[0];
  to[1] = from[1];
  to[2] = from[2];
};

// Module-level temporaries: the tween callback allocates nothing.
const tmpRgb = newRgb();
const tmpColor = new Color();
const tmpVec: [number, number, number] = [0, 0, 0];

const readColor = (color: Color, out: Rgb): void => {
  color.getRGB(tmpColor, SRGBColorSpace);
  out.r = tmpColor.r * 255;
  out.g = tmpColor.g * 255;
  out.b = tmpColor.b * 255;
};

const writeColor = (target: Color, rgb: Rgb): void => {
  target.setRGB(rgb.r / 255, rgb.g / 255, rgb.b / 255, SRGBColorSpace);
};

/**
 * What the stage should look like in a theme, from its scene config and palette. scale is the player's light level
 * (home-and-settings requirement 9): it multiplies the ambient and hemisphere intensities (the fill light) and nothing
 * else (D56). It is part of the target, so every egin, pply and snapTo includes it. At 1 the numbers are exactly
 * the scene config's.
 */
const fillTarget = (themeId: ThemeId, current: Snapshot, out: Snapshot, scale: number): void => {
  const { scene, palette } = THEMES[themeId];
  const { lights, fog } = scene;
  hexToRgb(lights.ambient.color, out.ambientColor);
  hexToRgb(lights.hemisphere.sky, out.skyColor);
  hexToRgb(lights.hemisphere.ground, out.groundColor);
  hexToRgb(lights.key.color, out.keyColor);
  hexToRgb(palette.sceneFog, out.fogColor);
  out.ambient = lights.ambient.intensity * scale;
  out.hemisphere = lights.hemisphere.intensity * scale;
  out.key = lights.key.intensity;
  out.fogNear = fog.near;
  out.fogFar = fog.far;
  copyVec(lights.key.position, out.keyPosition);
  if (lights.rim) {
    hexToRgb(lights.rim.color, out.rimColor);
    out.rim = lights.rim.intensity;
    copyVec(lights.rim.position, out.rimPosition);
  } else {
    // No rim light in this theme: it stays where it is and fades to nothing, so it never has to be added or removed.
    copyRgb(current.rimColor, out.rimColor);
    out.rim = 0;
    copyVec(current.rimPosition, out.rimPosition);
  }
};

/**
 * Drives the stage lights and fog between two themes by ref (themed-scene-fx design section 3). The caller owns the
 * progress value: `begin(theme)` remembers where everything is now and where it should end up, `apply(t)` writes the
 * blend (t from 0 to 1) to the Three.js objects, and `snapTo(theme)` jumps. Because `begin` starts from the current
 * values, an interrupted tween continues smoothly. `apply` allocates nothing.
 */
export interface StageController {
  begin(themeId: ThemeId): void;
  apply(t: number): void;
  snapTo(themeId: ThemeId): void;
  /**
   * Sets the light level's factor for the fill light (ambient and hemisphere). It only stores the number and, while a
   * blend is running, moves that blend's target to 	heme value x scale, so the running blend ends in the right place.
   * To show the change, the caller then runs egin(currentTheme()) and pply(t) like a theme change, or snapTo.
   */
  setLightScale(scale: number): void;
  getLightScale(): number;
  /** The theme the lights are at or heading to. */
  currentTheme(): ThemeId;
  /** True from egin until pply(1): a blend is running. */
  isBlending(): boolean;
  /** Increases at every egin, so a blend can tell that another one has taken over. */
  epoch(): number;
}

export const createStageController = (objects: StageObjects, initialTheme: ThemeId = DEFAULT_THEME_ID): StageController => {
  const from = newSnapshot();
  const to = newSnapshot();
  let theme: ThemeId = initialTheme;
  let scale = 1;
  let blending = false;
  let epoch = 0;

  const capture = (out: Snapshot): void => {
    readColor(objects.ambient.color, out.ambientColor);
    readColor(objects.hemisphere.color, out.skyColor);
    readColor(objects.hemisphere.groundColor, out.groundColor);
    readColor(objects.key.color, out.keyColor);
    readColor(objects.rim.color, out.rimColor);
    readColor(objects.fog.color, out.fogColor);
    out.ambient = objects.ambient.intensity;
    out.hemisphere = objects.hemisphere.intensity;
    out.key = objects.key.intensity;
    out.rim = objects.rim.intensity;
    out.fogNear = objects.fog.near;
    out.fogFar = objects.fog.far;
    copyVec([objects.key.position.x, objects.key.position.y, objects.key.position.z], out.keyPosition);
    copyVec([objects.rim.position.x, objects.rim.position.y, objects.rim.position.z], out.rimPosition);
  };

  const blend = (a: Rgb, b: Rgb, t: number, write: (rgb: Rgb) => void): void => {
    write(lerpRgb(a, b, t, tmpRgb));
  };

  const apply = (t: number): void => {
    blending = t < 1;
    blend(from.ambientColor, to.ambientColor, t, (c) => writeColor(objects.ambient.color, c));
    blend(from.skyColor, to.skyColor, t, (c) => writeColor(objects.hemisphere.color, c));
    blend(from.groundColor, to.groundColor, t, (c) => writeColor(objects.hemisphere.groundColor, c));
    blend(from.keyColor, to.keyColor, t, (c) => writeColor(objects.key.color, c));
    blend(from.rimColor, to.rimColor, t, (c) => writeColor(objects.rim.color, c));
    blend(from.fogColor, to.fogColor, t, (c) => writeColor(objects.fog.color, c));
    objects.ambient.intensity = lerp(from.ambient, to.ambient, t);
    objects.hemisphere.intensity = lerp(from.hemisphere, to.hemisphere, t);
    objects.key.intensity = lerp(from.key, to.key, t);
    objects.rim.intensity = lerp(from.rim, to.rim, t);
    objects.fog.near = lerp(from.fogNear, to.fogNear, t);
    objects.fog.far = lerp(from.fogFar, to.fogFar, t);
    lerpVec3(from.keyPosition, to.keyPosition, t, tmpVec);
    objects.key.position.set(tmpVec[0], tmpVec[1], tmpVec[2]);
    lerpVec3(from.rimPosition, to.rimPosition, t, tmpVec);
    objects.rim.position.set(tmpVec[0], tmpVec[1], tmpVec[2]);
  };

  const begin = (themeId: ThemeId): void => {
    epoch += 1;
    theme = themeId;
    blending = true;
    capture(from);
    fillTarget(themeId, from, to, scale);
  };

  return {
    begin,
    apply,
    snapTo(themeId) {
      begin(themeId);
      apply(1);
    },
    setLightScale(next) {
      if (!Number.isFinite(next) || next <= 0) return;
      scale = next;
      if (blending) {
        const { lights } = THEMES[theme].scene;
        to.ambient = lights.ambient.intensity * scale;
        to.hemisphere = lights.hemisphere.intensity * scale;
      }
    },
    getLightScale: () => scale,
    currentTheme: () => theme,
    isBlending: () => blending,
    epoch: () => epoch,
  };
};
