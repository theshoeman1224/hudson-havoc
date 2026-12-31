import { describe, expect, it } from 'vitest';
import { FixedStepClock } from '../../src/core/fixedStepClock';

const STEP = 1 / 60;

function totalSteps(clock: FixedStepClock, frameSeconds: number, frames: number): number {
  let total = 0;
  for (let frame = 0; frame < frames; frame += 1) {
    total += clock.advance(frameSeconds);
  }
  return total;
}

describe('FixedStepClock', () => {
  it.each([24, 30, 60, 90, 120, 144])('runs 600 steps in ten seconds at %i FPS', (fps) => {
    const clock = new FixedStepClock({ stepSeconds: STEP, maxStepsPerFrame: 5 });
    expect(totalSteps(clock, 1 / fps, fps * 10)).toBe(600);
  });

  it('drops excess time after a stall instead of deferring it', () => {
    const clock = new FixedStepClock({ stepSeconds: STEP, maxStepsPerFrame: 5 });
    expect(clock.advance(30)).toBe(5);
    expect(clock.alpha).toBe(0);
    expect(clock.advance(STEP)).toBe(1);
  });

  it('reports interpolation progress between steps', () => {
    const clock = new FixedStepClock({ stepSeconds: 0.5, maxStepsPerFrame: 5 });
    expect(clock.advance(0.625)).toBe(1);
    expect(clock.alpha).toBeCloseTo(0.25);
    clock.reset();
    expect(clock.alpha).toBe(0);
  });

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])('ignores elapsed time of %s', (value) => {
    const clock = new FixedStepClock({ stepSeconds: STEP, maxStepsPerFrame: 5 });
    expect(clock.advance(value)).toBe(0);
    expect(clock.advance(STEP)).toBe(1);
  });

  it.each([
    { stepSeconds: 0, maxStepsPerFrame: 5 },
    { stepSeconds: Number.NaN, maxStepsPerFrame: 5 },
    { stepSeconds: STEP, maxStepsPerFrame: 0 },
    { stepSeconds: STEP, maxStepsPerFrame: 1.5 },
  ])('rejects invalid options %o', (options) => {
    expect(() => new FixedStepClock(options)).toThrow(RangeError);
  });
});
