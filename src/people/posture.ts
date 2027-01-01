import type { Person } from './person';

/** How a body is held. Angles in radians; limbs swing forwards with positive ones. */
export interface Posture {
  /** Height of the feet above the ground, in meters. */
  lift: number;
  leftLeg: number;
  rightLeg: number;
  leftArm: number;
  rightArm: number;
}

/** Meters covered by two steps. */
const STRIDE: Readonly<Record<Person['kind'], number>> = { adult: 1.5, kid: 0.95 };
/** At this pace, in m/s, arms and legs swing in full. */
const FULL_SWING_PACE = 2.2;
const SWING = 0.85;
/** In radians per second. */
const CHEER_RATE = 9;
/** Arms straight up. */
const HANDS_UP = 2.9;

/** `alpha` blends the two latest steps, and `seconds` is any steadily growing time. */
export function postureOf(
  { kind, stride, pace, isCheering }: Person,
  alpha: number,
  seconds: number,
): Posture {
  if (isCheering) {
    const beat = seconds * CHEER_RATE;
    const wave = Math.sin(beat * 2) * 0.25;
    const lift = Math.abs(Math.sin(beat / 2)) * 0.3;
    return {
      lift,
      leftLeg: lift,
      rightLeg: -lift,
      leftArm: HANDS_UP + wave,
      rightArm: HANDS_UP - wave,
    };
  }
  const walked = stride.previous + (stride.current - stride.previous) * alpha;
  const phase = (walked / STRIDE[kind]) * 2 * Math.PI;
  const effort = Math.min(pace / FULL_SWING_PACE, 1);
  const swing = Math.sin(phase) * SWING * effort;
  return {
    lift: Math.abs(Math.cos(phase)) * 0.07 * effort,
    leftLeg: swing,
    rightLeg: -swing,
    leftArm: -swing,
    rightArm: swing,
  };
}
