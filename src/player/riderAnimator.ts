import type { Vec3 } from '../core/pose';

/** Joint positions of the one shared skeleton, in meters above the ground between the wheels. */
export const SKELETON = {
  hips: { x: 0, y: 0.93, z: -0.03 },
  /** Sideways distance of each hip and shoulder joint from the middle. */
  hipX: 0.1,
  shoulderX: 0.25,
  shoulderY: 1.31,
  thigh: 0.32,
  shin: 0.31,
  upperArm: 0.31,
  forearm: 0.32,
  /** Handlebar grips turn around the steering column. */
  gripX: 0.27,
  gripY: 1.11,
  gripZ: -0.05,
  columnZ: 0.48,
  /** Ankles: left foot in front, right foot behind. */
  ankleX: 0.1,
  ankleY: 0.36,
  frontAnkleZ: 0.1,
  rearAnkleZ: -0.17,
} as const;

/** Proposed tuning values. */
const MAX_CROUCH = 0.24;
const MAX_STRETCH = 0.025;
const LANDING_KICK = 0.32;
const MAX_LANDING_KICK = 2.4;
const MAX_PITCH = 0.32;
const MAX_ROLL = 0.12;
const MAX_BAR_TURN = 0.45;
const TUCK_LIFT = 0.24;
const SPRING_STEP = 1 / 120;
/** Long pauses between frames must not make the springs explode. */
const MAX_FRAME = 0.1;

export interface RidingMotion {
  /** Meters per second, negative in reverse. */
  readonly speed: number;
  /** Radians per second, positive to the right. */
  readonly turnRate: number;
  readonly grounded: boolean;
  /** Meters per second, positive upwards. */
  readonly verticalSpeed: number;
  /** How far the feet are pulled up off the deck, from 0 to 1. */
  readonly tuck: number;
}

/** Everything the drawn skeleton needs. Left is index 0 and right is index 1. */
export interface RiderPose {
  /** How far the hips sink below standing height. */
  crouch: number;
  /** Upper body, in radians: forwards, and towards the right. */
  pitch: number;
  roll: number;
  /** Handlebar angle, positive to the right. */
  barTurn: number;
  readonly hands: readonly [Vec3, Vec3];
  readonly ankles: readonly [Vec3, Vec3];
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** Follows a target with some overshoot, which makes the foam wobble. */
class Spring {
  value = 0;
  velocity = 0;
  readonly #stiffness: number;
  readonly #damping: number;

  constructor(frequency: number, dampingRatio: number) {
    const omega = 2 * Math.PI * frequency;
    this.#stiffness = omega * omega;
    this.#damping = 2 * dampingRatio * omega;
  }

  step(target: number, seconds: number, min: number, max: number): void {
    this.velocity +=
      (this.#stiffness * (target - this.value) - this.#damping * this.velocity) * seconds;
    this.value += this.velocity * seconds;
    if (this.value < min || this.value > max) {
      this.value = clamp(this.value, min, max);
      this.velocity = 0;
    }
  }

  settle(value: number): void {
    this.value = value;
    this.velocity = 0;
  }
}

/**
 * Turns motion into a pose. Every costume shares this animation set, and it only affects looks:
 * nothing here feeds back into the simulation.
 */
export class RiderAnimator {
  readonly pose: RiderPose = {
    crouch: 0,
    pitch: 0,
    roll: 0,
    barTurn: 0,
    hands: [
      { x: 0, y: 0, z: 0 },
      { x: 0, y: 0, z: 0 },
    ],
    ankles: [
      { x: 0, y: 0, z: 0 },
      { x: 0, y: 0, z: 0 },
    ],
  };
  readonly #crouch = new Spring(2.6, 0.5);
  readonly #pitch = new Spring(1.8, 0.4);
  readonly #roll = new Spring(1.8, 0.4);
  #barTurn = 0;
  #speed = 0;
  #acceleration = 0;
  #fallSpeed = 0;
  #wasGrounded = true;
  #seconds = 0;
  #isCrashed = false;
  #tuck = 0;

  constructor() {
    this.#hold();
  }

  ride(motion: RidingMotion, frameSeconds: number): void {
    const seconds = Math.min(frameSeconds, MAX_FRAME);
    if (this.#isCrashed) {
      // Back on the scooter: start low and spring up.
      this.#isCrashed = false;
      this.#crouch.settle(MAX_CROUCH);
      this.#pitch.settle(0.2);
      this.#roll.settle(0);
      this.#speed = motion.speed;
      this.#acceleration = 0;
      this.#wasGrounded = true;
      this.#fallSpeed = 0;
    }
    this.#tuck = motion.tuck;
    if (seconds > 0) {
      const { speed, turnRate, grounded, verticalSpeed } = motion;
      const blend = 1 - Math.exp(-8 * seconds);
      const acceleration = clamp((speed - this.#speed) / seconds, -15, 15);
      this.#acceleration += (acceleration - this.#acceleration) * blend;
      this.#speed = speed;
      this.#barTurn +=
        (clamp(turnRate * 0.22, -MAX_BAR_TURN, MAX_BAR_TURN) - this.#barTurn) * blend;
      if (grounded && !this.#wasGrounded) {
        this.#crouch.velocity += Math.min(this.#fallSpeed * LANDING_KICK, MAX_LANDING_KICK);
      }
      this.#wasGrounded = grounded;
      this.#fallSpeed = grounded ? 0 : Math.max(-verticalSpeed, 0);

      const airCrouch = verticalSpeed > 0 ? 0.12 : 0;
      const crouch = grounded ? 0.02 + Math.abs(speed) * 0.004 : airCrouch;
      const pitch = Math.abs(speed) * 0.007 + this.#acceleration * 0.018;
      const roll = turnRate * speed * 0.006;
      for (let left = seconds; left > 1e-6; left -= SPRING_STEP) {
        const step = Math.min(left, SPRING_STEP);
        this.#crouch.step(crouch, step, -MAX_STRETCH, MAX_CROUCH);
        this.#pitch.step(pitch + this.#crouch.value * 0.5, step, -MAX_PITCH, MAX_PITCH);
        this.#roll.step(roll, step, -MAX_ROLL, MAX_ROLL);
      }
      this.#seconds += seconds;
    }
    this.#hold();
  }

  /** Flings arms and legs about, then lets them go limp. */
  crash(crashSeconds: number): void {
    this.#isCrashed = true;
    const { pose } = this;
    const energy = Math.exp(-crashSeconds * 0.9);
    pose.crouch = 0;
    pose.pitch = 0;
    pose.roll = 0;
    pose.barTurn = 0;
    for (const [index, side] of [-1, 1].entries()) {
      const hand = pose.hands[index as 0 | 1];
      const ankle = pose.ankles[index as 0 | 1];
      const wave = crashSeconds * 17 + index * 2;
      hand.x = side * (SKELETON.shoulderX + 0.4);
      hand.y = SKELETON.shoulderY - 0.12 + Math.sin(wave) * 0.45 * energy;
      hand.z = 0.12 + Math.cos(wave * 0.8) * 0.3 * energy;
      ankle.x = side * (SKELETON.hipX + 0.12);
      ankle.y = SKELETON.ankleY + 0.08;
      ankle.z = SKELETON.hips.z + Math.sin(wave * 0.85) * 0.38 * energy;
    }
  }

  /** Puts hands on the grips and feet on the deck. */
  #hold(): void {
    const { pose } = this;
    const breath = Math.sin(this.#seconds * 2.4) * 0.006;
    const rattle = Math.sin(this.#seconds * 31) * Math.min(Math.abs(this.#speed), 13) * 0.0004;
    pose.crouch = clamp(this.#crouch.value + breath + rattle, -MAX_STRETCH, MAX_CROUCH);
    pose.pitch = this.#pitch.value;
    pose.roll = this.#roll.value;
    pose.barTurn = this.#barTurn;
    const sin = Math.sin(this.#barTurn);
    const cos = Math.cos(this.#barTurn);
    for (const [index, side] of [-1, 1].entries()) {
      const hand = pose.hands[index as 0 | 1];
      const ankle = pose.ankles[index as 0 | 1];
      const x = side * SKELETON.gripX;
      hand.x = x * cos + SKELETON.gripZ * sin;
      hand.y = SKELETON.gripY;
      hand.z = SKELETON.columnZ + SKELETON.gripZ * cos - x * sin;
      ankle.x = side * SKELETON.ankleX;
      ankle.y = SKELETON.ankleY + this.#tuck * TUCK_LIFT;
      ankle.z = index === 0 ? SKELETON.frontAnkleZ : SKELETON.rearAnkleZ;
    }
  }
}
