import { describe, expect, it } from 'vitest';
import { copyPose, createPose, interpolatePose, type Pose } from '../../src/core/pose';

function poseAt(x: number, yaw: number): Pose {
  return {
    position: { x, y: 0, z: 0 },
    rotation: { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) },
  };
}

describe('interpolatePose', () => {
  it('returns the endpoints at alpha 0 and 1', () => {
    const out = createPose();
    interpolatePose(poseAt(1, 0), poseAt(3, 0.2), 0, out);
    expect(out.position.x).toBe(1);
    expect(out.rotation.w).toBeCloseTo(1);
    interpolatePose(poseAt(1, 0), poseAt(3, 0.2), 1, out);
    expect(out.position.x).toBe(3);
    expect(out.rotation.y).toBeCloseTo(Math.sin(0.1));
  });

  it('blends position and rotation halfway', () => {
    const out = createPose();
    interpolatePose(poseAt(0, 0), poseAt(2, 0.4), 0.5, out);
    expect(out.position.x).toBe(1);
    expect(2 * Math.atan2(out.rotation.y, out.rotation.w)).toBeCloseTo(0.2);
  });

  it('takes the short way round when the quaternion sign flips', () => {
    const to = poseAt(0, 0.2);
    const { x, y, z, w } = to.rotation;
    const negated: Pose = { ...to, rotation: { x: -x, y: -y, z: -z, w: -w } };
    const out = createPose();
    interpolatePose(poseAt(0, 0), negated, 0.5, out);
    expect(2 * Math.atan2(out.rotation.y, out.rotation.w)).toBeCloseTo(0.1);
  });
});

describe('copyPose', () => {
  it('copies values without sharing references', () => {
    const from = poseAt(5, 1);
    const to = createPose();
    copyPose(from, to);
    from.position.x = 9;
    expect(to.position.x).toBe(5);
    expect(to.rotation).toEqual(poseAt(0, 1).rotation);
  });
});
