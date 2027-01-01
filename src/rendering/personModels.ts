import type { Material } from '@babylonjs/core/Materials/material';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { LOOKS, type Look, type LookId } from '../people/looks';
import { BUILDS } from '../people/person';
import { Sculptor } from './character/sculptor';

const WHITE = '#ffffff';
const INK = '#22222a';
const MOUTH = '#b8454a';
const FRAMES = '#2b2f3a';

/** Hidden originals. Everybody with the same look is an instance of these. */
export interface PersonModel {
  /** Feet at the origin, facing +Z. */
  readonly body: Mesh;
  /** Hang down from the origin, and fit both sides. */
  readonly arm: Mesh;
  readonly leg: Mesh;
}

/** Where the limbs are attached, to each side of the middle. */
export const LIMBS = {
  adult: { hip: 0.1, shoulder: 0.25 },
  kid: { hip: 0.075, shoulder: 0.19 },
} as const;

interface Head {
  readonly y: number;
  readonly size: number;
}

export function buildPerson(scene: Scene, material: Material, id: LookId): PersonModel {
  const look: Look = LOOKS[id];
  const { kind, skin, top, bottom, shoes, extras = [] } = look;
  const { hip, shoulder, top: crown } = BUILDS[kind];
  const isKid = kind === 'kid';
  const size = isKid ? 0.4 : 0.36;
  const head: Head = { y: crown - size / 2 - 0.02, size };
  const width = isKid ? 0.165 : 0.22;

  const body = new Sculptor(scene)
    .pill(top, { bottom: hip - 0.06, top: shoulder + 0.08, radius: width, depth: 0.72 })
    .ball(bottom, [0, hip, 0], width * 2, [1, 0.7, 0.76])
    .pill(skin, { bottom: shoulder, top: head.y, radius: isKid ? 0.06 : 0.07 });
  if (extras.includes('skirt')) {
    body.pill(bottom, { bottom: hip * 0.55, top: hip + 0.1, radius: width * 1.12, depth: 0.9 });
  }
  if (extras.includes('stripes')) {
    for (const share of [0.3, 0.6]) {
      const y = hip + (shoulder - hip) * share;
      body.band(WHITE, y, 0, width * 2.06, 0.05, width * 1.5);
    }
  }
  if (extras.includes('backpack')) {
    body.ball(
      '#3f8fd2',
      [0, (hip + shoulder) / 2 + 0.04, -width * 0.85],
      width * 2,
      [0.9, 1.15, 0.6],
    );
  }
  addFace(body, head, look);
  addHair(body, head, look);

  const armLength = (shoulder - hip) * (isKid ? 0.95 : 1.08);
  const thick = isKid ? 0.055 : 0.065;
  const arm = new Sculptor(scene)
    .pill(top, { bottom: -armLength * 0.55, top: thick, radius: thick })
    .pill(skin, { bottom: -armLength, top: -armLength * 0.4, radius: thick * 0.8 })
    .ball(skin, [0, -armLength, 0], thick * 2.3, [1, 1, 1], 4);
  const leg = new Sculptor(scene)
    .pill(bottom, { bottom: -hip + 0.06, top: thick, radius: thick * 1.35 })
    .ball(shoes, [0, -hip + 0.06, 0.05], isKid ? 0.17 : 0.2, [0.85, 0.65, 1.45], 4);
  const finish = (sculptor: Sculptor, name: string): Mesh => {
    const mesh = sculptor.finish(`${id} ${name}`, material);
    mesh.isVisible = false;
    return mesh;
  };
  return { body: finish(body, 'body'), arm: finish(arm, 'arm'), leg: finish(leg, 'leg') };
}

/** Three stars that circle above somebody who just landed. */
export function buildStars(scene: Scene, material: Material): Mesh {
  const sculptor = new Sculptor(scene);
  for (let index = 0; index < 3; index += 1) {
    const angle = (index / 3) * 2 * Math.PI;
    const [x, z] = [Math.sin(angle) * 0.32, Math.cos(angle) * 0.32];
    // Two crossed diamonds read as a star from a distance.
    sculptor
      .ball('#ffd84a', [x, 0, z], 0.16, [1, 0.35, 0.35], 2)
      .ball('#ffd84a', [x, 0, z], 0.16, [0.35, 1, 0.35], 2)
      .ball('#ffd84a', [x, 0, z], 0.16, [0.35, 0.35, 1], 2);
  }
  const mesh = sculptor.finish('stars', material);
  mesh.isVisible = false;
  return mesh;
}

function addFace(body: Sculptor, { y, size }: Head, { skin, hair, extras = [] }: Look): void {
  const front = size * 0.45;
  body.ball(skin, [0, y, 0], size).ball(skin, [0, y - size * 0.05, front + 0.02], size * 0.16);
  for (const side of [-1, 1]) {
    const x = side * size * 0.19;
    body
      .ball(WHITE, [x, y + size * 0.08, front - 0.01], size * 0.24, [1, 1.2, 0.5], 6)
      .ball(INK, [x, y + size * 0.07, front + 0.025], size * 0.11, [1, 1.2, 0.5], 4)
      .ball(skin, [side * size * 0.5, y, 0], size * 0.2, [0.6, 1, 1], 4);
  }
  body.ball(MOUTH, [0, y - size * 0.24, front - 0.015], size * 0.26, [1, 0.4, 0.4], 6);
  if (extras.includes('glasses')) {
    for (const side of [-1, 1]) {
      body.ring(FRAMES, [side * size * 0.2, y + size * 0.08, front + 0.035], size * 0.3, 0.018);
    }
  }
  if (extras.includes('beard')) {
    body.ball(hair, [0, y - size * 0.34, size * 0.2], size * 0.72, [1, 0.62, 0.8]);
  }
}

function addHair(body: Sculptor, { y, size }: Head, { hair, style, hat = WHITE }: Look): void {
  const cover = (color: string, grow = 1.08): void => {
    body.ball(color, [0, y + size * 0.14, -size * 0.1], size * grow, [1, 0.92, 0.98]);
  };
  switch (style) {
    case 'bald':
      // A fringe around the back of the head.
      body.ball(hair, [0, y - size * 0.06, -size * 0.14], size * 1.02, [1.04, 0.5, 0.9]);
      break;
    case 'short':
      cover(hair);
      break;
    case 'long':
      cover(hair);
      body.ball(hair, [0, y - size * 0.3, -size * 0.25], size, [1.02, 1.35, 0.62]);
      break;
    case 'bun':
      cover(hair);
      body.ball(hair, [0, y + size * 0.62, -size * 0.2], size * 0.5);
      break;
    case 'pigtails':
      cover(hair);
      for (const side of [-1, 1]) {
        body
          .ball(
            hair,
            [side * size * 0.66, y + size * 0.05, -size * 0.1],
            size * 0.44,
            [0.8, 1.3, 0.8],
          )
          .ball(
            '#f2c230',
            [side * size * 0.52, y + size * 0.24, -size * 0.08],
            size * 0.16,
            [1, 1, 1],
            4,
          );
      }
      break;
    case 'curly':
      for (let index = 0; index < 9; index += 1) {
        const angle = (index / 9) * 2 * Math.PI;
        const [x, z] = [Math.sin(angle) * size * 0.4, Math.cos(angle) * size * 0.34];
        body.ball(
          hair,
          [x, y + size * (z > 0.05 ? 0.42 : 0.2), z - size * 0.12],
          size * 0.52,
          [1, 1, 1],
          5,
        );
      }
      body.ball(hair, [0, y + size * 0.5, -size * 0.1], size * 0.7, [1, 0.8, 1], 6);
      break;
    case 'cap':
      body.ball(hair, [0, y, -size * 0.12], size * 1.04);
      cover(hat, 1.12);
      body.ball(hat, [0, y + size * 0.24, size * 0.55], size * 0.8, [0.9, 0.12, 0.9], 6);
      break;
    case 'propeller':
      body.ball(hair, [0, y, -size * 0.12], size * 1.04);
      cover(hat, 1.12);
      body
        .pill('#f2c230', { bottom: y + size * 0.5, top: y + size * 0.84, radius: 0.012 })
        .ball('#3f8fd2', [size * 0.26, y + size * 0.82, 0], size * 0.5, [1, 0.12, 0.3], 4)
        .ball('#f2c230', [-size * 0.26, y + size * 0.82, 0], size * 0.5, [1, 0.12, 0.3], 4);
      break;
  }
}
