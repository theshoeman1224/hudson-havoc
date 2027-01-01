import type { InputSnapshot } from './inputSnapshot';
import type { InputSource } from './inputSource';

const STEPS_PER_SECOND = 60;
const CYCLE_SECONDS = 10;
const JUMP_SECONDS = new Set([4, 8]);

/**
 * Fixed ride for performance measurements: straight over the ramps, then weaving. It depends only
 * on the step count, so every device simulates the same thing.
 */
export class ScriptedInput implements InputSource {
  #step = 0;

  consume(): InputSnapshot {
    const seconds = (this.#step / STEPS_PER_SECOND) % CYCLE_SECONDS;
    this.#step += 1;
    let steer = 0;
    if (seconds >= 5 && seconds < 6) steer = 1;
    else if (seconds >= 7.5 && seconds < 9) steer = -1;
    return { steer, throttle: 1, brake: 0, jumpPressed: JUMP_SECONDS.has(seconds) };
  }

  release(): void {
    // Nothing is held: the script is a pure function of the step count.
  }
}
