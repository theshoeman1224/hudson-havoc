import { describe, expect, it } from 'vitest';
import { HANDLING } from '../../src/config/gameConfig';
import { NEUTRAL_INPUT, type InputSnapshot } from '../../src/input/inputSnapshot';
import {
  assertValidHandling,
  rideInAir,
  rideOnGround,
  type RideMotion,
} from '../../src/scooter/handling';

const UP = { x: 0, y: 1, z: 0 };

function ride(motion: RideMotion, input: Partial<InputSnapshot>, seconds: number, dt = 1 / 60) {
  for (let step = 0; step < Math.round(seconds / dt); step += 1) {
    rideOnGround(motion, { ...NEUTRAL_INPUT, ...input }, UP, HANDLING, dt);
  }
  return motion;
}

const moving = (z: number, x = 0): RideMotion => ({ heading: 0, velocity: { x, y: 0, z } });

describe('rideOnGround', () => {
  it('reaches the same speed at different step rates', () => {
    const coarse = ride(moving(0), { throttle: 1 }, 1, 1 / 30);
    const fine = ride(moving(0), { throttle: 1 }, 1, 1 / 120);
    expect(coarse.velocity.z).toBeCloseTo(HANDLING.acceleration);
    expect(fine.velocity.z).toBeCloseTo(coarse.velocity.z);
  });

  it('coasts to a complete stop and stays there', () => {
    expect(ride(moving(5), {}, 4).velocity.z).toBe(0);
  });

  it('kills sideways sliding but keeps forward speed', () => {
    const { velocity } = ride(moving(HANDLING.maxSpeed, 5), { throttle: 1 }, 1);
    expect(Math.abs(velocity.x)).toBeLessThan(0.01);
    expect(velocity.z).toBeCloseTo(HANDLING.maxSpeed);
  });

  it('can turn on the spot, and turns more tightly when slow', () => {
    expect(ride(moving(0), { steer: 1 }, 1).heading).toBeGreaterThan(0.5);
    const slow = ride(moving(3), { steer: 1, throttle: 3 / HANDLING.maxSpeed }, 1).heading;
    const fast = ride(moving(HANDLING.maxSpeed), { steer: 1, throttle: 1 }, 1).heading;
    expect(slow).toBeGreaterThan(fast);
  });

  it('steers the other way in reverse, like a real vehicle', () => {
    expect(ride(moving(-3), { steer: 1, brake: 1 }, 0.5).heading).toBeLessThan(0);
  });

  it('follows the slope of the ground', () => {
    const normal = { x: 0, y: Math.cos(0.3), z: -Math.sin(0.3) };
    const motion = moving(10);
    rideOnGround(motion, { ...NEUTRAL_INPUT, throttle: 1 }, normal, HANDLING, 1 / 60);
    expect(motion.velocity.y / motion.velocity.z).toBeCloseTo(Math.tan(0.3));
  });
});

describe('rideInAir', () => {
  it('turns the rider more than the flight path, without changing speed', () => {
    const motion = moving(10);
    rideInAir(motion, { ...NEUTRAL_INPUT, steer: 1, throttle: 1 }, HANDLING, 0.5);
    const path = Math.atan2(motion.velocity.x, motion.velocity.z);
    expect(path).toBeGreaterThan(0);
    expect(motion.heading).toBeGreaterThan(path);
    expect(Math.hypot(motion.velocity.x, motion.velocity.z)).toBeCloseTo(10);
  });
});

describe('assertValidHandling', () => {
  it.each([Number.NaN, -1])('rejects %s', (maxSpeed) => {
    expect(() => {
      assertValidHandling({ ...HANDLING, maxSpeed });
    }).toThrow(/maxSpeed/);
  });
});
