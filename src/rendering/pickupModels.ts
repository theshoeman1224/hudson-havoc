import type { Material } from '@babylonjs/core/Materials/material';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import type { PickupKind } from '../pickups/pickup';
import { Sculptor } from './character/sculptor';

const RED = '#e03a2f';
const DARK_RED = '#a82420';
const YELLOW = '#ffd23f';
const INK = '#22222a';

/** A red canister with a cross on both sides, a handle and a yellow spout. */
function gasCan(sculptor: Sculptor): void {
  sculptor
    .box(RED, [0, 0, 0], [0.62, 0.66, 0.3])
    .box(DARK_RED, [0, -0.36, 0], [0.66, 0.08, 0.34])
    .box(DARK_RED, [0, 0.35, 0], [0.5, 0.06, 0.26])
    .cord(
      DARK_RED,
      [
        [-0.2, 0.36, 0],
        [-0.16, 0.5, 0],
        [0.06, 0.5, 0],
        [0.1, 0.36, 0],
      ],
      0.035,
    )
    .cord(
      YELLOW,
      [
        [0.22, 0.36, 0],
        [0.28, 0.5, 0],
        [0.46, 0.62, 0],
      ],
      0.05,
    )
    .ball(INK, [0.48, 0.635, 0], 0.12);
  for (const side of [0.155, -0.155]) {
    sculptor
      .cord(
        YELLOW,
        [
          [-0.18, -0.18, side],
          [0.18, 0.18, side],
        ],
        0.03,
      )
      .cord(
        YELLOW,
        [
          [-0.18, 0.18, side],
          [0.18, -0.18, side],
        ],
        0.03,
      );
  }
}

const BUILDERS: Readonly<Record<PickupKind, (sculptor: Sculptor) => void>> = { gas: gasCan };

/** Around the origin, roughly 1 m tall. */
export function buildPickup(scene: Scene, material: Material, kind: PickupKind): Mesh {
  const sculptor = new Sculptor(scene);
  BUILDERS[kind](sculptor);
  return sculptor.finish(`pickup ${kind}`, material);
}

/** Fire that points backwards from the origin. */
export function buildFlame(scene: Scene, material: Material): Mesh {
  return (
    new Sculptor(scene)
      // The hotter, the thinner and longer, so that every color shows from behind.
      .ball('#ff5a1f', [0, 0, -0.2], 0.36, [1, 1, 1.5])
      .ball('#ffb02e', [0, 0, -0.36], 0.24, [1, 1, 3.2])
      .ball('#fff3b0', [0, 0, -0.5], 0.13, [1, 1, 8])
      .finish('flame', material)
  );
}
