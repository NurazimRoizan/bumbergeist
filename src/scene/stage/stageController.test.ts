import { AmbientLight, DirectionalLight, Fog, HemisphereLight } from 'three';
import { describe, expect, it } from 'vitest';
import { LIGHT_LEVEL_SCALE } from '../../store/lightLevel';
import { THEMES } from '../../ui/theme/themes';
import type { ThemeId } from '../../ui/theme/themes';
import { createLightLevelDriver } from './lightLevelDriver';
import type { TweenRunner } from './lightLevelDriver';
import { createStageController } from './stageController';

/** A set of real Three.js lights, set to a theme's numbers the way ThemedStage's JSX does. */
function makeStage(themeId: ThemeId) {
  const { lights, fog } = THEMES[themeId].scene;
  const palette = THEMES[themeId].palette;
  const ambient = new AmbientLight(lights.ambient.color, lights.ambient.intensity);
  const hemisphere = new HemisphereLight(lights.hemisphere.sky, lights.hemisphere.ground, lights.hemisphere.intensity);
  const key = new DirectionalLight(lights.key.color, lights.key.intensity);
  key.position.set(...lights.key.position);
  const rim = new DirectionalLight(lights.rim?.color ?? '#FFFFFF', lights.rim?.intensity ?? 0);
  rim.position.set(...(lights.rim?.position ?? [5, 3, -3]));
  const fogObject = new Fog(palette.sceneFog, fog.near, fog.far);
  const objects = { ambient, hemisphere, key, rim, fog: fogObject };
  return { objects, controller: createStageController(objects, themeId) };
}

const numbers = (o: ReturnType<typeof makeStage>['objects']) => ({
  ambient: o.ambient.intensity,
  hemisphere: o.hemisphere.intensity,
  key: o.key.intensity,
  rim: o.rim.intensity,
  fogNear: o.fog.near,
  fogFar: o.fog.far,
});

/** A tween the test steps by hand. */
function manualTween() {
  let update: ((t: number) => void) | null = null;
  let cancelled = 0;
  const run: TweenRunner = (_ms, onUpdate) => {
    update = onUpdate;
    return () => {
      cancelled += 1;
      update = null;
    };
  };
  return {
    run,
    step: (t: number) => update?.(t),
    get running() {
      return update !== null;
    },
    get cancelled() {
      return cancelled;
    },
  };
}

describe('stage controller with a light level', () => {
  for (const themeId of ['spooky-dark', 'bath-light'] as const) {
    const base = THEMES[themeId].scene.lights;

    it(`${themeId}: Normal gives exactly the scene config's numbers`, () => {
      const { objects, controller } = makeStage(themeId);
      const before = numbers(objects);
      controller.setLightScale(LIGHT_LEVEL_SCALE.normal);
      controller.snapTo(themeId);
      expect(numbers(objects)).toEqual(before);
      expect(objects.ambient.intensity).toBe(base.ambient.intensity);
      expect(objects.hemisphere.intensity).toBe(base.hemisphere.intensity);
    });

    it(`${themeId}: Dim and Bright scale only the ambient and hemisphere intensities`, () => {
      for (const level of ['dim', 'bright'] as const) {
        const { objects, controller } = makeStage(themeId);
        const before = numbers(objects);
        controller.setLightScale(LIGHT_LEVEL_SCALE[level]);
        controller.snapTo(themeId);
        const after = numbers(objects);
        expect(after.ambient).toBeCloseTo(base.ambient.intensity * LIGHT_LEVEL_SCALE[level], 10);
        expect(after.hemisphere).toBeCloseTo(base.hemisphere.intensity * LIGHT_LEVEL_SCALE[level], 10);
        expect(after.key).toBe(before.key);
        expect(after.rim).toBe(before.rim);
        expect(after.fogNear).toBe(before.fogNear);
        expect(after.fogFar).toBe(before.fogFar);
      }
    });
  }

  it('a theme change keeps the factor: the other theme ends at its value x the factor', () => {
    const { objects, controller } = makeStage('spooky-dark');
    controller.setLightScale(LIGHT_LEVEL_SCALE.bright);
    controller.snapTo('bath-light');
    expect(objects.ambient.intensity).toBeCloseTo(THEMES['bath-light'].scene.lights.ambient.intensity * LIGHT_LEVEL_SCALE.bright, 10);
    expect(objects.hemisphere.intensity).toBeCloseTo(THEMES['bath-light'].scene.lights.hemisphere.intensity * LIGHT_LEVEL_SCALE.bright, 10);
  });

  it('a level change in the middle of a theme blend re-aims the blend, which then ends at theme x factor', () => {
    const { objects, controller } = makeStage('spooky-dark');
    controller.begin('bath-light');
    controller.apply(0.4);
    controller.setLightScale(LIGHT_LEVEL_SCALE.dim);
    controller.apply(0.7);
    controller.apply(1);
    expect(objects.ambient.intensity).toBeCloseTo(THEMES['bath-light'].scene.lights.ambient.intensity * LIGHT_LEVEL_SCALE.dim, 10);
    expect(objects.hemisphere.intensity).toBeCloseTo(THEMES['bath-light'].scene.lights.hemisphere.intensity * LIGHT_LEVEL_SCALE.dim, 10);
  });

  it('ignores a factor that is not a positive number', () => {
    const { controller } = makeStage('spooky-dark');
    controller.setLightScale(0);
    controller.setLightScale(-1);
    controller.setLightScale(Number.NaN);
    expect(controller.getLightScale()).toBe(1);
  });

  it('reports the theme, the blend and the epoch', () => {
    const { controller } = makeStage('spooky-dark');
    expect(controller.currentTheme()).toBe('spooky-dark');
    expect(controller.isBlending()).toBe(false);
    const e = controller.epoch();
    controller.begin('bath-light');
    expect(controller.currentTheme()).toBe('bath-light');
    expect(controller.isBlending()).toBe(true);
    expect(controller.epoch()).toBe(e + 1);
    controller.apply(1);
    expect(controller.isBlending()).toBe(false);
  });
});

describe('light level driver', () => {
  it('blends from the current numbers to the new ones and ends exactly there', () => {
    const { objects, controller } = makeStage('spooky-dark');
    const tween = manualTween();
    const driver = createLightLevelDriver(controller, tween.run);
    const start = objects.ambient.intensity;
    driver.set('bright', true);
    tween.step(0.5);
    const middle = objects.ambient.intensity;
    expect(middle).toBeGreaterThan(start);
    expect(middle).toBeLessThan(start * LIGHT_LEVEL_SCALE.bright);
    tween.step(1);
    expect(objects.ambient.intensity).toBeCloseTo(start * LIGHT_LEVEL_SCALE.bright, 10);
    expect(controller.isBlending()).toBe(false);
  });

  it('without animation (reduced motion) it jumps at once', () => {
    const { objects, controller } = makeStage('bath-light');
    const tween = manualTween();
    createLightLevelDriver(controller, tween.run).set('dim', false);
    expect(objects.hemisphere.intensity).toBeCloseTo(THEMES['bath-light'].scene.lights.hemisphere.intensity * LIGHT_LEVEL_SCALE.dim, 10);
    expect(tween.running).toBe(false);
  });

  it('a second change during the blend only re-aims it', () => {
    const { objects, controller } = makeStage('spooky-dark');
    const tween = manualTween();
    const driver = createLightLevelDriver(controller, tween.run);
    const start = objects.ambient.intensity;
    driver.set('bright', true);
    tween.step(0.3);
    driver.set('dim', true);
    tween.step(1);
    expect(objects.ambient.intensity).toBeCloseTo(start * LIGHT_LEVEL_SCALE.dim, 10);
  });

  it('a theme change that starts during the blend takes over, and the level stays in the result', () => {
    const { objects, controller } = makeStage('spooky-dark');
    const tween = manualTween();
    const driver = createLightLevelDriver(controller, tween.run);
    driver.set('bright', true);
    tween.step(0.4);
    controller.begin('bath-light'); // ThemeTransition starts
    tween.step(0.6); // the driver notices and stops itself instead of writing
    expect(tween.running).toBe(false);
    controller.apply(0.5);
    controller.apply(1);
    expect(objects.ambient.intensity).toBeCloseTo(THEMES['bath-light'].scene.lights.ambient.intensity * LIGHT_LEVEL_SCALE.bright, 10);
  });

  it('dispose stops a running blend', () => {
    const { controller } = makeStage('spooky-dark');
    const tween = manualTween();
    const driver = createLightLevelDriver(controller, tween.run);
    driver.set('dim', true);
    driver.dispose();
    expect(tween.running).toBe(false);
  });
});
