import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../../src/core/pose';
import { solveTwoBone } from '../../src/core/twoBone';

const ROOT = { x: 1, y: 2, z: 3 };
const distance = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

function solve(target: Vec3, bend: Vec3, upper = 0.3, lower = 0.25): { joint: Vec3; end: Vec3 } {
  const joint = { x: 0, y: 0, z: 0 };
  const end = { x: 0, y: 0, z: 0 };
  solveTwoBone(ROOT, target, bend, upper, lower, joint, end);
  return { joint, end };
}

describe('solveTwoBone', () => {
  it('reaches the target with both lengths kept and the joint on the bend side', () => {
    const target = { x: 1.1, y: 1.6, z: 3.1 };
    const { joint, end } = solve(target, { x: 0, y: 0, z: 1 });
    expect(distance(end, target)).toBeCloseTo(0);
    expect(distance(ROOT, joint)).toBeCloseTo(0.3);
    expect(distance(joint, end)).toBeCloseTo(0.25);
    expect(joint.z).toBeGreaterThan(3.1);
  });

  it('stretches straight towards a target that is too far away', () => {
    const { joint, end } = solve({ x: 1, y: 0, z: 3 }, { x: 0, y: 0, z: 1 });
    expect(end.y).toBeCloseTo(2 - 0.55);
    expect(joint).toEqual({
      x: 1,
      y: expect.closeTo(1.7) as number,
      z: expect.closeTo(3) as number,
    });
  });

  it.each([
    ['on top of the joint', ROOT, { x: 0, y: 0, z: 1 }],
    ['in line with the bend direction', { x: 1, y: 1.6, z: 3 }, { x: 0, y: -1, z: 0 }],
  ])('stays finite when the target is %s', (_, target, bend) => {
    const { joint, end } = solve(target, bend, 0.3, 0.3);
    for (const { x, y, z } of [joint, end]) {
      expect([x, y, z].every(Number.isFinite)).toBe(true);
    }
  });
});
