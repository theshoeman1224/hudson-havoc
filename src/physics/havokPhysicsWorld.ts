// Registers Scene.enablePhysics; required for the deep-import build.
import '@babylonjs/core/Physics/joinedPhysicsEngineComponent';
import type { HavokPhysicsWithBindings } from '@babylonjs/havok';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { PhysicsRaycastResult } from '@babylonjs/core/Physics/physicsRaycastResult';
import { ProximityCastResult } from '@babylonjs/core/Physics/proximityCastResult';
import {
  PhysicsActivationControl,
  PhysicsMotionType,
} from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin';
import { PhysicsMaterialCombineMode } from '@babylonjs/core/Physics/v2/physicsMaterial';
import { HavokPlugin } from '@babylonjs/core/Physics/v2/Plugins/havokPlugin';
import { PhysicsBody } from '@babylonjs/core/Physics/v2/physicsBody';
import { PhysicsEngine } from '@babylonjs/core/Physics/v2/physicsEngine';
import {
  PhysicsShapeBox,
  PhysicsShapeCapsule,
  PhysicsShapeMesh,
  PhysicsShapeSphere,
  type PhysicsShape,
} from '@babylonjs/core/Physics/v2/physicsShape';
import type { Scene } from '@babylonjs/core/scene';
import type { Pose, Vec3 } from '../core/pose';
import {
  assertValidBody,
  type BodyDescriptor,
  type BodyHit,
  type ColliderShape,
  type NativeObjectCounts,
  type PhysicsBodyHandle,
  type PhysicsWorld,
  type RayFilter,
  type RayHit,
} from './physicsWorld';

const DEFAULT_FRICTION = 0.6;
const DEFAULT_RESTITUTION = 0.1;
const STATIC_LAYER = 1;
const DYNAMIC_LAYER = 2;
const ALL_LAYERS = STATIC_LAYER | DYNAMIC_LAYER;
/** Gap that `isClear` requires around a shape, in meters. */
const CLEARANCE = 0.05;

function toVector3({ x, y, z }: Readonly<Vec3>): Vector3 {
  return new Vector3(x, y, z);
}

function copyVector(from: Readonly<Vec3>, to: Vec3): void {
  to.x = from.x;
  to.y = from.y;
  to.z = from.z;
}

function createShape(shape: ColliderShape, scene: Scene): PhysicsShape {
  switch (shape.kind) {
    case 'box':
      return new PhysicsShapeBox(
        Vector3.Zero(),
        Quaternion.Identity(),
        toVector3(shape.size),
        scene,
      );
    case 'sphere':
      return new PhysicsShapeSphere(Vector3.Zero(), shape.radius, scene);
    case 'capsule': {
      const reach = shape.height / 2 - shape.radius;
      return new PhysicsShapeCapsule(
        new Vector3(0, -reach, 0),
        new Vector3(0, reach, 0),
        shape.radius,
        scene,
      );
    }
    case 'mesh': {
      const mesh = new Mesh('collider', scene);
      const data = new VertexData();
      data.positions = shape.positions;
      data.indices = shape.indices;
      data.applyToMesh(mesh);
      const collider = new PhysicsShapeMesh(mesh, scene);
      // Havok keeps its own copy.
      mesh.dispose();
      return collider;
    }
  }
}

class HavokBody implements PhysicsBodyHandle {
  readonly #node: TransformNode;
  readonly #rotation: Quaternion;
  /** Exposed to the owning world for query filtering; not part of the interface. */
  readonly native: PhysicsBody;
  readonly #shape: PhysicsShape;
  readonly #velocity = new Vector3();
  readonly #target = new Vector3();
  readonly #targetRotation = new Quaternion();
  readonly #onDispose: (body: HavokBody) => void;
  #disposed = false;

  constructor(descriptor: BodyDescriptor, scene: Scene, onDispose: (body: HavokBody) => void) {
    const { position, rotation, mass, character = false, driven = false } = descriptor;
    const isFixed = mass === null && !driven;
    this.#onDispose = onDispose;
    this.#node = new TransformNode('physics-body', scene);
    this.#node.position.set(position.x, position.y, position.z);
    this.#rotation = rotation
      ? new Quaternion(rotation.x, rotation.y, rotation.z, rotation.w).normalize()
      : Quaternion.Identity();
    this.#node.rotationQuaternion = this.#rotation;

    this.#shape = createShape(descriptor.shape, scene);
    this.#shape.material = character
      ? {
          friction: 0,
          restitution: 0,
          frictionCombine: PhysicsMaterialCombineMode.MINIMUM,
          restitutionCombine: PhysicsMaterialCombineMode.MINIMUM,
        }
      : {
          friction: descriptor.friction ?? DEFAULT_FRICTION,
          restitution: descriptor.restitution ?? DEFAULT_RESTITUTION,
        };
    this.#shape.filterMembershipMask = isFixed ? STATIC_LAYER : DYNAMIC_LAYER;
    this.#shape.filterCollideMask = ALL_LAYERS;
    const moving = driven ? PhysicsMotionType.ANIMATED : PhysicsMotionType.DYNAMIC;
    const motion = isFixed ? PhysicsMotionType.STATIC : moving;
    this.native = new PhysicsBody(this.#node, motion, false, scene);
    this.native.shape = this.#shape;
    if (mass !== null) {
      this.native.setMassProperties(character ? { mass, inertia: Vector3.Zero() } : { mass });
    }
    const { onHit } = descriptor;
    if (onHit) {
      const hit: BodyHit = { isStatic: false, impulse: 0, flatness: 0 };
      this.native.setCollisionCallbackEnabled(true);
      // The plugin drops this observer together with the body.
      this.native.getCollisionObservable().add(({ collidedAgainst, impulse, normal }) => {
        if (impulse > 0 && normal) {
          hit.isStatic = collidedAgainst.getMotionType() === PhysicsMotionType.STATIC;
          hit.impulse = impulse;
          hit.flatness = Math.abs(normal.y);
          onHit(hit);
        }
      });
    }
    if (descriptor.linearVelocity) {
      this.native.setLinearVelocity(toVector3(descriptor.linearVelocity));
    }
    if (descriptor.angularVelocity) {
      this.native.setAngularVelocity(toVector3(descriptor.angularVelocity));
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

  readVelocity(out: Vec3): void {
    this.native.getLinearVelocityToRef(this.#velocity);
    copyVector(this.#velocity, out);
  }

  setVelocity(velocity: Readonly<Vec3>): void {
    this.#velocity.set(velocity.x, velocity.y, velocity.z);
    this.native.setLinearVelocity(this.#velocity);
  }

  moveTo({ position, rotation }: Pose): void {
    this.#target.set(position.x, position.y, position.z);
    this.#targetRotation.set(rotation.x, rotation.y, rotation.z, rotation.w);
    this.native.setTargetTransform(this.#target, this.#targetRotation);
  }

  dispose(): void {
    if (this.#disposed) {
      return;
    }
    this.#disposed = true;
    this.native.dispose();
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
  readonly #rayFrom = new Vector3();
  readonly #rayTo = new Vector3();
  readonly #rayResult = new PhysicsRaycastResult();
  #disposed = false;

  constructor(scene: Scene, havok: HavokPhysicsWithBindings, gravity: Readonly<Vec3>) {
    this.#scene = scene;
    this.#havok = havok;
    this.#plugin = new HavokPlugin(true, havok);
    scene.enablePhysics(new Vector3(gravity.x, gravity.y, gravity.z), this.#plugin);
    const engine = scene.getPhysicsEngine();
    if (!(engine instanceof PhysicsEngine)) {
      throw new TypeError('Babylon could not enable the Havok physics engine');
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
    if (descriptor.character) {
      this.#plugin.setActivationControl(body.native, PhysicsActivationControl.ALWAYS_ACTIVE);
    }
    return body;
  }

  step(seconds: number): void {
    this.#assertAlive();
    this.#plugin.executeStep(seconds, this.#engine.getBodies());
  }

  castRay(
    from: Readonly<Vec3>,
    to: Readonly<Vec3>,
    out: RayHit,
    { ignore, staticOnly = false }: RayFilter = {},
  ): boolean {
    this.#assertAlive();
    this.#rayFrom.set(from.x, from.y, from.z);
    this.#rayTo.set(to.x, to.y, to.z);
    const result = this.#rayResult;
    result.reset(this.#rayFrom, this.#rayTo);
    this.#plugin.raycast(this.#rayFrom, this.#rayTo, result, {
      collideWith: staticOnly ? STATIC_LAYER : ALL_LAYERS,
      ...(ignore instanceof HavokBody && { ignoreBody: ignore.native }),
    });
    if (!result.hasHit) {
      return false;
    }
    copyVector(result.hitPointWorld, out.point);
    copyVector(result.hitNormalWorld, out.normal);
    out.fraction = result.hitDistance / Vector3.Distance(this.#rayFrom, this.#rayTo);
    return true;
  }

  isClear(shape: ColliderShape, position: Readonly<Vec3>): boolean {
    this.#assertAlive();
    const probe = createShape(shape, this.#scene);
    const hit = new ProximityCastResult();
    this.#plugin.shapeProximity(
      {
        shape: probe,
        position: toVector3(position),
        rotation: Quaternion.Identity(),
        maxDistance: CLEARANCE,
        shouldHitTriggers: false,
      },
      new ProximityCastResult(),
      hit,
    );
    probe.dispose();
    return !hit.hasHit;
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
