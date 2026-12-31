import { describe, expect, it } from 'vitest';
import { createPose, type Pose } from '../../src/core/pose';
import { ToppleWatch } from '../../src/world/toppleWatch';

function poseAt(x: number, tilt = 0): Pose {
  const pose = createPose();
  pose.position.x = x;
  pose.rotation.x = Math.sin(tilt / 2);
  pose.rotation.w = Math.cos(tilt / 2);
  return pose;
}

function rest(watch: ToppleWatch, pose: Pose): void {
  for (let step = 0; step < 60; step += 1) {
    expect(watch.step(pose)).toBe(false);
  }
}

describe('ToppleWatch', () => {
  it.each([
    ['moved', poseAt(0.5)],
    ['tipped over', poseAt(0, Math.PI / 2)],
  ])('reports an object that was %s exactly once', (_, away) => {
    const watch = new ToppleWatch(poseAt(0));
    rest(watch, poseAt(0));
    expect(watch.step(away)).toBe(true);
    rest(watch, away);
    rest(watch, poseAt(0));
    expect(watch.step(poseAt(9))).toBe(false);
  });

  it('ignores nudges and wobbling', () => {
    const watch = new ToppleWatch(poseAt(0));
    rest(watch, poseAt(0));
    rest(watch, poseAt(0.3, 0.5));
  });

  it('notices slow pushing, measured from the original place', () => {
    const watch = new ToppleWatch(poseAt(0));
    rest(watch, poseAt(0));
    const steps = Array.from({ length: 100 }, (_, step) => watch.step(poseAt(step * 0.01)));
    expect(steps.filter(Boolean)).toHaveLength(1);
  });

  it('does not count objects that are still settling when the session starts', () => {
    const watch = new ToppleWatch(poseAt(0));
    for (let step = 0; step < 50; step += 1) {
      expect(watch.step(poseAt(step * 0.1))).toBe(false);
    }
    rest(watch, poseAt(5));
    expect(watch.step(poseAt(6))).toBe(true);
  });
});
