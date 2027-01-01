export interface StickConfig {
  /** Thumb travel for full steering, in CSS pixels. */
  readonly radius: number;
  /** Fraction of the travel that is ignored, so a resting thumb does not steer. */
  readonly deadZone: number;
  /** Above 1 makes small movements gentler while keeping full lock reachable. */
  readonly curve: number;
  readonly throttle: PedalTravel;
  readonly brake: PedalTravel;
}

/**
 * Vertical thumb travel that presses and releases a pedal, in CSS pixels. Releasing later than
 * pressing keeps the pedal steady while the thumb moves sideways to steer.
 */
export interface PedalTravel {
  readonly press: number;
  readonly release: number;
}

export type Pedal = 'throttle' | 'brake';

/** Converts horizontal thumb travel into steering from -1 to 1. */
export function steerFromTravel(travel: number, config: StickConfig): number {
  const amount = Math.min(Math.abs(travel) / config.radius, 1);
  if (amount <= config.deadZone) {
    return 0;
  }
  const active = (amount - config.deadZone) / (1 - config.deadZone);
  return Math.sign(travel) * active ** config.curve;
}

/** Up (negative travel, as on screen) goes and down brakes. `held` is the pedal pressed before. */
export function pedalFromTravel(
  travel: number,
  held: Pedal | undefined,
  { throttle, brake }: StickConfig,
): Pedal | undefined {
  if (-travel > (held === 'throttle' ? throttle.release : throttle.press)) {
    return 'throttle';
  }
  const brakeThreshold = held === 'brake' ? brake.release : brake.press;
  return travel > brakeThreshold ? 'brake' : undefined;
}
