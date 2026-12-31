import type { Material } from '@babylonjs/core/Materials/material';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import type { Appearance } from '../../config/costumes';
import { buildCostume, FACE_Y } from './costumeModels';
import { buildStreetwear } from './streetwear';
import { SKELETON } from '../../player/riderAnimator';
import { Sculptor, type Point } from './sculptor';

const SKIN = '#e2a47c';
const SKIN_DARK = '#c98660';
const CHEEK = '#e08a70';
const BLACK_HAIR = '#111118';
const INK = '#241612';
const WHITE = '#ffffff';
const HOODIE = '#4d7fc4';
const CUFF = '#3b67a6';
const JEANS = '#2f3a5f';
const SHOE = '#f4f4f0';
const RED = '#d64545';
const METAL = '#2fbdb2';
const RUBBER = '#20242b';
const LAMP = '#fff3b0';

/** The person inside every costume. Limbs hang down from their joint at the origin. */
export interface RiderParts {
  readonly body: Mesh;
  readonly head: Mesh;
  readonly smile: Mesh;
  readonly shock: Mesh;
  readonly thigh: Mesh;
  readonly shin: Mesh;
  readonly shoe: Mesh;
  readonly upperArm: Mesh;
  readonly forearm: Mesh;
}

export function buildRiderParts(
  scene: Scene,
  material: Material,
  { character, costume }: Appearance,
): RiderParts {
  const woman = character === 'woman';
  if (costume === 'rocker' || costume === 'emo')
    return buildStreetwear(scene, material, woman, costume);
  const { hips } = SKELETON;
  const { mesh: body, faceZ } = buildCostume(scene, material, costume, [hips.x, hips.y, hips.z]);
  const origin: Point = [0, hips.y - FACE_Y, hips.z - faceZ];
  const hair = woman ? BLACK_HAIR : '#4a2c1d';
  const sculptor = new Sculptor(scene);
  const limb = (color: string, length: number, radius: number): Sculptor =>
    sculptor.cord(
      color,
      [
        [0, 0, 0],
        [0, -length, 0],
      ],
      radius,
      12,
    );

  sculptor
    .ball(SKIN, [0, 0, 0], 0.34, [0.96, 1.06, 1], 14)
    .ball(SKIN_DARK, [0, -0.008, 0.172], 0.05);
  for (const side of [-1, 1]) {
    sculptor
      .ball(WHITE, [side * 0.06, 0.035, 0.142], 0.078, [1, 1.15, 0.6])
      .ball(INK, [side * 0.056, 0.033, 0.166], 0.038, [1, 1.15, 0.6], 6)
      .ball(CHEEK, [side * 0.095, -0.04, 0.128], 0.05, [1, 0.7, 0.4], 6)
      .cord(
        hair,
        [
          [side * 0.032, 0.098, 0.152],
          [side * 0.062, 0.11, 0.144],
          [side * 0.092, 0.1, 0.128],
        ],
        0.0095,
        5,
      );
  }
  // Keep the fringe and temples inside the foam opening, clear of the eyes.
  if (woman) {
    sculptor
      .ball(hair, [0.028, 0.112, 0.112], 0.16, [1, 0.38, 0.41], 6, -0.24)
      .ball(hair, [-0.065, 0.111, 0.105], 0.101, [1, 0.49, 0.62], 5, 0.35);
    for (const side of [-1, 1]) {
      sculptor
        .ball(hair, [side * 0.109, 0.041, 0.108], 0.05, [1, 2.7, 1.18], 5, -side * 0.193)
        .cord(
          INK,
          [
            [side * 0.083, 0.062, 0.159],
            [side * 0.099, 0.074, 0.142],
          ],
          0.005,
          5,
        )
        .ball('#ffca3c', [side * 0.102, -0.074, 0.121], 0.027, [1, 1, 1], 3);
    }
  } else {
    sculptor
      .ball(hair, [0, 0.13, 0.093], 0.121, [1, 0.36, 0.5], 5)
      .ball(hair, [0, -0.119, 0.126], 0.058, [1, 0.74, 0.48], 4);
  }
  const head = sculptor.finish('head', material, origin);
  const lips: Point[] = [
    [-0.058, -0.06, 0.143],
    [-0.03, -0.082, 0.146],
    [0, -0.088, 0.148],
    [0.03, -0.082, 0.146],
    [0.058, -0.06, 0.143],
  ];
  const smile = sculptor
    .cord(woman ? '#912e40' : INK, lips, 0.009, 5)
    .finish('smile', material, origin);
  const shock = sculptor
    .ball(INK, [0, -0.085, 0.138], 0.075, [0.9, 1.1, 0.5])
    .finish('shock', material, origin);

  const thigh = limb(JEANS, SKELETON.thigh, 0.076).finish('thigh', material);
  const shin = limb(JEANS, SKELETON.shin, 0.07)
    .ball(CUFF, [0, -SKELETON.shin + 0.01, 0], 0.165, [1, 0.45, 1])
    .finish('shin', material);
  const shoe = sculptor
    .ball(SHOE, [0, -0.06, 0.06], 0.15, [0.95, 0.8, 1.85])
    .ball(RED, [0, -0.095, 0.06], 0.15, [1, 0.3, 1.9])
    .finish('shoe', material);
  const upperArm = limb(HOODIE, SKELETON.upperArm, 0.06).finish('upper-arm', material);
  const forearm = limb(HOODIE, SKELETON.forearm - 0.07, 0.055)
    .ball(CUFF, [0, -SKELETON.forearm + 0.07, 0], 0.13, [1, 0.7, 1])
    .ball(SKIN, [0, -SKELETON.forearm, 0], 0.115)
    .finish('forearm', material);
  return { body, head, smile, shock, thigh, shin, shoe, upperArm, forearm };
}

/** Deck and wheels, plus the handlebars with their origin on the steering column. */
export function buildScooter(
  scene: Scene,
  material: Material,
): { readonly deck: Mesh; readonly bars: Mesh } {
  const sculptor = new Sculptor(scene);
  const { columnZ, gripY, gripZ } = SKELETON;
  sculptor
    .box(METAL, [0, 0.2, -0.02], [0.24, 0.06, 0.98])
    .box(RUBBER, [0, 0.235, -0.05], [0.19, 0.012, 0.72])
    .wheel(RUBBER, [0, 0.14, -0.58], 0.28, 0.075)
    .wheel(SHOE, [0, 0.14, -0.58], 0.13, 0.085);
  const deck = sculptor.finish('scooter-deck', material);
  const barZ = columnZ + gripZ;
  sculptor
    .wheel(RUBBER, [0, 0.14, 0.58], 0.28, 0.075)
    .wheel(SHOE, [0, 0.14, 0.58], 0.13, 0.085)
    .cord(
      METAL,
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
    .ball(LAMP, [0, 0.97, barZ + 0.08], 0.1);
  for (const side of [-1, 1]) {
    sculptor.cord(
      RED,
      [
        [side * 0.22, gripY, barZ],
        [side * 0.33, gripY, barZ],
      ],
      0.03,
    );
  }
  return { deck, bars: sculptor.finish('scooter-bars', material, [0, 0, columnZ]) };
}
