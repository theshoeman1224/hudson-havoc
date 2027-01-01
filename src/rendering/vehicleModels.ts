import type { Material } from '@babylonjs/core/Materials/material';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { VEHICLES, type VehicleKind } from '../traffic/vehicles';
import { Sculptor } from './character/sculptor';

const GLASS = '#34495c';
const TIRE = '#1e2126';
const HUB = '#c9d0d8';
const BUMPER = '#3a3f47';
const LAMP = '#fff3c4';
const TAIL = '#d8392f';
const SHADE = '#3b3e45';

/** Original designs; no real make or model. */
const PAINTS: Readonly<Record<VehicleKind, readonly string[]>> = {
  hatchback: ['#e8553d', '#3f8fd2', '#f2c230', '#58b368'],
  wagon: ['#f1efe8', '#7a8794', '#2f5d8a', '#9c3d54'],
  pickup: ['#b5432f', '#3c4f76', '#d9d4c5'],
  'pickle-van': ['#f4f1e4'],
  'cone-truck': ['#f6b8cf'],
};

/** A side view, from the front bumper to the back: distance ahead of the front axle and height. */
type Profile = readonly (readonly [ahead: number, up: number])[];

interface Shell {
  readonly body: Profile;
  readonly cabin: Profile;
  readonly roof: Profile;
}

const SHELLS: Readonly<Record<VehicleKind, Shell>> = {
  hatchback: {
    body: [
      [0.75, 0.3],
      [0.72, 0.68],
      [-0.1, 0.88],
      [-2.95, 0.94],
      [-3.05, 0.35],
    ],
    cabin: [
      [-0.05, 0.86],
      [-0.75, 1.42],
      [-2.45, 1.42],
      [-2.95, 0.92],
    ],
    roof: [
      [-0.72, 1.4],
      [-0.85, 1.5],
      [-2.4, 1.5],
      [-2.55, 1.38],
    ],
  },
  wagon: {
    body: [
      [0.9, 0.3],
      [0.86, 0.7],
      [-0.15, 0.88],
      [-3.6, 0.92],
      [-3.7, 0.35],
    ],
    cabin: [
      [-0.1, 0.86],
      [-0.9, 1.42],
      [-3.3, 1.42],
      [-3.62, 0.9],
    ],
    roof: [
      [-0.87, 1.4],
      [-1, 1.5],
      [-3.3, 1.5],
      [-3.42, 1.36],
    ],
  },
  pickup: {
    body: [
      [0.95, 0.42],
      [0.92, 0.95],
      [-0.2, 1.08],
      [-2.15, 1.08],
      [-2.15, 0.62],
      [-4.25, 0.62],
      [-4.25, 0.42],
    ],
    cabin: [
      [-0.2, 1.06],
      [-0.8, 1.7],
      [-1.95, 1.7],
      [-2.12, 1.06],
    ],
    roof: [
      [-0.77, 1.68],
      [-0.9, 1.8],
      [-1.92, 1.8],
      [-1.98, 1.66],
    ],
  },
  'pickle-van': {
    body: [
      [0.9, 0.35],
      [0.88, 0.95],
      [0.35, 1.1],
      [-1.1, 1.12],
      [-1.1, 2.3],
      [-4.45, 2.3],
      [-4.5, 0.4],
    ],
    cabin: [
      [0.32, 1.08],
      [-0.35, 1.95],
      [-1.12, 2],
      [-1.12, 1.08],
    ],
    roof: [
      [-0.3, 1.92],
      [-0.5, 2.1],
      [-1.15, 2.25],
      [-1.15, 1.95],
    ],
  },
  'cone-truck': {
    body: [
      [0.95, 0.35],
      [0.93, 1.05],
      [0.6, 1.15],
      [-0.9, 1.17],
      [-0.9, 2.45],
      [-4.8, 2.45],
      [-4.85, 0.4],
    ],
    cabin: [
      [0.55, 1.13],
      [0.2, 2.1],
      [-0.92, 2.15],
      [-0.92, 1.13],
    ],
    roof: [
      [0.25, 2.08],
      [0.1, 2.22],
      [-0.95, 2.4],
      [-0.95, 2.1],
    ],
  },
};

/** One mesh whose origin lies on the road between the axles, facing +Z. */
export function buildVehicle(
  scene: Scene,
  material: Material,
  kind: VehicleKind,
  paintIndex: number,
): Mesh {
  const { width, length, overhang, wheelbase } = VEHICLES[kind];
  const paint = PAINTS[kind][paintIndex] ?? '#ffffff';
  const shell = SHELLS[kind];
  const side = width / 2;
  const middle = wheelbase / 2;
  const nose = overhang + middle;
  const tail = nose - length;
  const place = (profile: Profile): [number, number][] =>
    profile.map(([ahead, up]) => [ahead + middle, up]);
  const sculptor = new Sculptor(scene)
    .slab(paint, place(shell.body), side, side * 0.95)
    .slab(GLASS, place(shell.cabin), side * 0.92, side * 0.76)
    .slab(paint, place(shell.roof), side * 0.78, side * 0.72)
    // Dark ground below, instead of a real shadow.
    .box(SHADE, [0, 0.05, (nose + tail) / 2], [width + 0.15, 0.02, length + 0.1])
    .box(BUMPER, [0, 0.4, nose], [width * 0.96, 0.18, 0.14])
    .box(BUMPER, [0, 0.42, tail], [width * 0.96, 0.18, 0.14]);
  for (const x of [-1, 1]) {
    for (const z of [middle, -middle]) {
      sculptor
        .wheel(TIRE, [x * (side - 0.1), 0.33, z], 0.66, 0.24)
        .wheel(HUB, [x * (side + 0.02), 0.33, z], 0.34, 0.03);
    }
    sculptor
      .box(LAMP, [x * side * 0.7, 0.62, nose - 0.03], [0.32, 0.15, 0.1])
      .box(TAIL, [x * side * 0.8, 0.72, tail + 0.05], [0.2, 0.22, 0.12]);
  }
  addExtras(sculptor, kind, paint, side, middle, tail);
  return sculptor.finish(`vehicle ${kind}`, material);
}

function addExtras(
  sculptor: Sculptor,
  kind: VehicleKind,
  paint: string,
  side: number,
  middle: number,
  tail: number,
): void {
  if (kind === 'pickup') {
    const bed = middle - 3.2;
    for (const x of [-1, 1]) {
      sculptor.box(paint, [x * (side - 0.05), 0.83, bed], [0.1, 0.5, 2.1]);
    }
    sculptor.box(paint, [0, 0.83, tail + 0.05], [side * 2, 0.5, 0.1]);
  }
  if (kind === 'pickle-van') {
    // A delivery of dill, with its mascot on both sides and on the roof.
    const at = middle - 2.8;
    for (const x of [-1, 1]) {
      sculptor
        .box('#4f9a3c', [x * (side - 0.02), 0.95, at], [0.06, 0.22, 3.3])
        .ball('#5aa945', [x * (side - 0.05), 1.7, at], 0.8, [0.2, 0.75, 2.2]);
    }
    sculptor.ball('#5aa945', [0, 2.5, at], 0.75, [0.95, 0.9, 2.7]);
    for (const [x, z] of [
      [0.2, 0.5],
      [-0.22, 0.1],
      [0.15, -0.35],
      [-0.1, -0.7],
    ] as const) {
      sculptor.ball('#8ccb5e', [x, 2.8 - Math.abs(z) * 0.12, at + z], 0.13, [1, 1, 1], 4);
    }
  }
  if (kind === 'cone-truck') {
    // Frozen treats, with a window on the curb side and a cone on the roof.
    const at = middle - 2.7;
    sculptor
      .box('#ffffff', [side - 0.03, 1.65, at], [0.08, 0.85, 1.9])
      .box(GLASS, [side - 0.01, 1.65, at], [0.08, 0.7, 1.7])
      .box('#e4574a', [side + 0.18, 2.12, at], [0.45, 0.07, 2]);
    for (const x of [-1, 1]) {
      sculptor.box('#ffffff', [x * (side - 0.02), 0.85, at], [0.06, 0.16, 3.8]);
    }
    sculptor
      .cone('#d99a4e', [0, 2.85, at], 0.6, 0.85)
      .ball('#fff4e0', [0, 3.35, at], 0.8)
      .ball('#f08bb0', [0, 3.72, at], 0.56)
      .ball('#d8392f', [0, 4.03, at], 0.2, [1, 1, 1], 4);
  }
}
