import type { InputSnapshot } from './inputSnapshot';

/** Anything that can produce player intent: keyboard, touch or a script. */
export interface InputSource {
  /** Reads intent for one step. Edge-triggered actions are reported once. */
  consume(): InputSnapshot;
  /** Forgets everything held, e.g. on pause or focus loss. */
  release(): void;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** Merges devices so that a keyboard and touch can be used interchangeably. */
export class CombinedInput implements InputSource {
  readonly #sources: readonly InputSource[];

  constructor(sources: readonly InputSource[]) {
    this.#sources = sources;
  }

  consume(): InputSnapshot {
    let steer = 0;
    let throttle = 0;
    let brake = 0;
    let jumpPressed = false;
    // Every source must be read, or a stale jump press could surface later.
    for (const source of this.#sources) {
      const input = source.consume();
      steer += input.steer;
      throttle = Math.max(throttle, input.throttle);
      brake = Math.max(brake, input.brake);
      jumpPressed ||= input.jumpPressed;
    }
    return { steer: clamp(steer, -1, 1), throttle, brake, jumpPressed };
  }

  release(): void {
    for (const source of this.#sources) {
      source.release();
    }
  }
}
