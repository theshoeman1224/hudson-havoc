export interface FixedStepClockOptions {
  /** Duration of one simulation step. */
  readonly stepSeconds: number;
  /** Upper bound on catch-up work in a single frame; excess time is dropped, not deferred. */
  readonly maxStepsPerFrame: number;
}

/** Absorbs floating-point error so that N frames of exactly one step always yield N steps. */
const STEP_EPSILON = 1e-9;

/**
 * Converts irregular frame times into a whole number of fixed simulation steps.
 * This is the only place that decides how much simulated time passes.
 */
export class FixedStepClock {
  readonly stepSeconds: number;
  readonly #maxStepsPerFrame: number;
  #accumulator = 0;

  constructor({ stepSeconds, maxStepsPerFrame }: FixedStepClockOptions) {
    if (!(stepSeconds > 0) || !Number.isFinite(stepSeconds)) {
      throw new RangeError('stepSeconds must be a positive finite number');
    }
    if (!Number.isInteger(maxStepsPerFrame) || maxStepsPerFrame < 1) {
      throw new RangeError('maxStepsPerFrame must be a positive integer');
    }
    this.stepSeconds = stepSeconds;
    this.#maxStepsPerFrame = maxStepsPerFrame;
  }

  /** Adds real elapsed time and returns how many fixed steps to run now. */
  advance(elapsedSeconds: number): number {
    if (!Number.isFinite(elapsedSeconds) || elapsedSeconds <= 0) {
      return 0;
    }
    this.#accumulator += elapsedSeconds;
    const due = Math.floor(this.#accumulator / this.stepSeconds + STEP_EPSILON);
    if (due > this.#maxStepsPerFrame) {
      this.#accumulator = 0;
      return this.#maxStepsPerFrame;
    }
    this.#accumulator = Math.max(0, this.#accumulator - due * this.stepSeconds);
    return due;
  }

  /** Progress in [0, 1) from the latest step towards the next one, for render interpolation. */
  get alpha(): number {
    return Math.min(this.#accumulator / this.stepSeconds, 1 - Number.EPSILON);
  }

  /** Discards partial time, e.g. when resuming after the page was hidden. */
  reset(): void {
    this.#accumulator = 0;
  }
}
