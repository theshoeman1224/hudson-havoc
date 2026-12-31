import { copyPose, createPose, interpolatePose, type Pose } from './pose';

/** A simulated pose with the previous step kept for interpolation. */
export class PoseTrack {
  readonly previous = createPose();
  readonly current = createPose();
  readonly #drawn = createPose();

  /**
   * Makes `current` the starting point. Call it before writing a new step, or right after one that
   * must not be blended, e.g. a teleport.
   */
  advance(): void {
    copyPose(this.current, this.previous);
  }

  /** The result is only valid until the next call. */
  interpolate(alpha: number): Pose {
    interpolatePose(this.previous, this.current, alpha, this.#drawn);
    return this.#drawn;
  }
}
