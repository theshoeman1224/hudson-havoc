import type { Vec3 } from './pose';

/** Upright cylinder standing on `base`, in meters. */
export interface Region {
  readonly base: Readonly<Vec3>;
  readonly radius: number;
  readonly height: number;
}

export function isInside({ base, radius, height }: Region, { x, y, z }: Readonly<Vec3>): boolean {
  return y >= base.y && y <= base.y + height && Math.hypot(x - base.x, z - base.z) <= radius;
}

export function isValidRegion({ base, radius, height }: Region): boolean {
  return [base.x, base.y, base.z].every(Number.isFinite) && radius > 0 && height > 0;
}
