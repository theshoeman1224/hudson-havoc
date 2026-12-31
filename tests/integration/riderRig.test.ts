import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Scene } from '@babylonjs/core/scene';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { COSTUME_IDS } from '../../src/config/costumes';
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
  rig = new RiderRig(scene, new StandardMaterial('test', scene), COSTUME_IDS[0]);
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
  return { min: minimumWorld, max: maximumWorld };
}

const LIMBS = ['upper-arm', 'forearm', 'thigh', 'shin', 'shoe'].flatMap((name) => [
  name,
  `${name}-right`,
]);

describe.each(COSTUME_IDS)('%s costume', (id) => {
  beforeEach(() => {
    rig.setCostume(id);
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
  const [first, ...others] = COSTUME_IDS.map((id) => {
    rig.setCostume(id);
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
    for (const id of COSTUME_IDS) {
      rig.setCostume(id);
    }
  }
  expect(count()).toEqual(before);
});

it('shows a shocked face only during a crash', () => {
  const visible = () => ['smile', 'shock'].map((name) => mesh(name).isVisible);
  expect(visible()).toEqual([true, false]);
  rig.setShocked(true);
  expect(visible()).toEqual([false, true]);
});
