import { describe, expect, it } from 'vitest';
import { HICCUPS } from '../../src/config/gameConfig';
import { createRandom } from '../../src/core/random';
import { NEUTRAL_INPUT } from '../../src/input/inputSnapshot';
import { PICKUP_REMARKS } from '../../src/player/riderRemarks';
import { Hiccups } from '../../src/scooter/hiccups';

const DT = 1 / 60;
const create = (): Hiccups => new Hiccups(HICCUPS, createRandom(3));

describe('Hiccups', () => {
  it('come at uneven times for a while, and only after a beer', () => {
    const hiccups = create();
    expect(hiccups.step(DT)).toBe(false);
    hiccups.start();
    const times: number[] = [];
    for (let step = 1; step <= 60 * 30; step += 1) {
      if (hiccups.step(DT)) times.push(step * DT);
    }
    expect(times.length).toBeGreaterThanOrEqual(5);
    expect(times.at(-1)).toBeLessThan(HICCUPS.seconds);
    const gaps = times.map((time, index) => time - (times[index - 1] ?? 0));
    const [shortest, longest] = HICCUPS.gapSeconds;
    for (const gap of gaps) {
      expect(gap).toBeGreaterThan(shortest - DT);
      expect(gap).toBeLessThan(longest + 2 * DT);
    }
    expect(new Set(gaps.map((gap) => gap.toFixed(1))).size).toBeGreaterThan(2);
  });

  it('sway to both sides while riding, and leave the rider in charge', () => {
    const hiccups = create();
    expect(hiccups.drive(NEUTRAL_INPUT, 10)).toBe(NEUTRAL_INPUT);
    hiccups.start();
    const steer: number[] = [];
    for (let step = 0; step < 60 * 4; step += 1) {
      hiccups.step(DT);
      steer.push(hiccups.drive(NEUTRAL_INPUT, 10).steer);
      expect(hiccups.drive({ ...NEUTRAL_INPUT, steer: 1 }, 10).steer).toBeGreaterThan(0.5);
      expect(hiccups.drive({ ...NEUTRAL_INPUT, steer: 1 }, 10).steer).toBeLessThanOrEqual(1);
    }
    expect(Math.max(...steer)).toBeGreaterThan(0.2);
    expect(Math.min(...steer)).toBeLessThan(-0.2);
    // On average the scooter keeps its course: what it has turned so far goes to both sides equally.
    let turned = 0;
    const courses = steer.map((pull) => (turned += pull));
    expect(Math.max(...courses) / -Math.min(...courses)).toBeCloseTo(1, 0);
    // Somebody who stands still is not turned around.
    expect(hiccups.drive(NEUTRAL_INPUT, 0)).toBe(NEUTRAL_INPUT);
  });
});

describe('remarks of the rider', () => {
  it('are short enough to read while riding, and start with the one about driving', () => {
    for (const texts of Object.values(PICKUP_REMARKS)) {
      expect(new Set(texts).size).toBe(texts.length);
      for (const text of texts) expect(text.length, text).toBeLessThanOrEqual(70);
    }
    expect(PICKUP_REMARKS.beer?.[0]).toContain('drink and drive');
  });
});
