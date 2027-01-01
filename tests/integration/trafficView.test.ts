import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { PoseTrack } from '../../src/core/poseTrack';
import { TrafficView } from '../../src/rendering/trafficView';
import type { Vehicle } from '../../src/traffic/trafficSimulation';

let scene: Scene;
beforeEach(() => {
  scene = new Scene(new NullEngine());
});
afterEach(() => {
  scene.getEngine().dispose();
});

it('lets only the vehicle that honks hop, for a moment', () => {
  const view = new TrafficView(scene);
  const vehicles = [1, 2].map((id): Vehicle => ({
    id,
    kind: 'wagon',
    paint: 0,
    speed: 0,
    track: new PoseTrack(),
  }));
  const heights = (): number[] =>
    scene.meshes.filter(({ isAnInstance }) => isAnInstance).map(({ position }) => position.y);
  view.draw(vehicles, 1, 1 / 60);
  expect(heights()).toEqual([0, 0]);
  view.honk(2);
  let highest = 0;
  for (let frame = 0; frame < 60; frame += 1) {
    view.draw(vehicles, 1, 1 / 60);
    const [first = 0, second = 0] = heights();
    expect(first).toBe(0);
    expect(second).toBeGreaterThanOrEqual(0);
    highest = Math.max(highest, second);
  }
  expect(highest).toBeGreaterThan(0.15);
  expect(heights()).toEqual([0, 0]);
});
