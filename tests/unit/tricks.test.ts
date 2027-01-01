import { describe, expect, it } from 'vitest';
import { RIDER } from '../../src/config/gameConfig';
import type { TrickId } from '../../src/core/gameEvent';
import { NEUTRAL_INPUT } from '../../src/input/inputSnapshot';
import { chooseTrick, secondsToGround, TrickFlight } from '../../src/scooter/tricks';

const config = RIDER.tricks;

function perform(flight: TrickFlight, id: TrickId, share: number): void {
  flight.start({ id, direction: 1 });
  for (let step = 0; step < 10; step += 1) {
    flight.step((config.seconds[id] * share) / 10);
  }
}

describe('chooseTrick', () => {
  it('follows the stick', () => {
    expect(chooseTrick(NEUTRAL_INPUT, config).id).toBe('tailwhip');
    expect(chooseTrick({ ...NEUTRAL_INPUT, throttle: 1 }, config).id).toBe('frontflip');
    // Somebody at full speed can still spin.
    expect(chooseTrick({ ...NEUTRAL_INPUT, throttle: 1, steer: -1 }, config).id).toBe('spin');
    expect(chooseTrick({ ...NEUTRAL_INPUT, steer: 1 }, config)).toEqual({
      id: 'spin',
      direction: 1,
    });
    expect(chooseTrick({ ...NEUTRAL_INPUT, steer: -1 }, config)).toEqual({
      id: 'spin',
      direction: -1,
    });
    expect(chooseTrick({ ...NEUTRAL_INPUT, brake: 1, steer: 1 }, config).id).toBe('backflip');
  });

  it('ignores slight steering', () => {
    expect(chooseTrick({ ...NEUTRAL_INPUT, steer: 0.2 }, config).id).toBe('tailwhip');
  });
});

describe('secondsToGround', () => {
  it('matches free fall and a symmetric jump', () => {
    expect(secondsToGround(9, 0, 18)).toBeCloseTo(1);
    expect(secondsToGround(0, 9, 18)).toBeCloseTo(1);
    expect(secondsToGround(0, -9, 18)).toBeCloseTo(0);
  });
});

describe('TrickFlight', () => {
  it('collects finished tricks and starts empty after each landing', () => {
    const flight = new TrickFlight(config);
    perform(flight, 'spin', 1);
    expect(flight.active).toBeUndefined();
    perform(flight, 'backflip', 1);
    expect(flight.land()).toEqual(['spin', 'backflip']);
    expect(flight.land()).toEqual([]);
  });

  it('forgives a nearly finished trick only', () => {
    const flight = new TrickFlight(config);
    perform(flight, 'tailwhip', config.cleanShare + 0.01);
    expect(flight.land()).toEqual(['tailwhip']);
    perform(flight, 'spin', 1);
    perform(flight, 'tailwhip', config.cleanShare - 0.01);
    expect(flight.land()).toBeUndefined();
    expect(flight.land()).toEqual([]);
  });
});
