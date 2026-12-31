/** Device-independent player intent for one simulation step. */
export interface InputSnapshot {
  /** -1 is full left, +1 is full right. */
  readonly steer: number;
  /** 0 to 1. */
  readonly throttle: number;
  /** 0 to 1. Reverses when already stopped. */
  readonly brake: number;
  /** True for exactly one step per press. */
  readonly jumpPressed: boolean;
}

export const NEUTRAL_INPUT: InputSnapshot = { steer: 0, throttle: 0, brake: 0, jumpPressed: false };
