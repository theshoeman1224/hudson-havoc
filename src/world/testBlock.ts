import { yawPitchRotation, type Quat, type Vec3 } from '../core/pose';
import type { RidePose } from '../player/safePoseHistory';
import type { BodyDescriptor } from '../physics/physicsWorld';
import { part, type Prop, type Rgb, type SolidShape } from './model';

export interface WorldObject {
  readonly body: BodyDescriptor & { readonly shape: SolidShape };
  readonly color: Rgb;
}

/** Fictional M1 riding area, in meters. The ground surface is at y = 0. */
export const BLOCK_SIZE = 120;
const LAWN_TOLERANCE = 0.15;
export const SPAWN: RidePose = { foot: { x: 0, y: 0, z: -45 }, heading: 0 };

const GRASS: Rgb = [0.45, 0.68, 0.38];
const ROAD: Rgb = [0.36, 0.38, 0.42];
const FENCE: Rgb = [0.86, 0.83, 0.75];
const RAMP: Rgb = [0.95, 0.62, 0.25];
const LANE: Rgb = [0.83, 0.64, 0.42];
const HILL: Rgb = [0.6, 0.62, 0.66];
const BARRIER: Rgb = [0.88, 0.35, 0.3];
const WALLS: readonly Rgb[] = [
  [0.72, 0.42, 0.36],
  [0.82, 0.77, 0.62],
  [0.5, 0.62, 0.72],
];
const PROP_COLORS: readonly Rgb[] = [
  [0.95, 0.45, 0.2],
  [0.98, 0.78, 0.22],
  [0.35, 0.62, 0.85],
  [0.85, 0.35, 0.42],
];

function box(size: Vec3, position: Vec3, color: Rgb, rotation?: Quat): WorldObject {
  return {
    color,
    body: { shape: { kind: 'box', size }, mass: null, position, ...(rotation && { rotation }) },
  };
}

/** A box standing on the ground. */
function block(x: number, z: number, size: Vec3, color: Rgb): WorldObject {
  return box(size, { x, y: size.y / 2, z }, color);
}

interface RampOptions {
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
function ramp({ x, z, heading, degrees, length, width, color = RAMP }: RampOptions): WorldObject {
  const pitch = (degrees * Math.PI) / 180;
  const thickness = length * Math.tan(pitch);
  const along = (length / 2) * Math.cos(pitch) + (thickness / 2) * Math.sin(pitch);
  const y = (length / 2) * Math.sin(pitch) - (thickness / 2) * Math.cos(pitch);
  return box(
    { x: width, y: thickness, z: length },
    { x: x + Math.sin(heading) * along, y, z: z + Math.cos(heading) * along },
    color,
    yawPitchRotation(heading, pitch),
  );
}

/** Up-slope, flat top and down-slope along +Z. */
function hill(x: number, z: number, degrees: number, slope: number, top: number): WorldObject[] {
  const pitch = (degrees * Math.PI) / 180;
  const height = slope * Math.sin(pitch);
  const run = slope * Math.cos(pitch);
  const shared = { x, degrees, length: slope, width: 10, color: HILL };
  return [
    ramp({ ...shared, z, heading: 0 }),
    block(x, z + run + top / 2, { x: 10, y: height, z: top }, HILL),
    ramp({ ...shared, z: z + run * 2 + top, heading: Math.PI }),
  ];
}

export function createStaticObjects(): WorldObject[] {
  const edge = BLOCK_SIZE / 2;
  const fence = (x: number, z: number, sizeX: number, sizeZ: number): WorldObject =>
    block(x, z, { x: sizeX, y: 3, z: sizeZ }, FENCE);
  return [
    box({ x: BLOCK_SIZE, y: 1, z: BLOCK_SIZE }, { x: 0, y: -0.5, z: 0 }, GRASS),
    fence(0, edge, BLOCK_SIZE, 1),
    fence(0, -edge, BLOCK_SIZE, 1),
    fence(edge, 0, 1, BLOCK_SIZE),
    fence(-edge, 0, 1, BLOCK_SIZE),

    ramp({ x: 0, z: -18, heading: 0, degrees: 16, length: 6, width: 5 }),
    ramp({ x: 0, z: 14, heading: 0, degrees: 24, length: 8, width: 6 }),
    ramp({ x: 24, z: 30, heading: Math.PI, degrees: 20, length: 7, width: 5 }),
    ...hill(-28, -35, 11, 20, 12),

    block(26, -8, { x: 12, y: 8, z: 12 }, WALLS[0] ?? FENCE),
    block(44, 14, { x: 10, y: 11, z: 16 }, WALLS[1] ?? FENCE),
    block(-44, 38, { x: 14, y: 7, z: 10 }, WALLS[2] ?? FENCE),
    block(-8, 0, { x: 4, y: 1, z: 0.6 }, BARRIER),
    block(9, 6, { x: 0.6, y: 1, z: 4 }, BARRIER),
    block(-10, 42, { x: 5, y: 1, z: 0.6 }, BARRIER),
  ];
}

export interface Decal {
  readonly x: number;
  readonly z: number;
  readonly width: number;
  readonly length: number;
  readonly color: Rgb;
}

/** Flat road surfaces. Drawn only; the ground collider lies underneath. */
export const ROADS: readonly Decal[] = [
  { x: 0, z: 0, width: 8, length: BLOCK_SIZE - 2, color: ROAD },
  { x: 0, z: 48, width: BLOCK_SIZE - 2, length: 8, color: ROAD },
  // Bowling lane; the pins stand at its far end.
  { x: 42, z: -36, width: 4.5, length: 26, color: LANE },
];

export type Surface = 'road' | 'grass';

/** What the wheels roll on. Ramps, the hill and anything else above the lawn count as road. */
export function surfaceAt({ x, y, z }: Readonly<Vec3>): Surface {
  const isPaved = ROADS.some(
    (road) => Math.abs(x - road.x) <= road.width / 2 && Math.abs(z - road.z) <= road.length / 2,
  );
  return isPaved || y > LAWN_TOLERANCE ? 'road' : 'grass';
}

const COLUMNS = 6;
const SPACING = 1.5;

/** Loose crates and balls beside the road, in deterministic layers. */
export function createProps(count: number): Prop[] {
  return Array.from({ length: count }, (_, index) => {
    const column = index % COLUMNS;
    const row = Math.floor(index / COLUMNS) % COLUMNS;
    const layer = Math.floor(index / (COLUMNS * COLUMNS));
    const isCrate = (column + row) % 2 === 0;
    const color = PROP_COLORS[index % PROP_COLORS.length] ?? FENCE;
    return {
      id: `${isCrate ? 'crate' : 'ball'}-${index + 1}`,
      parts: [part(isCrate ? 'box' : 'sphere', color, [0, 0.4, 0], [0.8, 0.8, 0.8])],
      body: {
        shape: isCrate
          ? { kind: 'box', size: { x: 0.8, y: 0.8, z: 0.8 } }
          : { kind: 'sphere', radius: 0.4 },
        mass: isCrate ? 4 : 2,
        position: {
          x: 7 + column * SPACING,
          y: 0.45 + layer * 1.2,
          z: -36 + row * SPACING,
        },
        restitution: 0.35,
      },
    };
  });
}
