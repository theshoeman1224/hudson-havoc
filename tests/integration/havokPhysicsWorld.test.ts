import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SIMULATION } from '../../src/config/gameConfig';
import { createPose, type Pose, type Vec3 } from '../../src/core/pose';
import type { HavokPhysicsWorld } from '../../src/physics/havokPhysicsWorld';
import {
  createRayHit,
  type BodyDescriptor,
  type PhysicsBodyHandle,
} from '../../src/physics/physicsWorld';
import { BLOCK_SIZE, createProps, createStaticObjects } from '../../src/world/testBlock';
import { createPhysicsHarness, type PhysicsHarness } from './physicsHarness';

const BALL: BodyDescriptor = {
  shape: { kind: 'sphere', radius: 0.5 },
  mass: 1,
  position: { x: 0, y: 20, z: 0 },
};
const FLOOR: BodyDescriptor = {
  shape: { kind: 'box', size: { x: 10, y: 1, z: 10 } },
  mass: null,
  position: { x: 0, y: -0.5, z: 0 },
};

let harness: PhysicsHarness;
let world: HavokPhysicsWorld;

beforeEach(async () => {
  harness = await createPhysicsHarness();
  world = harness.world;
});

afterEach(() => {
  harness.dispose();
});

function poseOf(body: PhysicsBodyHandle): Pose {
  const pose = createPose();
  body.readPose(pose);
  return pose;
}

function velocityOf(body: PhysicsBodyHandle): Vec3 {
  const velocity = { x: 0, y: 0, z: 0 };
  body.readVelocity(velocity);
  return velocity;
}

function run(steps: number): void {
  for (let step = 0; step < steps; step += 1) {
    world.step(SIMULATION.stepSeconds);
  }
}

describe('HavokPhysicsWorld', () => {
  it('advances exactly the requested time under gravity', () => {
    const ball = world.createBody(BALL);
    run(60);
    // One second of free fall is g / 2; discrete integration adds at most one step of velocity.
    const expected = -SIMULATION.gravity.y / 2;
    const fallen = 20 - poseOf(ball).position.y;
    expect(Math.abs(fallen - expected)).toBeLessThan(0.35);
  });

  it('is not advanced by rendering the scene', () => {
    new FreeCamera('camera', Vector3.Zero(), harness.scene);
    const ball = world.createBody(BALL);
    run(1);
    const before = poseOf(ball);
    for (let frame = 0; frame < 30; frame += 1) {
      harness.scene.render();
    }
    expect(poseOf(ball)).toEqual(before);
  });

  it('starts bodies with their descriptor pose and velocity', () => {
    const half = Math.SQRT1_2;
    const body = world.createBody({
      ...BALL,
      position: { x: 1, y: 2, z: 3 },
      rotation: { x: half, y: 0, z: 0, w: half },
      linearVelocity: { x: 6, y: 0, z: 0 },
    });
    // After a step the state is read back from Havok, not from the descriptor.
    run(1);
    const { position, rotation } = poseOf(body);
    expect(position.x).toBeCloseTo(1.1);
    expect(position.y).toBeCloseTo(2, 1);
    expect(position.z).toBeCloseTo(3);
    expect(rotation.x).toBeCloseTo(half);
    expect(rotation.w).toBeCloseTo(half);
    expect(velocityOf(body).x).toBeCloseTo(6);
  });

  it('rests a falling box on a static collider', () => {
    world.createBody(FLOOR);
    const box = world.createBody({
      shape: { kind: 'box', size: { x: 1, y: 1, z: 1 } },
      mass: 5,
      position: { x: 0, y: 3, z: 0 },
    });
    run(240);
    expect(poseOf(box).position.y).toBeCloseTo(0.5, 1);
  });

  it('keeps a character upright, frictionless and awake', () => {
    world.createBody(FLOOR);
    const character = world.createBody({
      shape: { kind: 'capsule', radius: 0.35, height: 1.7 },
      mass: 80,
      position: { x: -4, y: 0.86, z: 0 },
      character: true,
    });
    run(300);
    character.setVelocity({ x: 2, y: 0, z: 0 });
    run(60);
    const { position, rotation } = poseOf(character);
    expect(position.x).toBeCloseTo(-2, 1);
    expect(position.y).toBeCloseTo(0.85, 1);
    expect(rotation.w).toBeCloseTo(1);
  });

  it('casts rays with point, normal, fraction and filters', () => {
    world.createBody(FLOOR);
    const ball = world.createBody({ ...BALL, position: { x: 0, y: 5, z: 0 } });
    const from = { x: 0, y: 10, z: 0 };
    const to = { x: 0, y: -10, z: 0 };
    const hit = createRayHit();

    expect(world.castRay(from, to, hit)).toBe(true);
    expect(hit.point.y).toBeCloseTo(5.5);
    for (const filter of [{ ignore: ball }, { staticOnly: true }]) {
      expect(world.castRay(from, to, hit, filter)).toBe(true);
      expect(hit.point.y).toBeCloseTo(0);
      expect(hit.normal.y).toBeCloseTo(1);
      expect(hit.fraction).toBeCloseTo(0.5);
    }
    expect(world.castRay({ ...from, x: 50 }, { ...to, x: 50 }, hit)).toBe(false);
  });

  it('reports whether a shape has room', () => {
    world.createBody(FLOOR);
    const shape = { kind: 'capsule', radius: 0.35, height: 1.7 } as const;
    const shapes = world.nativeObjectCounts().shapes;
    expect(world.isClear(shape, { x: 0, y: 1, z: 0 })).toBe(true);
    expect(world.isClear(shape, { x: 0, y: 0.7, z: 0 })).toBe(false);
    expect(world.nativeObjectCounts().shapes).toBe(shapes);
  });

  it('contains every prop and replays identically', () => {
    const simulate = (): Pose[] => {
      createStaticObjects().forEach(({ body }) => world.createBody(body));
      const bodies = createProps(100).map(({ body }) => world.createBody(body));
      run(400);
      return bodies.map(poseOf);
    };
    const first = simulate();
    for (const { position } of first) {
      expect(position.y).toBeGreaterThan(0.3);
      expect(Math.abs(position.x)).toBeLessThan(BLOCK_SIZE / 2);
      expect(Math.abs(position.z)).toBeLessThan(BLOCK_SIZE / 2);
    }
    world = harness.replaceWorld();
    expect(simulate()).toEqual(first);
  });

  it('releases native bodies and shapes', () => {
    const baseline = world.nativeObjectCounts();
    const ball = world.createBody(BALL);
    world.createBody({ ...BALL, position: { x: 3, y: 10, z: 0 } });
    run(1);
    expect(world.nativeObjectCounts().bodies).toBe(baseline.bodies + 2);
    ball.dispose();
    ball.dispose();
    expect(world.nativeObjectCounts().bodies).toBe(baseline.bodies + 1);
    world.dispose();
    world.dispose();
    expect(world.nativeObjectCounts()).toEqual(baseline);
    expect(harness.scene.transformNodes).toHaveLength(0);
  });

  it('refuses use after disposal', () => {
    world.dispose();
    expect(() => {
      world.step(SIMULATION.stepSeconds);
    }).toThrow(/disposed/);
    expect(() => world.createBody(BALL)).toThrow(/disposed/);
  });

  it.each<[string, Partial<BodyDescriptor>]>([
    ['zero mass', { mass: 0 }],
    ['non-finite position', { position: { x: Number.NaN, y: 0, z: 0 } }],
    ['zero radius', { shape: { kind: 'sphere', radius: 0 } }],
    ['negative box size', { shape: { kind: 'box', size: { x: 1, y: -1, z: 1 } } }],
    ['capsule shorter than its ends', { shape: { kind: 'capsule', radius: 1, height: 1.5 } }],
  ])('rejects a body with %s', (_, override) => {
    expect(() => world.createBody({ ...BALL, ...override })).toThrow(RangeError);
  });
});
