import type { Vec3 } from '../core/pose';
import type { CameraLook } from '../input/cameraDrag';

export interface ChaseCameraConfig {
  readonly distance: number;
  readonly height: number;
  /** Height of the look-at point above the rider's feet. */
  readonly targetHeight: number;
  /** Position and turning responsiveness, per second. */
  readonly followRate: number;
  readonly turnRate: number;
  readonly minDistance: number;
  /** Limits of the viewing angle above the horizon, in radians. */
  readonly minElevation: number;
  readonly maxElevation: number;
  /** After looking around, seconds until the view swings back, and how fast. */
  readonly recenterDelay: number;
  readonly recenterRate: number;
  /** Viewing angle in radians: at rest, and at top speed. A wider view makes speed visible. */
  readonly fov: number;
  readonly fastFov: number;
  /** Share of the distance that remains at top speed, so that the rider does not look smaller. */
  readonly fastReach: number;
  /** How quickly the view follows a change of pace, per second. */
  readonly paceRate: number;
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
  /** Smoothed share of top speed. */
  #pace = 0;
  /** Player's look-around offset from the ideal view. */
  #lookYaw = 0;
  #lookPitch = 0;
  #lookIdleSeconds = 0;
  readonly #baseElevation: number;
  readonly #radius: number;

  constructor(config: ChaseCameraConfig) {
    this.#config = config;
    const rise = config.height - config.targetHeight;
    this.#baseElevation = Math.atan2(rise, config.distance);
    this.#radius = Math.hypot(rise, config.distance);
  }

  /** Current viewing angle in radians. */
  get fov(): number {
    const { fov, fastFov } = this.#config;
    return fov + (fastFov - fov) * this.#pace;
  }

  /** Applies player camera movement for this frame. The view returns behind the rider later. */
  look({ yaw, pitch, held }: CameraLook, seconds: number): void {
    const { minElevation, maxElevation, recenterDelay, recenterRate } = this.#config;
    this.#lookYaw = shortestTurn(0, this.#lookYaw + yaw);
    this.#lookPitch = Math.min(
      Math.max(this.#lookPitch + pitch, minElevation - this.#baseElevation),
      maxElevation - this.#baseElevation,
    );
    this.#lookIdleSeconds = held ? 0 : this.#lookIdleSeconds + seconds;
    if (this.#lookIdleSeconds > recenterDelay) {
      const keep = Math.exp(-recenterRate * seconds);
      this.#lookYaw *= keep;
      this.#lookPitch *= keep;
    }
  }

  /** Jumps straight to the ideal view, e.g. when a session starts. */
  snap(foot: Readonly<Vec3>, heading: number): void {
    this.#yaw = heading;
    this.#reach = 1;
    this.#pace = 0;
    this.#setTarget(foot, 1);
    this.#place();
  }

  /** `pace` is the share of top speed, from 0 to 1. Leave it at 0 for a view that never widens. */
  update(
    foot: Readonly<Vec3>,
    heading: number,
    seconds: number,
    sight: SightCheck,
    pace = 0,
  ): void {
    const { followRate, turnRate, distance, minDistance, paceRate } = this.#config;
    this.#pace += (Math.min(pace, 1) - this.#pace) * (1 - Math.exp(-paceRate * seconds));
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
    const yaw = this.#yaw + this.#lookYaw;
    const elevation = this.#baseElevation + this.#lookPitch;
    const closeUp = 1 - (1 - this.#config.fastReach) * this.#pace;
    const reach = this.#radius * closeUp * this.#reach;
    const across = Math.cos(elevation) * reach;
    this.position.x = this.target.x - Math.sin(yaw) * across;
    this.position.y = this.target.y + Math.sin(elevation) * reach;
    this.position.z = this.target.z - Math.cos(yaw) * across;
  }
}
