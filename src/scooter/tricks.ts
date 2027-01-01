import type { TrickId } from '../core/gameEvent';
import type { InputSnapshot } from '../input/inputSnapshot';

export interface TrickConfig {
  /** Time each trick takes from start to finish. */
  readonly seconds: Readonly<Record<TrickId, number>>;
  /** Share of a trick that must be done at touchdown to get away with it. */
  readonly cleanShare: number;
  /** With less time than this before touchdown, a press is not a trick. */
  readonly minAirSeconds: number;
  /** Steering beyond this picks a spin. */
  readonly spinSteer: number;
}

export interface ActiveTrick {
  readonly id: TrickId;
  /** 1 turns right and -1 turns left. */
  readonly direction: 1 | -1;
  /** From 0 at the start to 1 when finished. */
  readonly progress: number;
}

/** Braking picks a backflip, steering a spin, the throttle a front flip, and nothing a tailwhip. */
export function chooseTrick(
  { steer, throttle, brake }: InputSnapshot,
  { spinSteer }: TrickConfig,
): Pick<ActiveTrick, 'id' | 'direction'> {
  const direction = steer < 0 ? -1 : 1;
  if (brake > 0) {
    return { id: 'backflip', direction };
  }
  if (Math.abs(steer) > spinSteer) {
    return { id: 'spin', direction };
  }
  return { id: throttle > 0 ? 'frontflip' : 'tailwhip', direction };
}

/** Time until something thrown at `verticalSpeed` has dropped by `height`. */
export function secondsToGround(height: number, verticalSpeed: number, gravity: number): number {
  const drop = Math.max(height, 0);
  return (verticalSpeed + Math.sqrt(verticalSpeed ** 2 + 2 * gravity * drop)) / gravity;
}

/** The tricks of one flight, one at a time. */
export class TrickFlight {
  readonly #config: TrickConfig;
  #active: ActiveTrick | undefined;
  #finished: TrickId[] = [];

  constructor(config: TrickConfig) {
    this.#config = config;
  }

  get active(): ActiveTrick | undefined {
    return this.#active;
  }

  start(trick: Pick<ActiveTrick, 'id' | 'direction'>): void {
    this.#active = { ...trick, progress: 0 };
  }

  step(seconds: number): void {
    if (!this.#active) {
      return;
    }
    const { id, progress } = this.#active;
    const next = progress + seconds / this.#config.seconds[id];
    if (next >= 1 - 1e-9) {
      this.#finished.push(id);
      this.#active = undefined;
    } else {
      this.#active = { ...this.#active, progress: next };
    }
  }

  /** Ends the flight. Returns the finished tricks, or undefined if one was cut short. */
  land(): readonly TrickId[] | undefined {
    const active = this.#active;
    const finished = this.#finished;
    this.reset();
    if (!active) {
      return finished;
    }
    return active.progress >= this.#config.cleanShare ? [...finished, active.id] : undefined;
  }

  reset(): void {
    this.#active = undefined;
    this.#finished = [];
  }
}
