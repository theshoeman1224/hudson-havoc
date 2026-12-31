import type { Vec3 } from './pose';

/**
 * Places the middle joint of a two-part limb (elbow or knee) so that it reaches from `root` to
 * `target`. `bend` is the direction the joint should point; it need not be a unit vector. When the
 * target is out of reach, the limb stretches out straight and `end` stops short of the target.
 */
export function solveTwoBone(
  root: Readonly<Vec3>,
  target: Readonly<Vec3>,
  bend: Readonly<Vec3>,
  upperLength: number,
  lowerLength: number,
  joint: Vec3,
  end: Vec3,
): void {
  const dx = target.x - root.x;
  const dy = target.y - root.y;
  const dz = target.z - root.z;
  const distance = Math.max(Math.hypot(dx, dy, dz), 1e-6);
  const ux = dx / distance;
  const uy = dy / distance;
  const uz = dz / distance;
  const reach = Math.min(
    Math.max(distance, Math.abs(upperLength - lowerLength)),
    upperLength + lowerLength,
  );
  end.x = root.x + ux * reach;
  end.y = root.y + uy * reach;
  end.z = root.z + uz * reach;

  // Distance along the limb to the point below the joint, then the joint's height above it.
  const along = (upperLength ** 2 - lowerLength ** 2 + reach ** 2) / (2 * reach);
  const height = Math.sqrt(Math.max(upperLength ** 2 - along ** 2, 0));
  // Only the part of `bend` perpendicular to the limb matters.
  const overlap = bend.x * ux + bend.y * uy + bend.z * uz;
  const px = bend.x - overlap * ux;
  const py = bend.y - overlap * uy;
  const pz = bend.z - overlap * uz;
  const scale = height / Math.max(Math.hypot(px, py, pz), 1e-6);
  joint.x = root.x + ux * along + px * scale;
  joint.y = root.y + uy * along + py * scale;
  joint.z = root.z + uz * along + pz * scale;
}
