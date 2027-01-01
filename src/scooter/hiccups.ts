import type { InputSnapshot } from '../input/inputSnapshot';

export interface HiccupConfig {
  /** How long they last. */
  readonly seconds: number;
  /** Shortest and longest time between two hiccups. */
  readonly gapSeconds: readonly [number, number];
  /** Speed of the small hop, in m/s. */
  readonly upSpeed: number;
  /** How far the steering sways to each side by itself, as a share of full steering. */
  readonly sway: number;
  readonly swaysPerSecond: number;
  /** Below this speed the scooter does not sway, in m/s. */
  readonly minSwaySpeed: number;
}

/** What beer does to a scooter: it hops now and then, and weaves in between. */
export class Hiccups {
  readonly #config: HiccupConfig;
  readonly #random: () => number;
  /** Since they started. */
  #seconds = Infinity;
  #nextAt = Infinity;

  constructor(config: HiccupConfig, random: () => number) {
    this.#config = config;
    this.#random = random;
  }

  /** Starts, or starts over. */
  start(): void {
    this.#seconds = 0;
    this.#plan();
  }

  stop(): void {
    this.#seconds = Infinity;
  }

  get isActive(): boolean {
    return this.#seconds < this.#config.seconds;
  }

  /** Returns whether there is a hiccup right now. */
  step(dt: number): boolean {
    this.#seconds += dt;
    if (!this.isActive || this.#seconds < this.#nextAt) {
      return false;
    }
    this.#plan();
    return true;
  }

  /** The steering as it arrives at the wheels. */
  drive(input: InputSnapshot, speed: number): InputSnapshot {
    const { sway, swaysPerSecond, minSwaySpeed } = this.#config;
    if (!this.isActive || Math.abs(speed) < minSwaySpeed) {
      return input;
    }
    // In the middle of a swing at the start, so that the scooter weaves around its course.
    const pull = Math.cos(this.#seconds * swaysPerSecond * 2 * Math.PI) * sway;
    return { ...input, steer: Math.min(Math.max(input.steer + pull, -1), 1) };
  }

  #plan(): void {
    const [shortest, longest] = this.#config.gapSeconds;
    this.#nextAt = this.#seconds + shortest + (longest - shortest) * this.#random();
  }
}
