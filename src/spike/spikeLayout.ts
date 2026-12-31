import type { Quat } from '../core/pose';
import type { BodyDescriptor } from '../physics/physicsWorld';

export type Rgb = readonly [red: number, green: number, blue: number];

export interface SpikeObject {
  readonly body: BodyDescriptor;
  readonly color: Rgb;
}

const GROUND_SIZE = 40;
const WALL_HEIGHT = 3;
const COLUMNS = 8;
const SPACING = 1.5;
const FIRST_LAYER_HEIGHT = 7;

const GRASS: Rgb = [0.45, 0.68, 0.38];
const FENCE: Rgb = [0.86, 0.83, 0.75];
const RAMP: Rgb = [0.55, 0.57, 0.62];
const PROP_COLORS: readonly Rgb[] = [
  [0.95, 0.45, 0.2],
  [0.98, 0.78, 0.22],
  [0.35, 0.62, 0.85],
  [0.85, 0.35, 0.42],
];

function rotationAboutX(radians: number): Quat {
  return { x: Math.sin(radians / 2), y: 0, z: 0, w: Math.cos(radians / 2) };
}

function staticBox(
  size: [number, number, number],
  position: [number, number, number],
  color: Rgb,
  rotation?: Quat,
): SpikeObject {
  return {
    color,
    body: {
      shape: { kind: 'box', size: { x: size[0], y: size[1], z: size[2] } },
      mass: null,
      position: { x: position[0], y: position[1], z: position[2] },
      ...(rotation && { rotation }),
    },
  };
}

/** Walled ground plane with one ramp. The ground surface is at y = 0. */
export function createStaticObjects(): SpikeObject[] {
  const edge = GROUND_SIZE / 2;
  const y = WALL_HEIGHT / 2;
  return [
    staticBox([GROUND_SIZE, 1, GROUND_SIZE], [0, -0.5, 0], GRASS),
    staticBox([GROUND_SIZE, WALL_HEIGHT, 1], [0, y, edge], FENCE),
    staticBox([GROUND_SIZE, WALL_HEIGHT, 1], [0, y, -edge], FENCE),
    staticBox([1, WALL_HEIGHT, GROUND_SIZE], [edge, y, 0], FENCE),
    staticBox([1, WALL_HEIGHT, GROUND_SIZE], [-edge, y, 0], FENCE),
    staticBox([14, 0.5, 14], [0, 2.2, 1], RAMP, rotationAboutX(-Math.PI / 9)),
  ];
}

/** Alternating crates and balls in stacked layers. Fully determined by `count`. */
export function createDynamicObjects(count: number): SpikeObject[] {
  return Array.from({ length: count }, (_, index) => {
    const column = index % COLUMNS;
    const row = Math.floor(index / COLUMNS) % COLUMNS;
    const layer = Math.floor(index / (COLUMNS * COLUMNS));
    const center = (COLUMNS - 1) / 2;
    return {
      color: PROP_COLORS[index % PROP_COLORS.length] ?? FENCE,
      body: {
        shape:
          (column + row) % 2 === 0
            ? { kind: 'box', size: { x: 0.9, y: 0.9, z: 0.9 } }
            : { kind: 'sphere', radius: 0.5 },
        mass: 5,
        position: {
          x: (column - center) * SPACING,
          y: FIRST_LAYER_HEIGHT + layer * SPACING + column * 0.1,
          z: (row - center) * SPACING,
        },
        rotation: rotationAboutX(index * 0.7),
        restitution: 0.35,
      },
    };
  });
}
