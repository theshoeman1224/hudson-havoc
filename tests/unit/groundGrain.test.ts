import { describe, expect, it } from 'vitest';
import { grainPattern } from '../../src/rendering/groundGrain';

describe('grainPattern', () => {
  const pattern = grainPattern();

  it('varies visibly, but never enough to change the color of the ground', () => {
    const mean = pattern.reduce((sum, value) => sum + value, 0) / pattern.length;
    expect(mean).toBeCloseTo(1, 1);
    const spread = Math.sqrt(
      pattern.reduce((sum, value) => sum + (value - mean) ** 2, 0) / pattern.length,
    );
    expect(spread).toBeGreaterThan(0.01);
    expect(spread).toBeLessThan(0.08);
  });

  it('leaves the corner alone, which colors everything that is not ground', () => {
    const size = Math.sqrt(pattern.length);
    expect([0, size - 1, (size - 1) * size, size * size - 1].map((at) => pattern[at])).toEqual([
      1, 1, 1, 1,
    ]);
  });
});
