/** Plain-data math types shared by simulation and rendering. Units are meters and radians. */
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Quat {
  x: number;
  y: number;
  z: number;
  w: number;
}

export interface Pose {
  readonly position: Vec3;
  readonly rotation: Quat;
}

export function createPose(): Pose {
  return { position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0, w: 1 } };
}

export function copyPose(from: Pose, to: Pose): void {
  to.position.x = from.position.x;
  to.position.y = from.position.y;
  to.position.z = from.position.z;
  to.rotation.x = from.rotation.x;
  to.rotation.y = from.rotation.y;
  to.rotation.z = from.rotation.z;
  to.rotation.w = from.rotation.w;
}

/**
 * Blends two poses into `out` without allocating. Rotation uses normalized lerp along the shortest
 * arc, which is indistinguishable from slerp over the small angles covered by one physics step.
 */
export function interpolatePose(from: Pose, to: Pose, alpha: number, out: Pose): void {
  const a = from.position;
  const b = to.position;
  out.position.x = a.x + (b.x - a.x) * alpha;
  out.position.y = a.y + (b.y - a.y) * alpha;
  out.position.z = a.z + (b.z - a.z) * alpha;

  const p = from.rotation;
  const q = to.rotation;
  const sign = p.x * q.x + p.y * q.y + p.z * q.z + p.w * q.w < 0 ? -1 : 1;
  const x = p.x + (q.x * sign - p.x) * alpha;
  const y = p.y + (q.y * sign - p.y) * alpha;
  const z = p.z + (q.z * sign - p.z) * alpha;
  const w = p.w + (q.w * sign - p.w) * alpha;
  const inverseLength = 1 / Math.hypot(x, y, z, w);
  out.rotation.x = x * inverseLength;
  out.rotation.y = y * inverseLength;
  out.rotation.z = z * inverseLength;
  out.rotation.w = w * inverseLength;
}

/** Rotation that turns +Z towards +X by `yaw`, then raises the nose by `pitch`. */
export function yawPitchRotation(yaw: number, pitch: number): Quat {
  const sinYaw = Math.sin(yaw / 2);
  const cosYaw = Math.cos(yaw / 2);
  const sinPitch = Math.sin(-pitch / 2);
  const cosPitch = Math.cos(-pitch / 2);
  return {
    x: cosYaw * sinPitch,
    y: sinYaw * cosPitch,
    z: -sinYaw * sinPitch,
    w: cosYaw * cosPitch,
  };
}

/** Turns a vector by a rotation of length 1. */
export function rotateInto(q: Readonly<Quat>, { x, y, z }: Readonly<Vec3>, out: Vec3): void {
  const tx = 2 * (q.y * z - q.z * y);
  const ty = 2 * (q.z * x - q.x * z);
  const tz = 2 * (q.x * y - q.y * x);
  out.x = x + q.w * tx + q.y * tz - q.z * ty;
  out.y = y + q.w * ty + q.z * tx - q.x * tz;
  out.z = z + q.w * tz + q.x * ty - q.y * tx;
}
