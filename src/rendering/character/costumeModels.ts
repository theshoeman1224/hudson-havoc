import type { Material } from '@babylonjs/core/Materials/material';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import type { CostumeId } from '../../config/costumes';
import { Sculptor, type Point } from './sculptor';

const SAUSAGE = '#c9492f';
const SAUSAGE_DARK = '#a93721';
const BUN = '#eab269';
const BUN_DARK = '#d1934a';
const MUSTARD = '#ffd23f';
const PICKLE = '#5f9a38';
const PICKLE_DARK = '#3f7327';
const PICKLE_LIGHT = '#8dbb52';

/** Height of the face hole, shared by all costumes because the person inside is the same. */
export const FACE_Y = 1.64;
const FACE_HOLE = 0.29;

interface CostumeModel {
  /** How far forward the head sits, so that the face fills the hole. */
  readonly faceZ: number;
  readonly sculpt: (sculptor: Sculptor) => void;
}

interface Capsule {
  readonly bottom: number;
  readonly top: number;
  readonly radius: number;
  readonly depth: number;
}

/** A wavy line of sauce on the front (1) or back (-1) surface of a capsule. */
function sauceLine(body: Capsule, from: number, to: number, side: 1 | -1): Point[] {
  const count = Math.ceil((to - from) * 48);
  return Array.from({ length: count + 1 }, (_, index) => {
    const y = from + ((to - from) * index) / count;
    const x = 0.075 * Math.sin(y * 26);
    // Distance into a rounded end, where the surface curves inwards.
    const cap = Math.max(0, y - (body.top - body.radius), body.bottom + body.radius - y);
    const surface = Math.sqrt(Math.max(body.radius ** 2 - cap ** 2 - x ** 2, 0));
    return [x, y, side * (surface * body.depth + 0.008)];
  });
}

const HOT_DOG: CostumeModel = {
  faceZ: 0.125,
  sculpt: (sculptor) => {
    const sausage: Capsule = { bottom: 0.56, top: 2.2, radius: 0.25, depth: 0.95 };
    sculptor.pill(SAUSAGE, sausage);
    for (const side of [-1, 1]) {
      sculptor
        .pill(BUN, { x: side * 0.27, bottom: 0.68, top: 2.04, radius: 0.195, depth: 1.12 })
        .cord(
          BUN_DARK,
          [
            [side * 0.462, 0.95, 0],
            [side * 0.462, 1.78, 0],
          ],
          0.008,
          5,
        );
    }
    sculptor
      .ring(SAUSAGE_DARK, [0, FACE_Y, 0.225], FACE_HOLE, 0.036)
      .cord(MUSTARD, sauceLine(sausage, 0.72, 1.4, 1), 0.026, 6)
      .cord(MUSTARD, sauceLine(sausage, 1.87, 2.1, 1), 0.026, 6)
      .cord(MUSTARD, sauceLine(sausage, 0.72, 2.1, -1), 0.026, 6);
  },
};

const PICKLE_SUIT: CostumeModel = {
  faceZ: 0.19,
  sculpt: (sculptor) => {
    const bottom = 0.56;
    const top = 2.22;
    const depth = 0.9;
    /** Center line and radius at `t` from 0 (bottom) to 1 (top); slightly bent, like a pickle. */
    const at = (t: number): { x: number; y: number; radius: number } => {
      const along = -Math.cos(Math.PI * t);
      return {
        x: -0.05 + 0.07 * along ** 2,
        y: bottom + (top - bottom) * (0.5 + 0.5 * along),
        radius: Math.max(0.36 * Math.sin(Math.PI * t) ** 0.8, 0.002),
      };
    };
    const slices = Array.from({ length: 25 }, (_, index) => at(index / 24));
    sculptor.loaf(
      PICKLE,
      slices.map(({ x, y }): Point => [x, y, 0]),
      slices.map(({ radius }) => radius),
      depth,
    );
    const bumps = 60;
    for (let index = 0; index < bumps; index += 1) {
      const { x, y, radius } = at(0.1 + (0.8 * (index + 0.5)) / bumps);
      const angle = index * 2.4;
      const side = Math.sin(angle) * radius * 0.97;
      const front = Math.cos(angle) * radius * 0.97 * depth;
      if (front > 0 && Math.hypot(side, y - FACE_Y) < 0.21) {
        continue; // Keep the face clear.
      }
      sculptor.ball(
        PICKLE_LIGHT,
        [x + side, y, front],
        0.05 + 0.006 * ((index * 7) % 5),
        [1, 1, 1],
        3,
      );
    }
    sculptor.ring(PICKLE_DARK, [0, FACE_Y, 0.29], FACE_HOLE, 0.036).cord(
      PICKLE_DARK,
      [
        [0.01, 2.18, 0],
        [0.03, 2.26, 0],
        [0.07, 2.31, 0],
      ],
      0.028,
    );
  },
};

type Mascot = Extract<CostumeId, 'hot-dog' | 'pickle'>;
const MODELS: Readonly<Record<Mascot, CostumeModel>> = {
  'hot-dog': HOT_DOG,
  pickle: PICKLE_SUIT,
};

/** Builds the foam shell worn over the shared rider, with its origin at `origin`. */
export function buildCostume(
  scene: Scene,
  material: Material,
  id: Mascot,
  origin: Point,
): { readonly mesh: Mesh; readonly faceZ: number } {
  const { sculpt, faceZ } = MODELS[id];
  const sculptor = new Sculptor(scene);
  sculpt(sculptor);
  return { mesh: sculptor.finish(`costume-${id}`, material, origin), faceZ };
}
