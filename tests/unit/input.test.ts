import { describe, expect, it } from 'vitest';
import { TOUCH_STICK } from '../../src/config/gameConfig';
import { NEUTRAL_INPUT, type InputSnapshot } from '../../src/input/inputSnapshot';
import { CombinedInput, type InputSource } from '../../src/input/inputSource';
import { ScriptedInput } from '../../src/input/scriptedInput';
import { pedalFromTravel, steerFromTravel } from '../../src/input/thumbStick';

describe('steerFromTravel', () => {
  it('ignores a resting thumb and starts smoothly outside the dead zone', () => {
    const edge = TOUCH_STICK.radius * TOUCH_STICK.deadZone;
    expect(steerFromTravel(edge, TOUCH_STICK)).toBe(0);
    expect(steerFromTravel(-edge, TOUCH_STICK)).toBe(0);
    expect(steerFromTravel(edge + 1, TOUCH_STICK)).toBeLessThan(0.05);
  });

  it('reaches exactly full lock at the radius and beyond, in both directions', () => {
    expect(steerFromTravel(TOUCH_STICK.radius, TOUCH_STICK)).toBe(1);
    expect(steerFromTravel(-500, TOUCH_STICK)).toBe(-1);
  });

  it('is symmetric and always increases with travel', () => {
    let previous = 0;
    for (let travel = 10; travel <= TOUCH_STICK.radius; travel += 5) {
      const steer = steerFromTravel(travel, TOUCH_STICK);
      expect(steer).toBeGreaterThan(previous);
      expect(steerFromTravel(-travel, TOUCH_STICK)).toBeCloseTo(-steer);
      previous = steer;
    }
  });
});

describe('pedalFromTravel', () => {
  const { throttle, brake } = TOUCH_STICK;

  it('goes when pushed up, brakes when pulled down and ignores a resting thumb', () => {
    expect(pedalFromTravel(-throttle.press - 1, undefined, TOUCH_STICK)).toBe('throttle');
    expect(pedalFromTravel(brake.press + 1, undefined, TOUCH_STICK)).toBe('brake');
    expect(pedalFromTravel(-throttle.press, undefined, TOUCH_STICK)).toBeUndefined();
    expect(pedalFromTravel(brake.press, undefined, TOUCH_STICK)).toBeUndefined();
  });

  it('keeps a pressed pedal until the thumb is nearly back', () => {
    expect(pedalFromTravel(-throttle.release - 1, 'throttle', TOUCH_STICK)).toBe('throttle');
    expect(pedalFromTravel(-throttle.release, 'throttle', TOUCH_STICK)).toBeUndefined();
    expect(pedalFromTravel(brake.release + 1, 'brake', TOUCH_STICK)).toBe('brake');
    expect(pedalFromTravel(brake.release, 'brake', TOUCH_STICK)).toBeUndefined();
  });

  it('switches straight from one pedal to the other', () => {
    expect(pedalFromTravel(40, 'throttle', TOUCH_STICK)).toBe('brake');
    expect(pedalFromTravel(-40, 'brake', TOUCH_STICK)).toBe('throttle');
  });
});

class FakeSource implements InputSource {
  released = 0;
  readonly #inputs: Partial<InputSnapshot>[];

  constructor(...inputs: Partial<InputSnapshot>[]) {
    this.#inputs = inputs;
  }

  consume(): InputSnapshot {
    return { ...NEUTRAL_INPUT, ...this.#inputs.shift() };
  }

  release(): void {
    this.released += 1;
  }
}

describe('CombinedInput', () => {
  it('merges devices within the valid range', () => {
    const input = new CombinedInput([
      new FakeSource({ steer: 1, throttle: 0.4 }),
      new FakeSource({ steer: 0.5, throttle: 1, brake: 1 }),
    ]);
    expect(input.consume()).toEqual({ steer: 1, throttle: 1, brake: 1, jumpPressed: false });
  });

  it('reports simultaneous jump presses only once', () => {
    const input = new CombinedInput([
      new FakeSource({ jumpPressed: true }),
      new FakeSource({ jumpPressed: true }),
    ]);
    expect(input.consume().jumpPressed).toBe(true);
    expect(input.consume().jumpPressed).toBe(false);
  });

  it('releases every device', () => {
    const sources = [new FakeSource(), new FakeSource()];
    new CombinedInput(sources).release();
    expect(sources.map(({ released }) => released)).toEqual([1, 1]);
  });
});

describe('ScriptedInput', () => {
  it('replays the same ride, including steering both ways and jumps', () => {
    const record = (): InputSnapshot[] => {
      const input = new ScriptedInput();
      return Array.from({ length: 1200 }, () => input.consume());
    };
    const ride = record();
    expect(record()).toEqual(ride);
    expect(new Set(ride.map(({ steer }) => steer))).toEqual(new Set([-1, 0, 1]));
    expect(ride.filter(({ jumpPressed }) => jumpPressed)).toHaveLength(4);
  });
});
