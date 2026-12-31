import type { Pose, Quat, Vec3 } from '../core/pose';

/** Collider geometry in meters. Deliberately independent of any visual mesh. */
export type ColliderShape =
  | { readonly kind: 'box'; readonly size: Readonly<Vec3> }
  | { readonly kind: 'sphere'; readonly radius: number };

export interface BodyDescriptor {
  readonly shape: ColliderShape;
  /** Mass in kilograms; `null` makes an immovable static body. */
  readonly mass: number | null;
  readonly position: Readonly<Vec3>;
  readonly rotation?: Readonly<Quat>;
  readonly friction?: number;
  readonly restitution?: number;
}

export interface PhysicsBodyHandle {
  /** Copies the pose as of the latest completed step into `out`. */
  readPose(out: Pose): void;
  dispose(): void;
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
  nativeObjectCounts(): NativeObjectCounts;
  /** Releases the world and every body created from it. Safe to call twice. */
  dispose(): void;
}

function isPositive(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}

/** Rejects descriptors that would otherwise fail silently or corrupt native simulation state. */
export function assertValidBody({ shape, mass, position }: BodyDescriptor): void {
  if (![position.x, position.y, position.z].every(Number.isFinite)) {
    throw new RangeError('Body position must be finite');
  }
  if (mass !== null && !isPositive(mass)) {
    throw new RangeError('Body mass must be positive, or null for a static body');
  }
  const dimensions =
    shape.kind === 'box' ? [shape.size.x, shape.size.y, shape.size.z] : [shape.radius];
  if (!dimensions.every(isPositive)) {
    throw new RangeError(`Collider ${shape.kind} dimensions must be positive`);
  }
}
