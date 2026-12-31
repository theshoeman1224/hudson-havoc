// Registers Scene.enablePhysics; required for the deep-import build.
import '@babylonjs/core/Physics/joinedPhysicsEngineComponent';
import type { HavokPhysicsWithBindings } from '@babylonjs/havok';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { PhysicsMotionType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin';
import { HavokPlugin } from '@babylonjs/core/Physics/v2/Plugins/havokPlugin';
import { PhysicsBody } from '@babylonjs/core/Physics/v2/physicsBody';
import { PhysicsEngine } from '@babylonjs/core/Physics/v2/physicsEngine';
import {
  PhysicsShapeBox,
  PhysicsShapeSphere,
  type PhysicsShape,
} from '@babylonjs/core/Physics/v2/physicsShape';
import type { Scene } from '@babylonjs/core/scene';
import type { Pose, Vec3 } from '../core/pose';
import {
  assertValidBody,
  type BodyDescriptor,
  type ColliderShape,
  type NativeObjectCounts,
  type PhysicsBodyHandle,
  type PhysicsWorld,
} from './physicsWorld';

const DEFAULT_FRICTION = 0.6;
const DEFAULT_RESTITUTION = 0.1;

function createShape(shape: ColliderShape, scene: Scene): PhysicsShape {
  switch (shape.kind) {
    case 'box':
      return new PhysicsShapeBox(
        Vector3.Zero(),
        Quaternion.Identity(),
        new Vector3(shape.size.x, shape.size.y, shape.size.z),
        scene,
      );
    case 'sphere':
      return new PhysicsShapeSphere(Vector3.Zero(), shape.radius, scene);
  }
}

class HavokBody implements PhysicsBodyHandle {
  readonly #node: TransformNode;
  readonly #rotation: Quaternion;
  readonly #body: PhysicsBody;
  readonly #shape: PhysicsShape;
  readonly #onDispose: (body: HavokBody) => void;
  #disposed = false;

  constructor(descriptor: BodyDescriptor, scene: Scene, onDispose: (body: HavokBody) => void) {
    const { position, rotation, mass } = descriptor;
    this.#onDispose = onDispose;
    this.#node = new TransformNode('physics-body', scene);
    this.#node.position.set(position.x, position.y, position.z);
    this.#rotation = rotation
      ? new Quaternion(rotation.x, rotation.y, rotation.z, rotation.w).normalize()
      : Quaternion.Identity();
    this.#node.rotationQuaternion = this.#rotation;

    this.#shape = createShape(descriptor.shape, scene);
    this.#shape.material = {
      friction: descriptor.friction ?? DEFAULT_FRICTION,
      restitution: descriptor.restitution ?? DEFAULT_RESTITUTION,
    };
    const motion = mass === null ? PhysicsMotionType.STATIC : PhysicsMotionType.DYNAMIC;
    this.#body = new PhysicsBody(this.#node, motion, false, scene);
    this.#body.shape = this.#shape;
    if (mass !== null) {
      this.#body.setMassProperties({ mass });
    }
  }

  readPose(out: Pose): void {
    const { position } = this.#node;
    out.position.x = position.x;
    out.position.y = position.y;
    out.position.z = position.z;
    out.rotation.x = this.#rotation.x;
    out.rotation.y = this.#rotation.y;
    out.rotation.z = this.#rotation.z;
    out.rotation.w = this.#rotation.w;
  }

  dispose(): void {
    if (this.#disposed) {
      return;
    }
    this.#disposed = true;
    this.#body.dispose();
    this.#shape.dispose();
    this.#node.dispose();
    this.#onDispose(this);
  }
}

/** Havok-backed physics world, stepped only through `step` (see docs/decisions/0002). */
export class HavokPhysicsWorld implements PhysicsWorld {
  readonly #scene: Scene;
  readonly #havok: HavokPhysicsWithBindings;
  readonly #plugin: HavokPlugin;
  readonly #engine: PhysicsEngine;
  readonly #bodies = new Set<HavokBody>();
  #disposed = false;

  constructor(scene: Scene, havok: HavokPhysicsWithBindings, gravity: Readonly<Vec3>) {
    this.#scene = scene;
    this.#havok = havok;
    this.#plugin = new HavokPlugin(true, havok);
    scene.enablePhysics(new Vector3(gravity.x, gravity.y, gravity.z), this.#plugin);
    const engine = scene.getPhysicsEngine();
    if (!(engine instanceof PhysicsEngine)) {
      throw new Error('Babylon could not enable the Havok physics engine');
    }
    this.#engine = engine;
    // Scene.render would otherwise also step physics, using the variable frame time.
    scene.physicsEnabled = false;
  }

  createBody(descriptor: BodyDescriptor): PhysicsBodyHandle {
    this.#assertAlive();
    assertValidBody(descriptor);
    const body = new HavokBody(descriptor, this.#scene, (disposed) => {
      this.#bodies.delete(disposed);
    });
    this.#bodies.add(body);
    return body;
  }

  step(seconds: number): void {
    this.#assertAlive();
    this.#plugin.executeStep(seconds, this.#engine.getBodies());
  }

  nativeObjectCounts(): NativeObjectCounts {
    const [, [bodies, shapes]] = this.#havok.HP_GetStatistics();
    return { bodies, shapes };
  }

  dispose(): void {
    if (this.#disposed) {
      return;
    }
    this.#disposed = true;
    for (const body of [...this.#bodies]) {
      body.dispose();
    }
    this.#scene.disablePhysicsEngine();
  }

  #assertAlive(): void {
    if (this.#disposed) {
      throw new Error('Physics world has been disposed');
    }
  }
}
