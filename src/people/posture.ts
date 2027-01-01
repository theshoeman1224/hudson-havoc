import { applyFlight } from './flight';
import type { Person } from './person';

/** How a body is held. Angles are in radians and turn around its middle; limbs swing forwards. */
export interface Posture {
  /** Height of the feet above the ground, in meters. */
  lift: number;
  /** Height of the ground below them, compared with where they came from. */
  ground: number;
  /** Away from their place, in meters: with the push of a hit, and sideways. */
  ahead: number;
  side: number;
  pitch: number;
  yaw: number;
  roll: number;
  /** Stretches the body; 1 is its usual size. */
  tall: number;
  wide: number;
  leftLeg: number;
  rightLeg: number;
  leftArm: number;
  rightArm: number;
  /** Away from the body, on both sides. */
  armsOut: number;
  legsOut: number;
  isDizzy: boolean;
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

const standing = (): Posture => ({
  lift: 0,
  ground: 0,
  ahead: 0,
  side: 0,
  pitch: 0,
  yaw: 0,
  roll: 0,
  tall: 1,
  wide: 1,
  leftLeg: 0,
  rightLeg: 0,
  leftArm: 0,
  rightArm: 0,
  armsOut: 0,
  legsOut: 0,
  isDizzy: false,
});

/**
 * `alpha` blends the two latest steps of `stepSeconds` each, and `seconds` is any steadily growing
 * time.
 */
export function postureOf(
  { kind, stride, pace, isCheering, flight }: Person,
  { alpha, stepSeconds, seconds }: { alpha: number; stepSeconds: number; seconds: number },
): Posture {
  const pose = standing();
  if (flight) {
    applyFlight(flight, flight.seconds - (1 - alpha) * stepSeconds, pose);
    return pose;
  }
  if (isCheering) {
    const beat = seconds * CHEER_RATE;
    const wave = Math.sin(beat * 2) * 0.25;
    pose.lift = Math.abs(Math.sin(beat / 2)) * 0.3;
    pose.leftLeg = pose.lift;
    pose.rightLeg = -pose.lift;
    pose.leftArm = HANDS_UP + wave;
    pose.rightArm = HANDS_UP - wave;
    return pose;
  }
  const walked = stride.previous + (stride.current - stride.previous) * alpha;
  const phase = (walked / STRIDE[kind]) * 2 * Math.PI;
  const effort = Math.min(pace / FULL_SWING_PACE, 1);
  const swing = Math.sin(phase) * SWING * effort;
  pose.lift = Math.abs(Math.cos(phase)) * 0.07 * effort;
  pose.leftLeg = pose.rightArm = swing;
  pose.rightLeg = pose.leftArm = -swing;
  return pose;
}
