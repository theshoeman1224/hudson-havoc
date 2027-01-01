import type { Material } from '@babylonjs/core/Materials/material';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import type { PickupKind } from '../pickups/pickup';
import { Sculptor } from './character/sculptor';

const RED = '#e03a2f';
const DARK_RED = '#a82420';
const YELLOW = '#ffd23f';
const INK = '#22222a';
const PEEL = '#8a6236';
const FLESH = '#7ec52e';
const LIGHT_FLESH = '#b7e25c';
const CORE = '#f7f6d8';
const GLASS = '#dff1f5';
const AMBER = '#f0a21c';
const FOAM = '#fffdf2';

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

/** A full mug with too much foam. */
function beerMug(sculptor: Sculptor): void {
  sculptor
    .band(GLASS, -0.34, 0, 0.62, 0.1, 0.62)
    .band(AMBER, -0.02, 0, 0.54, 0.56, 0.54)
    .band(GLASS, 0.24, 0, 0.6, 0.06, 0.6)
    .cord(
      GLASS,
      [
        [0.26, 0.16, 0],
        [0.46, 0.12, 0],
        [0.48, -0.14, 0],
        [0.26, -0.2, 0],
      ],
      0.045,
    )
    .ball(FOAM, [0, 0.31, 0], 0.56, [1, 0.55, 1])
    .ball(FOAM, [0.15, 0.4, 0.06], 0.28)
    .ball(FOAM, [-0.14, 0.42, -0.04], 0.32)
    .ball(FOAM, [0, 0.4, -0.17], 0.26)
    .ball(FOAM, [-0.27, 0.16, 0.06], 0.14, [0.8, 1.9, 1]);
}

/** Half a kiwi fruit, with its cut side to the right. */
function kiwiHalf(sculptor: Sculptor): void {
  const face = 0.14;
  sculptor
    .loaf(
      PEEL,
      [
        [-0.34, 0, 0],
        [-0.3, 0, 0],
        [-0.19, 0, 0],
        [-0.03, 0, 0],
        [face - 0.01, 0, 0],
        [face, 0, 0],
      ],
      [0.02, 0.16, 0.28, 0.36, 0.38, 0],
      1,
    )
    .wheel(FLESH, [face, 0, 0], 0.68, 0.03)
    .wheel(LIGHT_FLESH, [face, 0, 0], 0.36, 0.05)
    .wheel(CORE, [face, 0, 0], 0.2, 0.07);
  for (let index = 0; index < 12; index += 1) {
    const angle = (index / 12) * 2 * Math.PI;
    const reach = index % 2 === 0 ? 0.18 : 0.225;
    sculptor.ball(
      INK,
      [face + 0.02, Math.sin(angle) * reach, Math.cos(angle) * reach],
      0.055,
      [0.7, 1, 1],
      3,
    );
  }
}

const BUILDERS: Readonly<Record<PickupKind, (sculptor: Sculptor) => void>> = {
  gas: gasCan,
  beer: beerMug,
  kiwi: kiwiHalf,
};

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
