import type { Encounter } from './encounter';
import { part, type ModelPart, type Rgb } from './model';

/**
 * The lady and her dog on the lawn in front of the house. Both are invented.
 *
 * To change how they look, edit the lists of parts below and reload the page: each part is a box,
 * sphere, cylinder or cone with a color, its middle [x, y, z] and its size [x, y, z] in meters.
 * They look towards +z, y is up, and y = 0 is the ground. To change what they say, edit the texts
 * at the end. Where they stand is set in hudson.ts.
 */

const SKIN: Rgb = [0.91, 0.73, 0.57];
const LIPS: Rgb = [0.78, 0.36, 0.36];
const HAIR: Rgb = [0.15, 0.12, 0.13];
const CARDIGAN: Rgb = [0.93, 0.45, 0.62];
const JEANS: Rgb = [0.24, 0.34, 0.56];
const PEARL: Rgb = [0.98, 0.96, 0.9];
const SHOE: Rgb = [0.92, 0.92, 0.94];
const DARK: Rgb = [0.1, 0.1, 0.12];
const PURSE: Rgb = [0.2, 0.55, 0.55];
const BAG: Rgb = [0.35, 0.75, 0.35];
const LEASH: Rgb = [0.85, 0.2, 0.2];
const FUR: Rgb = [0.97, 0.96, 0.93];
const CREAM: Rgb = [0.89, 0.83, 0.73];
const TONGUE: Rgb = [0.95, 0.5, 0.55];
const POOP: Rgb = [0.4, 0.26, 0.14];

type Point = readonly [x: number, y: number, z: number];

/** A cord that hangs between two points, made of beads. */
function cord(color: Rgb, from: Point, to: Point, sag: number): ModelPart[] {
  const beads = 22;
  return Array.from({ length: beads + 1 }, (_, index) => {
    const share = index / beads;
    const at = (axis: 0 | 1 | 2): number => from[axis] + (to[axis] - from[axis]) * share;
    const drop = sag * 4 * share * (1 - share);
    return part('sphere', color, [at(0), at(1) - drop, at(2)], [0.07, 0.035, 0.035]);
  });
}

/**
 * An Asian woman of about 40, 1.35 m tall. Parts cannot be tilted, so her stoop is a row of spheres:
 * hips at the back, a round upper back, and the head low and well in front of the feet.
 */
export const LADY_PARTS: readonly ModelPart[] = [
  ...[-0.1, 0.1].flatMap((x) => [
    part('sphere', SHOE, [x, 0.05, 0.05], [0.13, 0.11, 0.26]),
    part('cylinder', JEANS, [x, 0.35, 0], [0.16, 0.56, 0.17]),
  ]),
  part('sphere', JEANS, [0, 0.64, -0.03], [0.37, 0.28, 0.34]),
  part('sphere', CARDIGAN, [0, 0.79, -0.01], [0.38, 0.38, 0.35]),
  part('sphere', CARDIGAN, [0, 0.92, 0.05], [0.4, 0.36, 0.37]),
  part('sphere', CARDIGAN, [0, 0.99, 0.12], [0.37, 0.26, 0.3]),
  ...[
    [0.76, 0.17],
    [0.84, 0.215],
    [0.91, 0.245],
  ].map(([y = 0, z = 0]) => part('sphere', PEARL, [0, y, z], [0.03, 0.03, 0.03])),
  // The arm with the leash points at the dog, the other one holds purse and bag.
  part('sphere', CARDIGAN, [-0.23, 0.94, 0.11], [0.24, 0.15, 0.15]),
  part('sphere', CARDIGAN, [-0.35, 0.88, 0.14], [0.22, 0.12, 0.12]),
  part('sphere', SKIN, [-0.46, 0.85, 0.15], [0.1, 0.1, 0.1]),
  part('sphere', CARDIGAN, [0.22, 0.88, 0.12], [0.15, 0.28, 0.15]),
  part('sphere', CARDIGAN, [0.25, 0.77, 0.22], [0.12, 0.12, 0.28]),
  part('sphere', SKIN, [0.26, 0.77, 0.38], [0.1, 0.1, 0.1]),
  part('box', PURSE, [0.3, 0.55, 0.2], [0.1, 0.2, 0.26]),
  part('box', DARK, [0.3, 0.69, 0.2], [0.02, 0.12, 0.16]),
  part('sphere', BAG, [0.26, 0.61, 0.42], [0.13, 0.15, 0.13]),
  part('cone', BAG, [0.26, 0.7, 0.42], [0.06, 0.08, 0.06]),
  // Head, black hair in a bob that is parted in the middle, and glasses.
  part('sphere', SKIN, [0, 1.05, 0.22], [0.12, 0.14, 0.15]),
  part('sphere', HAIR, [0, 1.17, 0.22], [0.37, 0.36, 0.36]),
  part('sphere', HAIR, [0, 1.07, 0.14], [0.36, 0.28, 0.24]),
  part('sphere', SKIN, [0, 1.14, 0.31], [0.3, 0.31, 0.28]),
  ...[-1, 1].flatMap((side) => [
    part('sphere', HAIR, [side * 0.075, 1.265, 0.305], [0.2, 0.11, 0.23]),
    part('sphere', HAIR, [side * 0.15, 1.11, 0.27], [0.1, 0.33, 0.22]),
    part('sphere', HAIR, [side * 0.065, 1.222, 0.433], [0.07, 0.018, 0.03]),
    part('sphere', DARK, [side * 0.065, 1.165, 0.433], [0.115, 0.105, 0.05]),
    part('sphere', PEARL, [side * 0.065, 1.165, 0.445], [0.095, 0.085, 0.045]),
    part('sphere', DARK, [side * 0.065, 1.165, 0.462], [0.04, 0.045, 0.025]),
  ]),
  part('sphere', SKIN, [0, 1.12, 0.455], [0.05, 0.05, 0.05]),
  part('sphere', LIPS, [0, 1.06, 0.435], [0.09, 0.028, 0.03]),
  ...cord(LEASH, [-0.47, 0.84, 0.15], [-1.5, 0.74, -0.2], 0.16),
];

/** A Great Pyrenees in the middle of something: front up, rear down, tail out of the way. */
export const DOG_PARTS: readonly ModelPart[] = [
  part('sphere', FUR, [0, 0.6, 0.22], [0.58, 0.62, 0.72]),
  part('sphere', FUR, [0, 0.49, -0.1], [0.6, 0.58, 0.72]),
  part('sphere', FUR, [0, 0.37, -0.4], [0.62, 0.5, 0.52]),
  ...[-0.17, 0.17].flatMap((x) => [
    part('cylinder', FUR, [x, 0.24, 0.36], [0.16, 0.46, 0.16]),
    part('sphere', FUR, [x, 0.06, 0.41], [0.19, 0.12, 0.25]),
    part('sphere', FUR, [x * 1.5, 0.24, -0.3], [0.26, 0.38, 0.42]),
    part('sphere', FUR, [x * 1.6, 0.06, -0.12], [0.17, 0.12, 0.3]),
  ]),
  // The thick collar of fur, with a leather one below.
  part('sphere', FUR, [0, 0.76, 0.42], [0.62, 0.6, 0.44]),
  part('sphere', CREAM, [0, 0.62, 0.56], [0.4, 0.34, 0.24]),
  part('sphere', LEASH, [0, 0.75, 0.53], [0.5, 0.09, 0.36]),
  part('sphere', FUR, [0, 1, 0.56], [0.4, 0.38, 0.42]),
  part('sphere', FUR, [0, 0.95, 0.76], [0.21, 0.18, 0.28]),
  part('sphere', DARK, [0, 0.99, 0.89], [0.09, 0.07, 0.07]),
  part('sphere', TONGUE, [0.03, 0.86, 0.82], [0.08, 0.13, 0.05]),
  ...[-1, 1].flatMap((side) => [
    part('sphere', CREAM, [side * 0.2, 0.99, 0.52], [0.1, 0.3, 0.19]),
    part('sphere', DARK, [side * 0.09, 1.05, 0.745], [0.055, 0.065, 0.04]),
    // Raised eyebrows: this is not easy.
    part('sphere', CREAM, [side * 0.09, 1.13, 0.72], [0.1, 0.03, 0.05]),
  ]),
  part('sphere', FUR, [0, 0.58, -0.64], [0.2, 0.22, 0.24]),
  part('sphere', FUR, [0, 0.76, -0.74], [0.2, 0.28, 0.2]),
  part('sphere', FUR, [0, 0.96, -0.7], [0.19, 0.24, 0.22]),
  part('sphere', CREAM, [0, 1.06, -0.58], [0.15, 0.15, 0.2]),
];

export const POOP_PARTS: readonly ModelPart[] = [
  part('sphere', POOP, [0, 0.05, 0], [0.34, 0.13, 0.34]),
  part('sphere', POOP, [0.01, 0.13, 0], [0.25, 0.11, 0.25]),
  part('sphere', POOP, [0, 0.2, 0.01], [0.16, 0.09, 0.16]),
  part('cone', POOP, [0, 0.27, 0.01], [0.09, 0.1, 0.09]),
];

export const LADY_ID = 'lawn-lady';
export const DOG_ID = 'lawn-dog';

export const LAWN_ENCOUNTER: Encounter = {
  id: 'lawn-visitors',
  nearDistance: 10,
  hitDistance: 0.95,
  cast: [
    {
      landmarkId: LADY_ID,
      name: 'Auntie Mai',
      person: 'adult',
      near: [
        'Take your time, Biscuit. It’s not our lawn!',
        'Don’t look at him! He gets stage fright!',
        'He’s not pooping. He’s gardening!',
        'I brought ONE bag. I have made a terrible mistake.',
        'Two miles we walked. Two MILES. And he picks here.',
        'Organic! Free-range! Locally sourced! You’re welcome!',
        'He ate a whole lasagna. We all live with that now.',
        'Shh! He’s on chapter three!',
        'That’s a hundred-pound dog and a sandwich bag, dear. Do the math.',
        'If anybody asks, we were never here!',
        'Push, Biscuit! Like we practiced!',
        'Oh, do slow down. You’re blowing the smell around!',
      ],
      hit: [
        'WHEEEEE! I mean… how DARE you!',
        'My back! …Oh. That actually fixed it.',
        'I can see my house from here! It’s not this one!',
        'I dropped the bag. Nobody move. NOBODY. MOVE.',
        'That’s it! I’m telling the neighborhood group chat!',
        'I’ve been launched by better scooters than that!',
        'Again! Again! …I mean, I’m calling your mother!',
        'My coffee is in orbit!',
      ],
    },
    {
      landmarkId: DOG_ID,
      name: 'Biscuit',
      near: [
        '*maintains eye contact*',
        '*strains with dignity*',
        '*is still going*',
        '*judges your scooter*',
        '*pretends to be a sheep*',
      ],
      hit: [
        '*was NOT finished*',
        '*becomes a cloud*',
        'BORK?!',
        '*flies majestically*',
        '*continues in mid-air*',
      ],
    },
  ],
};
