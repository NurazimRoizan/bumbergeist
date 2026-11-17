import { MAX_PARTICLES, MAX_PROPS, MIN_PROPS } from './sceneConfig';
import type { SceneThemeConfig, Vec3 } from './sceneConfig';

const HEX = /^#[0-9A-Fa-f]{6}$/;

/**
 * Checks a scene config for sane ranges and returns a list of human-readable problems
 * (an empty list means valid). Pure; used by tests, and cheap enough to call in dev.
 */
export const validateSceneConfig = (config: SceneThemeConfig): string[] => {
  const problems: string[] = [];

  const hex = (name: string, value: string): void => {
    if (!HEX.test(value)) problems.push(`${name}: "${value}" is not a #RRGGBB color`);
  };
  const atLeastZero = (name: string, value: number): void => {
    if (!Number.isFinite(value) || value < 0) problems.push(`${name}: ${value} must be a number >= 0`);
  };
  const positive = (name: string, value: number): void => {
    if (!Number.isFinite(value) || value <= 0) problems.push(`${name}: ${value} must be a number > 0`);
  };
  const unit = (name: string, value: number): void => {
    if (!Number.isFinite(value) || value < 0 || value > 1) problems.push(`${name}: ${value} must be between 0 and 1`);
  };
  const vec = (name: string, value: Vec3): void => {
    if (value.length !== 3 || value.some((n) => !Number.isFinite(n))) problems.push(`${name}: must be three finite numbers`);
  };

  const { fog, lights, tiles, frame, props, particles, cues, confetti } = config;

  positive('fog.near', fog.near);
  if (fog.far <= fog.near) problems.push(`fog: far (${fog.far}) must be greater than near (${fog.near})`);

  hex('lights.ambient.color', lights.ambient.color);
  atLeastZero('lights.ambient.intensity', lights.ambient.intensity);
  hex('lights.hemisphere.sky', lights.hemisphere.sky);
  hex('lights.hemisphere.ground', lights.hemisphere.ground);
  atLeastZero('lights.hemisphere.intensity', lights.hemisphere.intensity);
  hex('lights.key.color', lights.key.color);
  atLeastZero('lights.key.intensity', lights.key.intensity);
  vec('lights.key.position', lights.key.position);
  if (lights.rim) {
    hex('lights.rim.color', lights.rim.color);
    atLeastZero('lights.rim.intensity', lights.rim.intensity);
    vec('lights.rim.position', lights.rim.position);
  }

  unit('tiles.roughness', tiles.roughness);
  positive('tiles.thickness', tiles.thickness);

  hex('frame.color', frame.color);
  hex('frame.accent', frame.accent);

  if (props.length < MIN_PROPS || props.length > MAX_PROPS) {
    problems.push(`props: ${props.length} props, expected ${MIN_PROPS} to ${MAX_PROPS}`);
  }
  props.forEach((prop, i) => positive(`props[${i}].scale`, prop.scale));

  const total = particles.reduce((sum, p) => sum + p.count, 0);
  if (total > MAX_PARTICLES) problems.push(`particles: ${total} instances exceeds the cap of ${MAX_PARTICLES}`);
  particles.forEach((p, i) => {
    if (!Number.isInteger(p.count) || p.count < 0) problems.push(`particles[${i}].count: ${p.count} must be a whole number >= 0`);
    hex(`particles[${i}].color`, p.color);
    p.colors?.forEach((color, k) => hex(`particles[${i}].colors[${k}]`, color));
    positive(`particles[${i}].size`, p.size);
    unit(`particles[${i}].opacity`, p.opacity);
  });

  hex('cues.ring.color', cues.ring.color);
  positive('cues.ring.innerRadius', cues.ring.innerRadius);
  if (cues.ring.outerRadius <= cues.ring.innerRadius) problems.push('cues.ring: outerRadius must exceed innerRadius');
  for (const [label, style] of Object.entries(cues.labels)) {
    hex(`cues.labels.${label}.fill`, style.fill);
    hex(`cues.labels.${label}.stroke`, style.stroke);
  }
  hex('cues.popOut.color', cues.popOut.color);

  if (confetti.kinds.length === 0) problems.push('confetti.kinds: needs at least one kind');
  if (confetti.colors.length === 0) problems.push('confetti.colors: needs at least one color');
  confetti.colors.forEach((c, i) => hex(`confetti.colors[${i}]`, c));

  return problems;
};
