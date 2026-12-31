import type { Vec3 } from '../core/pose';
import type { InputSnapshot } from '../input/inputSnapshot';

export interface HandlingConfig {
  readonly maxSpeed: number;
  readonly maxReverseSpeed: number;
  readonly acceleration: number;
  readonly brakeDeceleration: number;
  readonly coastDeceleration: number;
  /** Turn rate near standstill and at top speed. */
  readonly turnRateSlow: number;
  readonly turnRateFast: number;
  /** Fraction of the turn rate available when stopped, so the rider can always turn away. */
  readonly pivotAuthority: number;
  /** How quickly sideways sliding dies out, per second. */
  readonly sidewaysGrip: number;
  readonly airTurnRate: number;
  /** Fraction of an airborne turn that also bends the flight path. */
  readonly airSteerInfluence: number;
  readonly jumpSpeed: number;
}

export interface RideMotion {
  /** Radians; 0 faces +Z and positive turns towards +X. */
  heading: number;
  readonly velocity: Vec3;
}

/** Speed below which an idle scooter is held still, including on slopes. */
const PARKING_SPEED = 0.6;
/** Speed at which steering reaches full authority. */
const FULL_STEER_SPEED = 2;

export function assertValidHandling(config: HandlingConfig): void {
  for (const [name, value] of Object.entries(config)) {
    if (!Number.isFinite(value) || value < 0) {
      throw new RangeError(`Handling value ${name} must be a non-negative finite number`);
    }
  }
}

function approach(value: number, target: number, amount: number): number {
  return value < target ? Math.min(value + amount, target) : Math.max(value - amount, target);
}

function nextSpeed(
  speed: number,
  { throttle, brake }: InputSnapshot,
  config: HandlingConfig,
  dt: number,
): number {
  if (brake > 0) {
    return speed > 0
      ? approach(speed, 0, config.brakeDeceleration * brake * dt)
      : approach(speed, -config.maxReverseSpeed * brake, config.acceleration * dt);
  }
  if (throttle > 0) {
    const rate = speed < 0 ? config.brakeDeceleration : config.acceleration;
    const target = config.maxSpeed * throttle;
    // Above the target (e.g. after a downhill), ease off instead of braking.
    return approach(speed, target, (speed > target ? config.coastDeceleration : rate) * dt);
  }
  return Math.abs(speed) < PARKING_SPEED ? 0 : approach(speed, 0, config.coastDeceleration * dt);
}

/** Unit vector along the ground in the heading direction. */
function groundForward(heading: number, normal: Readonly<Vec3>): Vec3 {
  const x = Math.sin(heading);
  const z = Math.cos(heading);
  const along = x * normal.x + z * normal.z;
  const forward = {
    x: x - normal.x * along,
    y: -normal.y * along,
    z: z - normal.z * along,
  };
  const length = Math.hypot(forward.x, forward.y, forward.z);
  return { x: forward.x / length, y: forward.y / length, z: forward.z / length };
}

function dot(a: Readonly<Vec3>, b: Readonly<Vec3>): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

/** Advances steering and speed for one step with the wheels on the ground. */
export function rideOnGround(
  motion: RideMotion,
  input: InputSnapshot,
  normal: Readonly<Vec3>,
  config: HandlingConfig,
  dt: number,
): void {
  const { velocity } = motion;
  const before = groundForward(motion.heading, normal);
  const speed = dot(velocity, before);
  const lift = dot(velocity, normal);
  const slide = Math.exp(-config.sidewaysGrip * dt);
  const slideX = (velocity.x - before.x * speed - normal.x * lift) * slide;
  const slideY = (velocity.y - before.y * speed - normal.y * lift) * slide;
  const slideZ = (velocity.z - before.z * speed - normal.z * lift) * slide;

  const pace = Math.min(Math.abs(speed) / config.maxSpeed, 1);
  const turnRate = config.turnRateSlow + (config.turnRateFast - config.turnRateSlow) * pace;
  const authority = Math.max(
    config.pivotAuthority,
    Math.min(Math.abs(speed) / FULL_STEER_SPEED, 1),
  );
  const direction = speed < -0.1 ? -1 : 1;
  motion.heading += input.steer * direction * turnRate * authority * dt;

  const forward = groundForward(motion.heading, normal);
  const target = nextSpeed(speed, input, config, dt);
  velocity.x = forward.x * target + slideX;
  velocity.y = forward.y * target + slideY;
  velocity.z = forward.z * target + slideZ;
}

/** Applies limited air control. Gravity is left to the physics engine. */
export function rideInAir(
  motion: RideMotion,
  input: InputSnapshot,
  config: HandlingConfig,
  dt: number,
): void {
  const turn = input.steer * config.airTurnRate * dt;
  motion.heading += turn;
  const bend = turn * config.airSteerInfluence;
  const { x, z } = motion.velocity;
  motion.velocity.x = x * Math.cos(bend) + z * Math.sin(bend);
  motion.velocity.z = z * Math.cos(bend) - x * Math.sin(bend);
}
