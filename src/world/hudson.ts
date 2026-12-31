import { part, type ModelPart, type Rgb } from './model';
import type { Landmark } from './playground';

/**
 * Hand-placed scenery on the Hudson map, around the house where the ride starts. Scenery only:
 * nothing here scores. Heights are measured from the ground.
 */

const WHITE: Rgb = [0.96, 0.96, 0.95];
const BLACK: Rgb = [0.12, 0.12, 0.14];
const STEEL: Rgb = [0.75, 0.77, 0.8];
const GOLD: Rgb = [0.88, 0.72, 0.3];
const RED: Rgb = [0.78, 0.17, 0.2];
const NAVY: Rgb = [0.16, 0.2, 0.42];
const ORANGE: Rgb = [0.95, 0.42, 0.12];
const BARK: Rgb = [0.45, 0.34, 0.25];
const LEAF: Rgb = [0.4, 0.62, 0.3];
const SHRUB: Rgb = [0.2, 0.38, 0.2];
const HEDGE: Rgb = [0.27, 0.47, 0.23];
const YELLOW: Rgb = [0.98, 0.84, 0.25];

/** The front of the house runs along this direction, so its surroundings are turned the same way. */
const FRONT_LEFT = { x: 56.3, z: 62.1 };
const HEADING = -0.297;

/** Meters to the right along the front of the house, and towards the street. */
function byHouse(right: number, towardsStreet: number): Landmark['at'] {
  const [cos, sin] = [Math.cos(HEADING), Math.sin(HEADING)];
  return {
    x: FRONT_LEFT.x + right * cos - towardsStreet * sin,
    y: 0,
    z: FRONT_LEFT.z - right * sin - towardsStreet * cos,
  };
}

const STRIPES = 7;
const FLAG_PARTS: readonly ModelPart[] = [
  part('cylinder', STEEL, [0, 3, 0], [0.09, 6, 0.09]),
  part('sphere', GOLD, [0, 6.05, 0], [0.18, 0.18, 0.18]),
  ...Array.from({ length: STRIPES }, (_, index) =>
    part('box', index % 2 === 0 ? RED : WHITE, [0.75, 5.72 - index * 0.12, 0], [1.4, 0.12, 0.03]),
  ),
  part('box', NAVY, [0.35, 5.54, 0], [0.6, 0.48, 0.05]),
];

const HOOP_PARTS: readonly ModelPart[] = [
  part('box', BLACK, [-0.3, 0.12, 0], [0.9, 0.24, 0.7]),
  part('cylinder', BLACK, [0, 1.6, 0], [0.12, 3.2, 0.12]),
  part('box', BLACK, [0.25, 3.1, 0], [0.5, 0.1, 0.1]),
  part('box', WHITE, [0.5, 3.3, 0], [0.05, 0.95, 1.4]),
  part('box', BLACK, [0.51, 3.15, 0], [0.06, 0.4, 0.5]),
  part('cylinder', ORANGE, [0.82, 3.02, 0], [0.5, 0.04, 0.5]),
  part('cylinder', WHITE, [0.82, 2.82, 0], [0.38, 0.36, 0.38]),
];

const YOUNG_TREE_PARTS: readonly ModelPart[] = [
  part('cylinder', BARK, [0, 0.6, 0], [0.12, 1.2, 0.12]),
  part('sphere', LEAF, [0, 1.7, 0], [1.9, 1.5, 1.9]),
  part('sphere', LEAF, [0.35, 2.3, 0.1], [1.2, 1.2, 1.2]),
  part('sphere', LEAF, [-0.4, 2.1, -0.1], [1.1, 1.1, 1.1]),
];

const SHRUB_PARTS: readonly ModelPart[] = [
  part('sphere', SHRUB, [-0.7, 0.4, 0], [1.1, 0.95, 0.9]),
  part('sphere', SHRUB, [0.4, 0.5, 0], [1.4, 1.2, 1]),
];

const HEDGE_PARTS: readonly ModelPart[] = [0, 1, 2, 3].flatMap((index) => [
  part('sphere', HEDGE, [index - 1.5, 0.5, 0], [1.4, 1.3, 1.2]),
  part('sphere', YELLOW, [index - 1.7, 0.45, -0.62], [0.14, 0.14, 0.14]),
  part('sphere', YELLOW, [index - 1.3, 0.75, -0.55], [0.14, 0.14, 0.14]),
]);

export const HUDSON_SCENERY: readonly Landmark[] = [
  {
    id: 'flagpole',
    at: byHouse(13.7, -1),
    heading: HEADING,
    collider: { x: 0.2, y: 6, z: 0.2 },
    parts: FLAG_PARTS,
  },
  {
    id: 'hoop',
    at: byHouse(15, 3.2),
    heading: HEADING,
    collider: { x: 0.9, y: 3.2, z: 0.7 },
    parts: HOOP_PARTS,
  },
  {
    id: 'young-tree',
    at: byHouse(8, 4.5),
    heading: HEADING,
    collider: { x: 0.2, y: 2, z: 0.2 },
    parts: YOUNG_TREE_PARTS,
  },
  { id: 'shrubs', at: byHouse(10.9, 0.9), heading: HEADING, parts: SHRUB_PARTS },
  { id: 'hedge', at: byHouse(17.5, 6), heading: HEADING, parts: HEDGE_PARTS },
];
