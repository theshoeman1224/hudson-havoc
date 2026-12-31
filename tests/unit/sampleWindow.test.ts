import { describe, expect, it } from 'vitest';
import { SampleWindow } from '../../src/core/sampleWindow';

describe('SampleWindow', () => {
  it('summarizes with a nearest-rank 95th percentile', () => {
    const window = new SampleWindow(100);
    for (let value = 100; value >= 1; value -= 1) {
      window.record(value);
    }
    expect(window.summarize()).toEqual({ count: 100, mean: 50.5, p95: 95, max: 100 });
  });

  it('keeps only the most recent samples', () => {
    const window = new SampleWindow(3);
    [1000, 1, 2, 3].forEach((value) => {
      window.record(value);
    });
    expect(window.summarize()).toEqual({ count: 3, mean: 2, p95: 3, max: 3 });
  });

  it('is zero when empty', () => {
    expect(new SampleWindow(3).summarize()).toEqual({ count: 0, mean: 0, p95: 0, max: 0 });
  });

  it('rejects an invalid capacity', () => {
    expect(() => new SampleWindow(0)).toThrow(RangeError);
  });
});
