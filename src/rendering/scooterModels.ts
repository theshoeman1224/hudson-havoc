import type { Material } from '@babylonjs/core/Materials/material';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import type { ScooterId } from '../config/scooters';
import { SKELETON } from '../player/riderAnimator';
import { Sculptor } from './character/sculptor';

const RUBBER = '#20242b';
const WHITE = '#f4f4f0';
const GOLD = '#ffb217';
const INK = '#16162e';
const PAINT = {
  classic: ['#2fbdb2', '#d64545'],
  hornet: ['#ffbc00', RUBBER],
  redline: ['#ec253d', WHITE],
  moonshot: ['#6839d9', '#48f5e0'],
  quackzilla: ['#ff4297', GOLD],
} as const;

/** All five share the stance, grip and tailwhip pivots. Only two meshes survive assembly. */
export function buildScooter(
  scene: Scene,
  material: Material,
  id: ScooterId,
): { deck: Mesh; bars: Mesh } {
  const s = new Sculptor(scene);
  const { columnZ, gripY, gripZ } = SKELETON;
  const barZ = columnZ + gripZ;
  const [paint, accent] = PAINT[id];
  const wheel = (z: number): void => {
    s.wheel(RUBBER, [0, 0.14, z], 0.28, 0.075);
    if (id === 'classic') {
      s.wheel(WHITE, [0, 0.14, z], 0.13, 0.085);
    } else {
      s.wheel(paint, [0, 0.14, z], 0.205, 0.085)
        .wheel(accent, [0, 0.14, z], 0.143, 0.09)
        .wheel(RUBBER, [0, 0.14, z], 0.065, 0.1);
    }
  };
  s.box(paint, [0, 0.2, -0.02], [0.24, 0.06, 0.98]).box(
    RUBBER,
    [0, 0.235, -0.05],
    [0.19, 0.012, 0.72],
  );
  wheel(-0.58);
  if (id !== 'classic') {
    s.box(accent, [0, 0.159, -0.02], [0.23, 0.025, 0.94]).slab(
      paint,
      [
        [-0.38, 0.19],
        [-0.5, 0.315],
        [-0.68, 0.32],
        [-0.72, 0.29],
        [-0.51, 0.28],
      ],
      0.074,
      0.09,
    );
  }
  decorateDeck(s, id);
  const deck = s.finish('scooter-deck', material);
  wheel(0.58);
  s.cord(
    paint,
    [
      [0, 0.18, 0.57],
      [0, gripY, barZ + 0.02],
    ],
    0.03,
  )
    .cord(
      RUBBER,
      [
        [-0.32, gripY, barZ],
        [0.32, gripY, barZ],
      ],
      0.024,
    )
    .ball('#fff3b0', [0, 0.97, barZ + 0.08], 0.1);
  for (const side of [-1, 1]) {
    s.cord(
      accent,
      [
        [side * 0.22, gripY, barZ],
        [side * 0.33, gripY, barZ],
      ],
      0.03,
    );
  }
  switch (id) {
    case 'hornet':
      for (let i = 0; i < 7; i++) {
        s.box(
          i % 2 ? paint : RUBBER,
          [0, 0.425 + i * 0.075, 0.541 - i * 0.01],
          [0.12, 0.076, 0.12],
        );
      }
      s.slab(
        paint,
        [
          [0.4, 0.27],
          [0.55, 0.39],
          [0.73, 0.33],
          [0.56, 0.32],
        ],
        0.105,
        0.08,
      );
      break;
    case 'redline':
      s.slab(
        paint,
        [
          [0.4, 0.24],
          [0.43, 0.94],
          [0.73, 0.55],
          [0.66, 0.33],
          [0.51, 0.33],
        ],
        0.12,
        0.06,
      )
        .slab(
          WHITE,
          [
            [0.42, 0.47],
            [0.42, 0.55],
            [0.72, 0.43],
            [0.7, 0.37],
          ],
          0.122,
          0.102,
        )
        .slab(
          RUBBER,
          [
            [0.44, 0.84],
            [0.41, 1.04],
            [0.62, 0.73],
          ],
          0.11,
          0.065,
        );
      break;
    case 'moonshot':
      s.slab(
        WHITE,
        [
          [0.42, 0.35],
          [0.45, 0.73],
          [0.58, 0.73],
          [0.65, 0.35],
        ],
        0.1,
        0.075,
      );
      for (let i = 0; i < 4; i++) {
        s.box(accent, [0, 0.4 + i * 0.085, 0.536 - i * 0.01], [0.22, 0.036, 0.25]);
      }
      for (const side of [-1, 1]) {
        s.cord(
          paint,
          [
            [side * 0.23, gripY, barZ],
            [0, 0.83, 0.48],
          ],
          0.024,
        );
      }
      break;
    case 'quackzilla':
      crownedDuck(s);
  }
  return { deck, bars: s.finish('scooter-bars', material, [0, 0, columnZ]) };
}

function crownedDuck(s: Sculptor): void {
  const yellow = '#ffda20';
  s.ball(yellow, [0, 0.59, 0.62], 0.46, [1, 0.86, 1.05], 12)
    .ball(yellow, [0, 0.845, 0.69], 0.39, [1, 1, 1], 12)
    .ball('#ff6912', [0, 0.795, 0.889], 0.23, [1, 0.34, 1.17])
    .box(INK, [0, 0.895, 0.852], [0.392, 0.035, 0.052])
    .cone('#ff8922', [0, 1.043, 0.69], 0.28, 0.127)
    .cord(
      GOLD,
      [
        [0, 1.08, 0.79],
        [0, 1.185, 0.81],
      ],
      0.027,
    )
    .ball(GOLD, [0, 1.185, 0.81], 0.074)
    .ball(PAINT.quackzilla[0], [0, 1.081, 0.819], 0.056);
  for (const side of [-1, 1]) {
    s.ball(GOLD, [side * 0.208, 0.59, 0.604], 0.21, [0.52, 0.93, 1.28])
      .box(INK, [side * 0.18, 0.895, 0.736], [0.034, 0.035, 0.23])
      .ball(INK, [side * 0.102, 0.867, 0.856], 0.17, [1, 0.8, 0.38])
      .ball(WHITE, [side * 0.102 - 0.027, 0.885, 0.887], 0.036, [1, 1, 0.4], 4)
      .cord(
        GOLD,
        [
          [side * 0.088, 1.075, 0.69],
          [side * 0.136, 1.162, 0.69],
        ],
        0.027,
      )
      .ball(GOLD, [side * 0.136, 1.162, 0.69], 0.074);
  }
}

function decorateDeck(s: Sculptor, id: ScooterId): void {
  const [paint, accent] = PAINT[id];
  switch (id) {
    case 'hornet':
      for (let i = 0; i < 5; i++) {
        s.box(paint, [0, 0.243, i * 0.07 - 0.35], [0.18, 0.006, 0.035]);
      }
      s.slab(
        RUBBER,
        [
          [-0.8, 0.39],
          [-0.6, 0.31],
          [-0.5, 0.31],
        ],
        0.065,
        0.005,
      );
      break;
    case 'redline':
      s.box(RUBBER, [0, 0.36, -0.6], [0.075, 0.1, 0.055])
        .box(paint, [0, 0.418, -0.6], [0.44, 0.035, 0.12])
        .box(WHITE, [0, 0.438, -0.6], [0.07, 0.008, 0.12]);
      break;
    case 'moonshot':
      // Twin rocket pods, with the nozzles aimed down.
      for (const x of [-0.118, 0.118]) {
        s.pill(WHITE, { x, z: -0.56, bottom: 0.22, top: 0.49, radius: 0.065 })
          .box(accent, [x, 0.31, -0.56], [0.14, 0.045, 0.14])
          .box(paint, [x, 0.24, -0.56], [0.115, 0.095, 0.115]);
      }
      break;
    case 'quackzilla':
      s.ball(GOLD, [0, 0.35, -0.59], 0.21, [1.35, 0.8, 1.1]).ball(GOLD, [0, 0.415, -0.69], 0.11);
  }
}
