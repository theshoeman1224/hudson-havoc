import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Scene } from '@babylonjs/core/scene';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CHARACTER_IDS, COSTUME_IDS } from '../../src/config/costumes';
import { RIDER } from '../../src/config/gameConfig';
import { RiderAnimator } from '../../src/player/riderAnimator';
import { RiderRig } from '../../src/rendering/character/riderRig';

const MAX_VERTICES = 16_000;

let engine: NullEngine;
let scene: Scene;
let rig: RiderRig;

beforeEach(() => {
  engine = new NullEngine();
  scene = new Scene(engine);
  rig = new RiderRig(scene, new StandardMaterial('test', scene), {
    character: 'man',
    costume: COSTUME_IDS[0],
  });
  rig.apply(new RiderAnimator().pose, true);
});

afterEach(() => {
  scene.dispose();
  engine.dispose();
});

function mesh(name: string): AbstractMesh {
  const found = scene.getMeshByName(name);
  if (!found) {
    throw new Error(`No mesh ${name}`);
  }
  return found;
}

function boundsOf(name: string) {
  const target = mesh(name);
  target.computeWorldMatrix(true);
  const { minimumWorld, maximumWorld } = target.getBoundingInfo().boundingBox;
  return { min: minimumWorld.clone(), max: maximumWorld.clone() };
}

const LIMBS = ['upper-arm', 'forearm', 'thigh', 'shin', 'shoe'].flatMap((name) => [
  name,
  `${name}-right`,
]);

const outfits = CHARACTER_IDS.flatMap((character) =>
  COSTUME_IDS.map((costume) => ({ character, costume })),
);
describe.each(outfits)('$character in $costume', ({ character, costume: id }) => {
  beforeEach(() => {
    rig.setAppearance({ character, costume: id });
    rig.apply(new RiderAnimator().pose, true);
  });

  it('leaves the person visible: face in front, arms at the sides, legs below', () => {
    const suit = boundsOf(`costume-${id}`);
    // The face must poke out of the foam where the hole is, not be buried in it.
    const head = boundsOf('head');
    const foamInFrontOfFace = suit.max.z - head.max.z;
    expect(foamInFrontOfFace).toBeLessThan(0.02);
    expect(boundsOf('forearm').min.x).toBeLessThan(-0.3);
    expect(boundsOf('forearm-right').max.x).toBeGreaterThan(0.3);
    expect(boundsOf('forearm').max.z).toBeGreaterThan(suit.max.z);
    for (const shin of ['shin', 'shin-right']) {
      expect(boundsOf(shin).min.y).toBeLessThan(suit.min.y - 0.15);
    }
  });

  it('is about as big as the shared crash body', () => {
    const { min, max } = boundsOf(`costume-${id}`);
    // A jacket ends at the waist. Include hair and legs when there is no foam shell.
    if (id === 'rocker' || id === 'emo') {
      const head = boundsOf('head');
      max.maximizeInPlace(head.max);
      min.minimizeInPlace(head.min);
      min.minimizeInPlace(boundsOf('thigh').min);
    }
    const { size, centerY } = RIDER.riderWreck;
    expect(Math.abs((min.y + max.y) / 2 - centerY)).toBeLessThan(0.1);
    expect(max.y - min.y).toBeLessThan(size.y + 0.15);
    expect(max.x - min.x).toBeLessThan(size.x + 0.3);
  });

  it('stays within the vertex budget for phones', () => {
    const total = scene.meshes.reduce((sum, { name }) => sum + mesh(name).getTotalVertices(), 0);
    expect(total).toBeLessThan(MAX_VERTICES);
  });
});

it('moves arms and legs identically in every costume', () => {
  const poseOf = (): number[] => {
    const animator = new RiderAnimator();
    for (let step = 0; step < 40; step += 1) {
      animator.ride(
        { speed: 9, turnRate: 1.2, grounded: step > 20, verticalSpeed: -4, tuck: 0 },
        1 / 60,
      );
    }
    rig.apply(animator.pose, true);
    return LIMBS.flatMap((name) => [...mesh(name).computeWorldMatrix(true).asArray()]);
  };
  const [first, ...others] = outfits.map((appearance) => {
    rig.setAppearance(appearance);
    return poseOf();
  });
  for (const other of others) {
    expect(other).toEqual(first);
  }
});

it('does not leak meshes, geometry or materials when switching back and forth', () => {
  const count = () => [scene.meshes, scene.geometries, scene.materials].map((list) => list.length);
  const before = count();
  for (let round = 0; round < 10; round += 1) {
    for (const appearance of outfits) {
      rig.setAppearance(appearance);
    }
  }
  expect(count()).toEqual(before);
});

it('shows a shocked face only during a crash', () => {
  const visible = () => ['smile', 'shock'].map((name) => mesh(name).isVisible);
  expect(visible()).toEqual([true, false]);
  rig.setShocked(true);
  expect(visible()).toEqual([false, true]);
  rig.setAppearance({ character: 'woman', costume: 'rocker' });
  expect(visible()).toEqual([false, true]);
});

it.each(['hot-dog', 'pickle'] as const)('shows black hair in the %s face opening', (costume) => {
  rig.setAppearance({ character: 'woman', costume });
  const head = mesh('head');
  const colors = head.getVerticesData('color') ?? [];
  const positions = head.getVerticesData('position') ?? [];
  let fringe = 0;
  for (let i = 0; i < colors.length; i += 4) {
    const [r, g, b] = Array.from(colors.slice(i, i + 3), (channel) => Math.round(channel * 255));
    const y = positions[(i / 4) * 3 + 1] ?? 0;
    if (r === 17 && g === 17 && b === 24 && y > 0.83) fringe++;
  }
  expect(fringe).toBeGreaterThan(10);
});
