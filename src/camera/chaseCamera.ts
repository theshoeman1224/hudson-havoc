import type { Vec3 } from '../core/pose';

export interface ChaseCameraConfig {
  readonly distance: number;
  readonly height: number;
  /** Height of the look-at point above the rider's feet. */
  readonly targetHeight: number;
  /** Position and turning responsiveness, per second. */
  readonly followRate: number;
  readonly turnRate: number;
  readonly minDistance: number;
}

/** Returns how far along the segment the view is unobstructed, from 0 to 1. */
export type SightCheck = (from: Readonly<Vec3>, to: Readonly<Vec3>) => number;

/** Keeps the camera slightly in front of whatever blocks it. */
const WALL_MARGIN = 0.9;
/** How quickly the camera backs away after an obstruction clears, per second. */
const BACK_OFF_RATE = 4;

function shortestTurn(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

/** Smoothed third-person follow. Smoothing depends on elapsed time, not on frame rate. */
export class ChaseCamera {
  readonly position: Vec3 = { x: 0, y: 0, z: 0 };
  readonly target: Vec3 = { x: 0, y: 0, z: 0 };
  readonly #config: ChaseCameraConfig;
  #yaw = 0;
  #reach = 1;

  constructor(config: ChaseCameraConfig) {
    this.#config = config;
  }

  /** Jumps straight to the ideal view, e.g. when a session starts. */
  snap(foot: Readonly<Vec3>, heading: number): void {
    this.#yaw = heading;
    this.#reach = 1;
    this.#setTarget(foot, 1);
    this.#place();
  }

  update(foot: Readonly<Vec3>, heading: number, seconds: number, sight: SightCheck): void {
    const { followRate, turnRate, distance, minDistance } = this.#config;
    this.#yaw += shortestTurn(this.#yaw, heading) * (1 - Math.exp(-turnRate * seconds));
    this.#setTarget(foot, 1 - Math.exp(-followRate * seconds));

    const previous = this.#reach;
    this.#reach = 1;
    this.#place();
    const free = sight(this.target, this.position);
    const wanted = free < 1 ? Math.max(free * WALL_MARGIN, minDistance / distance) : 1;
    // Move in at once so walls never hide the rider; move back out gently.
    this.#reach =
      wanted < previous
        ? wanted
        : previous + (wanted - previous) * (1 - Math.exp(-BACK_OFF_RATE * seconds));
    this.#place();
  }

  #setTarget(foot: Readonly<Vec3>, blend: number): void {
    this.target.x += (foot.x - this.target.x) * blend;
    this.target.y += (foot.y + this.#config.targetHeight - this.target.y) * blend;
    this.target.z += (foot.z - this.target.z) * blend;
  }

  #place(): void {
    const { distance, height, targetHeight } = this.#config;
    this.position.x = this.target.x - Math.sin(this.#yaw) * distance * this.#reach;
    this.position.y = this.target.y + (height - targetHeight) * this.#reach;
    this.position.z = this.target.z - Math.cos(this.#yaw) * distance * this.#reach;
  }
}
