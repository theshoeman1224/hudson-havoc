import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Scene } from '@babylonjs/core/scene';
import HavokPhysics, { type HavokPhysicsWithBindings } from '@babylonjs/havok';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { SIMULATION } from '../../src/config/spikeConfig';
import { createPose, type Pose } from '../../src/core/pose';
import { HavokPhysicsWorld } from '../../src/physics/havokPhysicsWorld';
import type { BodyDescriptor, PhysicsBodyHandle } from '../../src/physics/physicsWorld';
import { createDynamicObjects, createStaticObjects } from '../../src/spike/spikeLayout';

const BALL: BodyDescriptor = {
  shape: { kind: 'sphere', radius: 0.5 },
  mass: 1,
  position: { x: 0, y: 10, z: 0 },
};

let havok: HavokPhysicsWithBindings;
let engine: NullEngine;
let scene: Scene;
let world: HavokPhysicsWorld;

beforeAll(async () => {
  const path = createRequire(import.meta.url).resolve('@babylonjs/havok/lib/esm/HavokPhysics.wasm');
  const file = readFileSync(path);
  const wasmBinary = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
  havok = await HavokPhysics({ wasmBinary });
});

beforeEach(() => {
  engine = new NullEngine();
  scene = new Scene(engine);
  world = new HavokPhysicsWorld(scene, havok, SIMULATION.gravity);
});

afterEach(() => {
  world.dispose();
  scene.dispose();
  engine.dispose();
});

function poseOf(body: PhysicsBodyHandle): Pose {
  const pose = createPose();
  body.readPose(pose);
  return pose;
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
    const fallen = 10 - poseOf(ball).position.y;
    // One second of free fall is 4.905 m; discrete integration adds at most one step of velocity.
    expect(fallen).toBeGreaterThan(4.8);
    expect(fallen).toBeLessThan(5.1);
  });

  it('is not advanced by rendering the scene', () => {
    new FreeCamera('camera', Vector3.Zero(), scene);
    const ball = world.createBody(BALL);
    run(1);
    const before = poseOf(ball);
    for (let frame = 0; frame < 30; frame += 1) {
      scene.render();
    }
    expect(poseOf(ball)).toEqual(before);
  });

  it('starts bodies at their descriptor pose', () => {
    const half = Math.SQRT1_2;
    const body = world.createBody({
      ...BALL,
      position: { x: 1, y: 2, z: 3 },
      rotation: { x: half, y: 0, z: 0, w: half },
    });
    // After a step the pose is read back from Havok, not from the descriptor.
    run(1);
    const { position, rotation } = poseOf(body);
    expect(position.x).toBeCloseTo(1);
    expect(position.y).toBeCloseTo(2, 1);
    expect(position.z).toBeCloseTo(3);
    expect(rotation.x).toBeCloseTo(half);
    expect(rotation.w).toBeCloseTo(half);
  });

  it('rests a falling box on a static collider', () => {
    world.createBody({
      shape: { kind: 'box', size: { x: 10, y: 1, z: 10 } },
      mass: null,
      position: { x: 0, y: -0.5, z: 0 },
    });
    const box = world.createBody({
      shape: { kind: 'box', size: { x: 1, y: 1, z: 1 } },
      mass: 5,
      position: { x: 0, y: 3, z: 0 },
    });
    run(240);
    expect(poseOf(box).position.y).toBeCloseTo(0.5, 1);
  });

  it('contains every spike body and replays identically', () => {
    const simulate = (): Pose[] => {
      createStaticObjects().forEach(({ body }) => world.createBody(body));
      const bodies = createDynamicObjects(60).map(({ body }) => world.createBody(body));
      run(600);
      return bodies.map(poseOf);
    };
    const first = simulate();
    for (const { position } of first) {
      expect(position.y).toBeGreaterThan(0.3);
      expect(Math.abs(position.x)).toBeLessThan(20);
      expect(Math.abs(position.z)).toBeLessThan(20);
    }

    world.dispose();
    world = new HavokPhysicsWorld(scene, havok, SIMULATION.gravity);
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
    expect(scene.transformNodes).toHaveLength(0);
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
  ])('rejects a body with %s', (_, override) => {
    expect(() => world.createBody({ ...BALL, ...override })).toThrow(RangeError);
  });
});
