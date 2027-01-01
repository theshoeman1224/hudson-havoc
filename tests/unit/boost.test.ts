import { describe, expect, it } from 'vitest';
import { BOOST, HANDLING } from '../../src/config/gameConfig';
import { SCOOTERS } from '../../src/config/scooters';
import { NEUTRAL_INPUT } from '../../src/input/inputSnapshot';
import { Boost } from '../../src/scooter/boost';

describe('Boost', () => {
  it('changes nothing before it starts and after it has worn off', () => {
    const boost = new Boost(BOOST);
    expect(boost.tune(HANDLING)).toBe(HANDLING);
    expect(boost.drive(NEUTRAL_INPUT)).toBe(NEUTRAL_INPUT);
    boost.start();
    boost.step(BOOST.seconds + BOOST.fadeSeconds + 0.01);
    expect(boost.tune(HANDLING)).toBe(HANDLING);
  });

  it('lasts for the five seconds the user asked for, then lowers the top speed slowly', () => {
    const boost = new Boost(BOOST);
    boost.start();
    boost.step(4.99);
    expect(boost.isPushing).toBe(true);
    const highest = boost.tune(HANDLING).maxSpeed;
    expect(highest).toBeCloseTo(HANDLING.maxSpeed * (1 + BOOST.extraShare));
    boost.step(0.02);
    expect(boost.isPushing).toBe(false);
    expect(boost.tune(HANDLING).acceleration).toBe(HANDLING.acceleration);
    boost.step(BOOST.fadeSeconds / 2);
    const half = boost.tune(HANDLING).maxSpeed;
    expect(half).toBeLessThan(highest);
    expect(half).toBeGreaterThan(HANDLING.maxSpeed);
  });

  it('opens the throttle, but lets the rider brake', () => {
    const boost = new Boost(BOOST);
    boost.start();
    expect(boost.drive(NEUTRAL_INPUT).throttle).toBe(1);
    expect(boost.drive({ ...NEUTRAL_INPUT, brake: 1 })).toMatchObject({ throttle: 0, brake: 1 });
  });

  it('speeds up every scooter, within a limit, and its top speed never falls faster than it coasts', () => {
    for (const { handling } of Object.values(SCOOTERS)) {
      const boost = new Boost(BOOST);
      boost.start();
      const tuned = boost.tune(handling);
      const extra = tuned.maxSpeed - handling.maxSpeed;
      expect(extra).toBeGreaterThan(5);
      expect(extra).toBeLessThanOrEqual(BOOST.mostExtra);
      expect(tuned.acceleration).toBeGreaterThanOrEqual(handling.acceleration);
      expect(extra / BOOST.fadeSeconds).toBeLessThan(handling.coastDeceleration);
    }
  });
});
