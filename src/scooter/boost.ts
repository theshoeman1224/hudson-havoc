import type { InputSnapshot } from '../input/inputSnapshot';
import type { HandlingConfig } from './handling';

export interface BoostConfig {
  /** How long the boost pushes. */
  readonly seconds: number;
  /** How long the top speed then takes to come back down. */
  readonly fadeSeconds: number;
  /** Additional top speed as a share of the usual one, and its limit in m/s. */
  readonly extraShare: number;
  readonly mostExtra: number;
  /** In m/s², for scooters that are not quicker anyway. */
  readonly acceleration: number;
}

/** A push beyond top speed that lasts for a moment and then wears off slowly. */
export class Boost {
  readonly #config: BoostConfig;
  /** Since the start; the boost is over after both durations. */
  #seconds = Infinity;

  constructor(config: BoostConfig) {
    this.#config = config;
  }

  /** Starts, or starts over. */
  start(): void {
    this.#seconds = 0;
  }

  stop(): void {
    this.#seconds = Infinity;
  }

  step(dt: number): void {
    this.#seconds += dt;
  }

  /** Whether it pushes right now. */
  get isPushing(): boolean {
    return this.#seconds < this.#config.seconds;
  }

  /** Share of the additional top speed, from 1 while it pushes down to 0. */
  get level(): number {
    const { seconds, fadeSeconds } = this.#config;
    return Math.min(Math.max(1 - (this.#seconds - seconds) / fadeSeconds, 0), 1);
  }

  /** The same scooter, as fast as it is right now. */
  tune(handling: HandlingConfig): HandlingConfig {
    const { level } = this;
    if (level === 0) {
      return handling;
    }
    const { extraShare, mostExtra, acceleration } = this.#config;
    const extra = Math.min(handling.maxSpeed * extraShare, mostExtra);
    return {
      ...handling,
      maxSpeed: handling.maxSpeed + extra * level,
      acceleration: this.isPushing
        ? Math.max(handling.acceleration, acceleration)
        : handling.acceleration,
    };
  }

  /** Full throttle for as long as it pushes, unless the rider brakes. */
  drive(input: InputSnapshot): InputSnapshot {
    return this.isPushing && input.brake === 0 ? { ...input, throttle: 1 } : input;
  }
}
