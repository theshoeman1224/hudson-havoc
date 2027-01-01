import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { PICKUP_KINDS } from '../../src/pickups/pickup';
import { PickupView } from '../../src/rendering/pickupView';

let scene: Scene;
beforeEach(() => {
  scene = new Scene(new NullEngine());
});
afterEach(() => {
  scene.getEngine().dispose();
});

it('draws what is there above the ground, and lets go of what was taken', () => {
  const view = new PickupView(scene);
  const pickups = PICKUP_KINDS.map((kind, index) => ({ id: kind, kind, x: index * 9, y: 5, z: 0 }));
  const drawn = (): number => scene.meshes.filter(({ isAnInstance }) => isAnInstance).length;
  for (let round = 0; round < 3; round += 1) {
    for (let frame = 0; frame < 60; frame += 1) view.draw(pickups, 1 / 60);
    expect(drawn()).toBe(pickups.length);
    for (const mesh of scene.meshes.filter(({ isAnInstance }) => isAnInstance)) {
      mesh.computeWorldMatrix(true);
      const { minimumWorld } = mesh.getBoundingInfo().boundingBox;
      expect(minimumWorld.y).toBeGreaterThan(5);
      expect(mesh.scaling.y).toBe(1);
    }
    for (let frame = 0; frame < 60; frame += 1) view.draw([], 1 / 60);
    expect(drawn()).toBe(0);
  }
  expect(scene.meshes).toHaveLength(PICKUP_KINDS.length);
});
