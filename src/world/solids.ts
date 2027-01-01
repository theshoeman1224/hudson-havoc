import { yawPitchRotation, type Quat, type Vec3 } from '../core/pose';
import type { BodyDescriptor } from '../physics/physicsWorld';
import type { Rgb, SolidShape } from './model';

/** A plain solid thing that never moves. */
export interface WorldObject {
  readonly body: BodyDescriptor & { readonly shape: SolidShape };
  readonly color: Rgb;
  /** Invisible extension above an upright boundary fence, in meters. */
  readonly barrierExtension?: number;
  /** Where it touches the ground, if that is not below its center. */
  readonly standsAt?: { readonly x: number; readonly z: number };
}

const RAMP: Rgb = [0.95, 0.62, 0.25];

export function box(size: Vec3, position: Vec3, color: Rgb, rotation?: Quat): WorldObject {
  return {
    color,
    body: { shape: { kind: 'box', size }, mass: null, position, ...(rotation && { rotation }) },
  };
}

/** A box standing on the ground. */
export function block(x: number, z: number, size: Vec3, color: Rgb, heading = 0): WorldObject {
  return box(size, { x, y: size.y / 2, z }, color, yawPitchRotation(heading, 0));
}

export interface RampOptions {
  /** Center of the low edge, which meets the ground exactly. */
  readonly x: number;
  readonly z: number;
  readonly heading: number;
  readonly degrees: number;
  readonly length: number;
  readonly width: number;
  readonly color?: Rgb;
}

/** Solid ramp. The box is thick enough that nothing can ride or wedge underneath. */
export function ramp(options: RampOptions): WorldObject {
  const { x, z, heading, degrees, length, width, color = RAMP } = options;
  const pitch = (degrees * Math.PI) / 180;
  const thickness = length * Math.tan(pitch);
  const along = (length / 2) * Math.cos(pitch) + (thickness / 2) * Math.sin(pitch);
  const y = (length / 2) * Math.sin(pitch) - (thickness / 2) * Math.cos(pitch);
  return {
    ...box(
      { x: width, y: thickness, z: length },
      { x: x + Math.sin(heading) * along, y, z: z + Math.cos(heading) * along },
      color,
      yawPitchRotation(heading, pitch),
    ),
    standsAt: { x, z },
  };
}
