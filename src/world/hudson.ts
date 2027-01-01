import type { EasterEgg } from '../easter-eggs/easterEgg';
import {
  BALLET_DUCK_PARTS,
  BOOK_PARTS,
  DONUT_PARTS,
  ELEPHANT_PARTS,
  GAZEBO_PARTS,
  POND_MONSTER_PARTS,
  SHOE_PARTS,
  TRAVELING_GNOME_PARTS,
} from './hudsonModels';
import { DOG_ID, DOG_PARTS, LADY_ID, LADY_PARTS, LAWN_ENCOUNTER, POOP_PARTS } from './neighbors';
import { part, type ModelPart, type Rgb } from './model';
import type { PlayArea } from './playArea';
import { beachBalls, bins, cones, pins, toaster, type Landmark } from './playground';
import { block, ramp } from './solids';

/**
 * Hand-placed things on the Hudson map. Heights are measured from the ground. Everything to play
 * with stands in public parks and fields; homes, schools, churches, cemeteries and memorials have
 * nothing of the kind. The one exception is the lady with her dog at the start, which the user asked for.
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

const HOME: PlayArea = {
  id: 'home',
  statics: [],
  props: [],
  gadgets: [],
  eggs: [],
  encounters: [LAWN_ENCOUNTER],
  landmarks: [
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
    // She looks at the street; the dog faces her, with the rest behind it.
    { id: LADY_ID, at: byHouse(2.9, 5.2), heading: HEADING + Math.PI, parts: LADY_PARTS },
    { id: DOG_ID, at: byHouse(5, 5), heading: HEADING - Math.PI / 2, parts: DOG_PARTS },
    { id: 'lawn-surprise', at: byHouse(5.7, 5), parts: POOP_PARTS },
    { id: 'hedge', at: byHouse(17.5, 6), heading: HEADING, parts: HEDGE_PARTS },
  ],
};

/** Ride up to something to discover it. */
function reach(
  landmark: Landmark,
  radius: number,
  egg: Pick<EasterEgg, 'id' | 'name' | 'hint'>,
): EasterEgg {
  const { x, z } = landmark.at;
  const region = { base: { x, y: -1, z }, radius, height: 5 };
  return { ...egg, points: 250, trigger: { kind: 'reach', region }, landmarkId: landmark.id };
}

const DONUT: Landmark = {
  id: 'donut',
  // Half sunk, so that a fast rider clears it.
  at: { x: 110, y: -0.9, z: 508 },
  collider: { x: 3, y: 3.2, z: 0.8 },
  parts: DONUT_PARTS,
};
const GNOME: Landmark = {
  id: 'traveling-gnome',
  at: { x: 58, y: 0, z: 552 },
  heading: 2.2,
  collider: { x: 0.6, y: 1.4, z: 0.6 },
  parts: TRAVELING_GNOME_PARTS,
};
const FIELD_PINS = pins('field-pin', { x: 150, z: 540 });

/** The wide playing field by the pond. */
const STUNT_FIELD: PlayArea = {
  id: 'stunt-field',
  statics: [
    ramp({ x: 82, z: 500, heading: 0, degrees: 16, length: 6, width: 5 }),
    ramp({ x: 110, z: 495, heading: 0, degrees: 24, length: 8, width: 6 }),
    ramp({ x: 82, z: 532, heading: Math.PI, degrees: 20, length: 7, width: 5 }),
  ],
  props: [
    ...FIELD_PINS,
    ...cones(
      'field-cone',
      [0, 1, 2, 3, 4, 5].map((index) => ({ x: 96 + index * 6, z: 548 })),
    ),
    ...beachBalls('field-ball', [
      { x: 128, z: 520 },
      { x: 132, z: 526 },
      { x: 68, z: 516 },
    ]),
  ],
  landmarks: [DONUT, GNOME],
  gadgets: [
    toaster('field-toaster-1', { x: 134, z: 500 }),
    toaster('field-toaster-2', { x: 62, z: 530 }),
  ],
  eggs: [
    {
      id: 'glazed-over',
      name: 'Glazed over',
      hint: 'A breakfast rises behind a ramp on the big field by the pond. Clear it in style.',
      points: 250,
      trigger: {
        kind: 'trick-over',
        region: { base: { x: DONUT.at.x, y: 2, z: DONUT.at.z }, radius: 2.8, height: 20 },
      },
      landmarkId: DONUT.id,
    },
    {
      id: 'split-happens',
      name: 'Split happens',
      hint: 'Ten pins wait on the big field by the pond. All of them have to go.',
      points: 250,
      trigger: { kind: 'topple-all', objectIds: FIELD_PINS.map(({ id }) => id) },
    },
    reach(GNOME, 3, {
      id: 'gnome-away-from-home',
      name: 'Gnome away from home',
      hint: 'A small traveler with a suitcase waits where the field meets the pond.',
    }),
  ],
};

const MONSTER: Landmark = {
  id: 'pond-monster',
  at: { x: 14, y: 0, z: 594 },
  heading: 2.1,
  collider: { x: 2.4, y: 3.4, z: 2.4 },
  parts: POND_MONSTER_PARTS,
};
const POND: PlayArea = {
  id: 'pond',
  statics: [],
  props: [],
  gadgets: [],
  landmarks: [MONSTER],
  eggs: [
    reach(MONSTER, 6, {
      id: 'nessie-visiting',
      name: 'A cousin from Scotland',
      hint: 'Something in the big pond wears sunglasses.',
    }),
  ],
};

const SKATE_HEADING = 2.23;
const SKATE_PARK: PlayArea = {
  id: 'skate-park',
  statics: [
    ramp({ x: -752, z: -518, heading: SKATE_HEADING, degrees: 18, length: 5, width: 4 }),
    block(-741, -519, { x: 3, y: 0.5, z: 1.2 }, [0.5, 0.62, 0.72], SKATE_HEADING),
  ],
  props: [
    ...cones('skate-cone', [
      { x: -747, z: -526 },
      { x: -743, z: -529 },
      { x: -739, z: -532 },
    ]),
    ...bins('skate-bin', [
      { x: -734, z: -522 },
      { x: -733, z: -523.2 },
    ]),
  ],
  landmarks: [],
  gadgets: [],
  eggs: [],
};

const BOOK: Landmark = {
  id: 'giant-book',
  at: { x: -1541, y: 0, z: -16 },
  heading: 2.8,
  collider: { x: 4.9, y: 3.6, z: 0.6 },
  parts: BOOK_PARTS,
};
const LIBRARY_PARK: PlayArea = {
  id: 'library-park',
  statics: [],
  props: beachBalls('library-ball', [{ x: -1552, z: -26 }]),
  landmarks: [{ id: 'gazebo', at: { x: -1555, y: 0, z: -38 }, parts: GAZEBO_PARTS }, BOOK],
  gadgets: [],
  eggs: [
    reach(BOOK, 4, {
      id: 'long-overdue',
      name: 'Long overdue',
      hint: 'Somebody forgot to return this one. It is taller than the park benches downtown.',
    }),
  ],
};

const LIONS_FIELD: PlayArea = {
  id: 'lions-field',
  statics: [ramp({ x: -1148, z: -232, heading: Math.PI / 2, degrees: 18, length: 6, width: 5 })],
  props: [
    ...cones('lions-cone', [
      { x: -1130, z: -252 },
      { x: -1124, z: -252 },
      { x: -1118, z: -252 },
    ]),
    ...beachBalls('lions-ball', [
      { x: -1122, z: -240 },
      { x: -1116, z: -230 },
    ]),
  ],
  landmarks: [],
  gadgets: [toaster('lions-toaster', { x: -1140, z: -246 })],
  eggs: [],
};

const SHOE: Landmark = {
  id: 'giant-shoe',
  at: { x: 905, y: 0, z: 446 },
  heading: 2.4,
  collider: { x: 2.9, y: 4.2, z: 7 },
  parts: SHOE_PARTS,
};
const SHOE_FIELD: PlayArea = {
  id: 'shoe-field',
  statics: [
    ramp({ x: 900, z: 400, heading: Math.PI / 2, degrees: 18, length: 6, width: 5 }),
    ramp({ x: 932, z: 400, heading: -Math.PI / 2, degrees: 18, length: 6, width: 5 }),
  ],
  props: [
    ...cones(
      'shoe-cone',
      [0, 1, 2, 3, 4].map((index) => ({ x: 900 + index * 6, z: 420 })),
    ),
    ...bins('shoe-bin', [
      { x: 911, z: 441 },
      { x: 912.2, z: 441.4 },
    ]),
  ],
  landmarks: [SHOE],
  gadgets: [toaster('shoe-toaster', { x: 940, z: 430 })],
  eggs: [
    reach(SHOE, 7, {
      id: 'if-the-shoe-fits',
      name: 'If the shoe fits',
      hint: 'Beside the old animal farm, somebody lives in their footwear.',
    }),
  ],
};

const ELEPHANT: Landmark = {
  id: 'elephant',
  at: { x: 1168, y: 0, z: -14 },
  collider: { x: 4.4, y: 3.8, z: 5.6 },
  parts: ELEPHANT_PARTS,
};
const ANIMAL_FARM: PlayArea = {
  id: 'animal-farm',
  statics: [],
  props: beachBalls('farm-ball', [
    { x: 1162, z: -8 },
    { x: 1174, z: -20 },
  ]),
  landmarks: [ELEPHANT],
  gadgets: [],
  eggs: [
    reach(ELEPHANT, 6, {
      id: 'elephant-in-the-room',
      name: 'The elephant in the room',
      hint: 'In the park of the old animal farm stands what nobody wants to mention.',
    }),
  ],
};

const DUCKS: readonly Landmark[] = [
  { x: 1300, z: 26 },
  { x: 1296.5, z: 30 },
  { x: 1303.5, z: 30 },
].map(({ x, z }, index) => ({
  id: `ballet-duck-${index + 1}`,
  at: { x, y: 0, z },
  heading: Math.PI,
  collider: { x: 0.9, y: 2.4, z: 0.9 },
  parts: BALLET_DUCK_PARTS,
}));
const SWAN_LAKE: PlayArea = {
  id: 'swan-lake',
  statics: [],
  props: [],
  landmarks: DUCKS,
  gadgets: [],
  eggs: DUCKS.slice(0, 1).map((duck) =>
    reach(duck, 6, {
      id: 'swan-lake-understudies',
      name: 'The understudies',
      hint: 'The swans called in sick. Somebody has to dance on the lake.',
    }),
  ),
};

export const HUDSON_AREAS: readonly PlayArea[] = [
  HOME,
  STUNT_FIELD,
  POND,
  SKATE_PARK,
  LIBRARY_PARK,
  LIONS_FIELD,
  SHOE_FIELD,
  ANIMAL_FARM,
  SWAN_LAKE,
];
