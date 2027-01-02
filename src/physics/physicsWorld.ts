import type { Pose, Quat, Vec3 } from '../core/pose';

/** Collider geometry in meters. Deliberately independent of any visual mesh. */
export type ColliderShape =
  | { readonly kind: 'box'; readonly size: Readonly<Vec3> }
  | { readonly kind: 'sphere'; readonly radius: number }
  | CapsuleShape
  | MeshShape;

/** Triangles for ground and buildings. Only for static bodies; the data is copied. */
export interface MeshShape {
  readonly kind: 'mesh';
  /** x, y and z of each corner. */
  readonly positions: Float32Array;
  /** Three corners per triangle, counterclockwise seen from the outside with x east, z north. */
  readonly indices: Uint32Array;
}

/** Upright capsule; `height` includes both rounded ends. */
export interface CapsuleShape {
  readonly kind: 'capsule';
  readonly radius: number;
  readonly height: number;
}

export interface BodyDescriptor {
  readonly shape: ColliderShape;
  /** Mass in kilograms; `null` makes an immovable static body. */
  readonly mass: number | null;
  readonly position: Readonly<Vec3>;
  readonly rotation?: Readonly<Quat>;
  readonly friction?: number;
  readonly restitution?: number;
  readonly linearVelocity?: Readonly<Vec3>;
  readonly angularVelocity?: Readonly<Vec3>;
  /**
   * For bodies driven by a controller through `setVelocity`: never rotates, sleeps, rubs or
   * bounces, so the controller alone decides how it moves.
   */
  readonly character?: boolean;
  /**
   * Goes wherever `moveTo` sends it and pushes everything else out of the way, like a vehicle.
   * Has no mass.
   */
  readonly driven?: boolean;
  /**
   * Called during `step` for every touching body that pushes back, so also for resting on the
   * ground. Must not create or dispose bodies. `hit` is only valid during the call.
   */
  readonly onHit?: (hit: Readonly<BodyHit>) => void;
}

export interface BodyHit {
  /** Whether the other body is static. */
  isStatic: boolean;
  /** In N·s. */
  impulse: number;
  /** Steepness of the touching surface: 1 for floors and ceilings, 0 for walls. */
  flatness: number;
}

export interface PhysicsBodyHandle {
  /** Copies the pose as of the latest completed step into `out`. */
  readPose(out: Pose): void;
  readVelocity(out: Vec3): void;
  setVelocity(velocity: Readonly<Vec3>): void;
  /** Only for driven bodies: sets where the next step ends. Call it before every step. */
  moveTo(pose: Pose): void;
  dispose(): void;
}

export interface RayHit {
  readonly point: Vec3;
  readonly normal: Vec3;
  /** Distance along the ray, from 0 at the start to 1 at the end. */
  fraction: number;
}

export interface RayFilter {
  readonly ignore?: PhysicsBodyHandle | undefined;
  /** Only hit static bodies, passing through props, vehicles and characters. */
  readonly staticOnly?: boolean;
}

export function createRayHit(): RayHit {
  return { point: { x: 0, y: 0, z: 0 }, normal: { x: 0, y: 1, z: 0 }, fraction: 1 };
}

/** Objects alive inside the native physics library, across every world. Used to detect leaks. */
export interface NativeObjectCounts {
  readonly bodies: number;
  readonly shapes: number;
}

/**
 * Boundary between the game and the physics library. The world never advances on its own: the
 * owner of the simulation clock calls `step`, and nothing else does.
 */
export interface PhysicsWorld {
  createBody(descriptor: BodyDescriptor): PhysicsBodyHandle;
  step(seconds: number): void;
  /** Finds the first body between two points. Fills `out` and returns true on a hit. */
  castRay(from: Readonly<Vec3>, to: Readonly<Vec3>, out: RayHit, filter?: RayFilter): boolean;
  /** True when an unrotated shape at `position` would touch nothing. */
  isClear(shape: ColliderShape, position: Readonly<Vec3>): boolean;
  nativeObjectCounts(): NativeObjectCounts;
  /** Releases the world and every body created from it. Safe to call twice. */
  dispose(): void;
}

function isPositive(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}

function assertValidMesh({ positions, indices }: MeshShape, mass: number | null): void {
  if (mass !== null) {
    throw new RangeError('Mesh colliders must be static');
  }
  if (indices.length === 0 || indices.length % 3 !== 0 || positions.length % 3 !== 0) {
    throw new RangeError('Mesh colliders need complete triangles');
  }
  const corners = positions.length / 3;
  if (!indices.every((index) => index < corners)) {
    throw new RangeError('Mesh collider index out of range');
  }
  if (!positions.every(Number.isFinite)) {
    throw new RangeError('Mesh collider positions must be finite');
  }
}

/** Rejects descriptors that would otherwise fail silently or corrupt native simulation state. */
export function assertValidBody({ shape, mass, position, driven }: BodyDescriptor): void {
  if (driven && mass !== null) {
    throw new RangeError('Driven bodies have no mass');
  }
  if (![position.x, position.y, position.z].every(Number.isFinite)) {
    throw new RangeError('Body position must be finite');
  }
  if (mass !== null && !isPositive(mass)) {
    throw new RangeError('Body mass must be positive, or null for a static body');
  }
  if (shape.kind === 'mesh') {
    assertValidMesh(shape, mass);
    return;
  }
  let dimensions: number[];
  switch (shape.kind) {
    case 'box':
      dimensions = [shape.size.x, shape.size.y, shape.size.z];
      break;
    case 'sphere':
      dimensions = [shape.radius];
      break;
    case 'capsule':
      dimensions = [shape.radius, shape.height - 2 * shape.radius];
      break;
  }
  if (!dimensions.every(isPositive)) {
    throw new RangeError(`Collider ${shape.kind} dimensions must be positive`);
  }
}
