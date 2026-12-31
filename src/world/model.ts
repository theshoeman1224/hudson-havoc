import type { Vec3 } from '../core/pose';
import type { BodyDescriptor, ColliderShape } from '../physics/physicsWorld';

export type Rgb = readonly [red: number, green: number, blue: number];
/** Shapes the world view can draw. */
export type SolidShape = Extract<ColliderShape, { kind: 'box' | 'sphere' }>;

/** A primitive stretched to `size`, in meters. Cones point up. */
export interface ModelPart {
  readonly kind: 'box' | 'sphere' | 'cylinder' | 'cone';
  readonly size: Readonly<Vec3>;
  /** Center of the part, relative to the middle of the model's base. */
  readonly at: Readonly<Vec3>;
  readonly color: Rgb;
}

/** A loose object that can be knocked over. */
export interface Prop {
  /** Unique within the world and never reused. */
  readonly id: string;
  /** Its position is the middle of the collider. */
  readonly body: BodyDescriptor & { readonly shape: SolidShape };
  readonly parts: readonly ModelPart[];
}

type Triple = readonly [x: number, y: number, z: number];

export function part(
  kind: ModelPart['kind'],
  color: Rgb,
  [x, y, z]: Triple,
  size: Triple,
): ModelPart {
  return { kind, color, at: { x, y, z }, size: { x: size[0], y: size[1], z: size[2] } };
}
