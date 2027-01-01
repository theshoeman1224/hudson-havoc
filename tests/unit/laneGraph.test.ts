import { describe, expect, it } from 'vitest';
import { createRandom } from '../../src/core/random';
import { parseLaneGraph, Path } from '../../src/traffic/laneGraph';

const VALID = {
  version: 4,
  lanes: [
    { points: [0, 0, 0, 0, 0, 2000], speed: 800, turns: [0, 1] },
    { points: [0, 0, 3000, 0, 0, 5000], speed: 800, turns: [2] },
  ],
  turns: [
    { points: [0, 0, 2000, 0, 0, 3000], speed: 500, to: 1, priority: 0, conflicts: [1] },
    { points: [0, 0, 2000, 500, 0, 2500], speed: 300, to: 1, priority: 2, conflicts: [] },
    { points: [0, 0, 5000, 0, 0, 5500], speed: 300, to: 0, priority: 0, conflicts: [] },
  ],
};
const change = (edit: (data: typeof VALID) => void): unknown => {
  const data = structuredClone(VALID);
  edit(data);
  return data;
};

describe('Path', () => {
  const path = new Path(new Float32Array([0, 0, 0, 3, 0, 4, 3, 0, 14]), 8);
  const at = (distance: number): number[] => {
    const out = { x: 0, y: 0, z: 0 };
    path.readPoint(distance, out);
    return [out.x, out.y, out.z].map((value) => Math.round(value * 100) / 100);
  };

  it('finds points by distance, also before and behind it', () => {
    expect(path.length).toBeCloseTo(15);
    expect(at(0)).toEqual([0, 0, 0]);
    expect(at(2.5)).toEqual([1.5, 0, 2]);
    expect(at(5)).toEqual([3, 0, 4]);
    expect(at(10)).toEqual([3, 0, 9]);
    expect(at(-5)).toEqual([-3, 0, -4]);
    expect(at(17)).toEqual([3, 0, 16]);
  });

  it('rejects what nobody can drive on', () => {
    expect(() => new Path(new Float32Array([0, 0, 0]), 8)).toThrow('two complete points');
    expect(() => new Path(new Float32Array([0, 0, 0, 0, 0, 0]), 8)).toThrow('length');
    expect(() => new Path(new Float32Array([0, 0, 0, NaN, 0, 0]), 8)).toThrow('complete points');
    expect(() => new Path(new Float32Array([0, 0, 0, 3e38, 0, 3e38]), 8)).toThrow('length');
    for (const speed of [0, -1, NaN, Infinity]) {
      expect(() => new Path(new Float32Array([0, 0, 0, 1, 0, 0]), speed)).toThrow('speed');
    }
  });
});

describe('parseLaneGraph', () => {
  it('connects lanes and turns, with conflicts in both directions', () => {
    const { lanes } = parseLaneGraph(VALID, 4);
    const [first, second] = lanes[0]?.turns ?? [];
    expect(lanes).toHaveLength(2);
    expect(first?.to).toBe(lanes[1]);
    expect(first?.path.speed).toBeCloseTo(5);
    expect(second && first?.conflicts.has(second)).toBe(true);
    expect(first && second?.conflicts.has(first)).toBe(true);
  });

  it.each([
    ['nothing', null, 'expected an object'],
    ['another version', { ...VALID, version: 3 }, 'version 3'],
    ['no lanes', { ...VALID, lanes: 'x' }, 'lanes must be a list'],
    ['a missing turn', change(({ lanes }) => lanes[0]?.turns.push(9)), 'no number 9'],
    [
      'a missing lane',
      change(({ turns }) => {
        turns.forEach((t) => (t.to = 7));
      }),
      'no number 7',
    ],
    ['fractions', change(({ lanes }) => lanes[0]?.points.push(0.5, 1, 2)), 'whole numbers'],
    ['a turn against itself', change(({ turns }) => turns[1]?.conflicts.push(1)), 'itself'],
  ])('rejects %s', (_, data, problem) => {
    expect(() => parseLaneGraph(data, 4)).toThrow(problem);
  });
});

describe('createRandom', () => {
  it('repeats per seed and spreads evenly', () => {
    const [a, b, other] = [createRandom(3), createRandom(3), createRandom(4)];
    const values = Array.from({ length: 4000 }, a);
    expect(Array.from({ length: 4000 }, b)).toEqual(values);
    expect(other()).not.toBe(values[0]);
    expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...values)).toBeLessThan(1);
    expect(values.reduce((sum, value) => sum + value, 0) / 4000).toBeCloseTo(0.5, 1);
  });
});
