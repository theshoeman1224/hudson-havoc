import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { expect, it } from 'vitest';
import { PoopView } from '../../src/rendering/poopView';
import { WorldView } from '../../src/rendering/worldView';

it('falls to the ground, stays there, and never piles up without end', () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const view = new PoopView(new WorldView(scene));
  const before = scene.transformNodes.length;
  view.drop({ x: 1, y: 3, z: 2 }, 2);
  const node = scene.transformNodes.at(-1);
  view.draw(0.1);
  expect(node?.position.y).toBeGreaterThan(2);
  expect(node?.position.y).toBeLessThan(3);
  for (let frame = 0; frame < 120; frame += 1) view.draw(1 / 60);
  expect(node?.position.asArray()).toEqual([1, 2, 2]);
  expect(node?.scaling.x).toBe(node?.scaling.y);
  for (let index = 0; index < 40; index += 1) view.drop({ x: index, y: 1, z: 0 }, 0);
  expect(scene.transformNodes.length - before).toBe(12);
  engine.dispose();
});
