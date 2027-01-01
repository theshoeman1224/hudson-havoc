import type { Vec3 } from '../core/pose';
import type { Region } from '../core/region';
import type { EasterEgg } from '../easter-eggs/easterEgg';
import { part, type ModelPart, type Prop, type Rgb } from './model';

/**
 * Fictional gameplay objects on the test block: things to knock over, gadgets and hidden jokes.
 * They are placed by hand and independent of the ground they stand on.
 */

/** Something that stays in place. */
export interface Landmark {
  readonly id: string;
  /** Middle of the base. */
  readonly at: Readonly<Vec3>;
  /** Turn around the vertical axis, in radians. */
  readonly heading?: number;
  /** Without a collider, the rider passes through. */
  readonly collider?: Readonly<Vec3>;
  readonly parts: readonly ModelPart[];
}

/** Throws the rider up when touched at `minSpeed` or faster, so nobody can bounce by parking. */
export interface Gadget extends Landmark {
  readonly pad: Region;
  readonly upSpeed: number;
  readonly minSpeed: number;
  /** Parts that pop up when the gadget fires. */
  readonly popUp: readonly ModelPart[];
}

const WHITE: Rgb = [0.96, 0.95, 0.92];
const BLACK: Rgb = [0.1, 0.1, 0.12];
const RED: Rgb = [0.87, 0.22, 0.2];
const ORANGE: Rgb = [0.98, 0.5, 0.12];
const YELLOW: Rgb = [1, 0.82, 0.18];
const BLUE: Rgb = [0.25, 0.5, 0.86];
const GREEN: Rgb = [0.22, 0.5, 0.36];
const WATER: Rgb = [0.42, 0.76, 0.92];
const SKIN: Rgb = [0.95, 0.75, 0.6];
const MOON: Rgb = [0.98, 0.92, 0.62];
const CHROME: Rgb = [0.78, 0.81, 0.85];
const TOAST: Rgb = [0.85, 0.6, 0.3];
const CRUST: Rgb = [0.6, 0.36, 0.16];

export interface Spot {
  readonly x: number;
  readonly z: number;
}

/** A prop with a box collider, standing on level ground. */
function standing(
  id: string,
  { x, z }: Spot,
  size: Vec3,
  mass: number,
  parts: readonly ModelPart[],
): Prop {
  const position = { x, y: size.y / 2, z };
  return { id, parts, body: { shape: { kind: 'box', size }, mass, position, restitution: 0.2 } };
}

const CONE_PARTS: readonly ModelPart[] = [
  part('box', ORANGE, [0, 0.03, 0], [0.5, 0.06, 0.5]),
  part('cone', ORANGE, [0, 0.4, 0], [0.42, 0.7, 0.42]),
  part('cylinder', WHITE, [0, 0.38, 0], [0.25, 0.11, 0.25]),
];
const CONE_SPOTS: readonly Spot[] = [
  // Along the first straight.
  { x: 2.8, z: -34 },
  { x: -2.8, z: -30 },
  { x: 2.8, z: -26 },
  // A slalom on the cross road.
  ...[10, 15, 20, 25, 30, 35].map((x) => ({ x, z: 48 })),
];

const BIN_PARTS: readonly ModelPart[] = [
  part('cylinder', GREEN, [0, 0.45, 0], [0.62, 0.9, 0.62]),
  part('cylinder', BLACK, [0, 0.94, 0], [0.7, 0.1, 0.7]),
  part('sphere', CHROME, [0, 1, 0], [0.16, 0.12, 0.16]),
];
const BIN_SPOTS: readonly Spot[] = [
  { x: 18.6, z: -12 },
  { x: 18.6, z: -10.8 },
  { x: 18.6, z: -4 },
  { x: -35.6, z: 36 },
  { x: -35.6, z: 37.2 },
  { x: -35.6, z: 38.4 },
];

const PIN_PARTS: readonly ModelPart[] = [
  part('sphere', WHITE, [0, 0.3, 0], [0.34, 0.6, 0.34]),
  part('cylinder', WHITE, [0, 0.62, 0], [0.14, 0.3, 0.14]),
  part('cylinder', RED, [0, 0.66, 0], [0.17, 0.06, 0.17]),
  part('sphere', WHITE, [0, 0.84, 0], [0.22, 0.24, 0.22]),
];
const PIN_ROWS = 4;
const PIN_SPACING = 0.8;
/** The front pin; the rows widen away from the lane. */
const FIRST_PIN: Spot = { x: 42, z: -26 };
const BEACH_BALL_RADIUS = 0.45;
const BEACH_BALL_PARTS: readonly ModelPart[] = [
  part('sphere', WHITE, [0, 0.45, 0], [0.9, 0.9, 0.9]),
  part('cylinder', RED, [0, 0.45, 0], [0.92, 0.16, 0.92]),
];
const BEACH_BALL_SPOTS: readonly Spot[] = [
  { x: 52, z: 19.5 },
  { x: 56.5, z: 8 },
];

const numbered = (name: string, index: number): string => `${name}-${index + 1}`;

/** Ids are the name and a number, so give every group in a place its own name. */
export function cones(name: string, spots: readonly Spot[]): Prop[] {
  return spots.map((spot, index) =>
    standing(numbered(name, index), spot, { x: 0.46, y: 0.76, z: 0.46 }, 2, CONE_PARTS),
  );
}

export function bins(name: string, spots: readonly Spot[]): Prop[] {
  return spots.map((spot, index) =>
    standing(numbered(name, index), spot, { x: 0.62, y: 1, z: 0.62 }, 6, BIN_PARTS),
  );
}

/** Ten pins; the rows widen away from the front one, in the direction of `heading`. */
export function pins(name: string, front: Spot, heading = 0): Prop[] {
  const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
  return Array.from({ length: PIN_ROWS }, (_, row) =>
    Array.from({ length: row + 1 }, (_unused, index) => {
      const [side, ahead] = [(index - row / 2) * PIN_SPACING, row * PIN_SPACING];
      return { x: front.x + side * cos + ahead * sin, z: front.z - side * sin + ahead * cos };
    }),
  )
    .flat()
    .map((spot, index) =>
      standing(numbered(name, index), spot, { x: 0.28, y: 0.95, z: 0.28 }, 1.5, PIN_PARTS),
    );
}

export function beachBalls(name: string, spots: readonly Spot[]): Prop[] {
  return spots.map(({ x, z }, index) => ({
    id: numbered(name, index),
    parts: BEACH_BALL_PARTS,
    body: {
      shape: { kind: 'sphere', radius: BEACH_BALL_RADIUS },
      mass: 1,
      position: { x, y: BEACH_BALL_RADIUS, z },
      restitution: 0.7,
    },
  }));
}

const BOWLING = pins('pin', FIRST_PIN);

export const PROPS: readonly Prop[] = [
  ...cones('cone', CONE_SPOTS),
  ...bins('bin', BIN_SPOTS),
  ...BOWLING,
  ...beachBalls('beach-ball', BEACH_BALL_SPOTS),
];

const HILL_TOP_Y = 20 * Math.sin((11 * Math.PI) / 180);
const GNOME: Vec3 = { x: -31.6, y: HILL_TOP_Y, z: -9.4 };
const DUCK: Vec3 = { x: 54, y: 0, z: 14 };
/** Behind the big ramp, under the flight path. */
const MOON_SPOT: Vec3 = { x: 0, y: 0, z: 27 };

/** A crescent standing on its lower tip, made of overlapping balls. */
const MOON_PARTS: readonly ModelPart[] = Array.from({ length: 11 }, (_, index) => {
  const share = index / 5 - 1;
  const angle = share * 1.95;
  const size = 0.62 - 0.44 * Math.abs(share) ** 1.5;
  return part(
    'sphere',
    MOON,
    [0.35 - Math.cos(angle) * 0.75, 0.95 + Math.sin(angle) * 0.75, 0],
    [size, size, size * 0.7],
  );
});

export const LANDMARKS: readonly Landmark[] = [
  {
    id: 'gnome',
    at: GNOME,
    collider: { x: 0.6, y: 1.4, z: 0.6 },
    parts: [
      part('cylinder', BLUE, [0, 0.35, 0], [0.62, 0.7, 0.62]),
      part('cylinder', BLACK, [0, 0.36, 0], [0.65, 0.09, 0.65]),
      part('sphere', SKIN, [0, 0.8, 0], [0.46, 0.44, 0.46]),
      part('sphere', WHITE, [0, 0.66, 0.16], [0.44, 0.5, 0.26]),
      part('sphere', SKIN, [0, 0.8, 0.25], [0.12, 0.11, 0.12]),
      part('cone', RED, [0, 1.2, 0], [0.54, 0.66, 0.54]),
    ],
  },
  {
    id: 'duck',
    at: DUCK,
    collider: { x: 1.5, y: 2.2, z: 1.9 },
    parts: [
      part('sphere', YELLOW, [0, 0.75, 0], [1.6, 1.3, 2.1]),
      part('sphere', YELLOW, [0, 1.1, -0.9], [0.6, 0.6, 0.7]),
      part('sphere', YELLOW, [0, 1.75, 0.55], [1, 1, 1]),
      part('box', ORANGE, [0, 1.68, 1.12], [0.44, 0.14, 0.4]),
      part('sphere', BLACK, [-0.24, 1.92, 0.94], [0.14, 0.18, 0.12]),
      part('sphere', BLACK, [0.24, 1.92, 0.94], [0.14, 0.18, 0.12]),
    ],
  },
  {
    id: 'pool',
    at: DUCK,
    parts: [
      part('cylinder', WHITE, [0, 0.02, 0], [6.4, 0.04, 6.4]),
      part('cylinder', WATER, [0, 0.03, 0], [5.8, 0.05, 5.8]),
    ],
  },
  {
    id: 'moon',
    at: MOON_SPOT,
    collider: { x: 1.2, y: 1.9, z: 0.5 },
    parts: MOON_PARTS,
  },
];

/** The top of a giant toaster, set flush into the ground. */
export function toaster(id: string, { x, z }: Spot): Gadget {
  const base = { x, y: 0, z };
  const slice = (offset: number): ModelPart[] => [
    part('box', CRUST, [offset, -0.1, 0], [0.26, 0.5, 1.5]),
    part('box', TOAST, [offset, -0.1, 0], [0.28, 0.42, 1.38]),
  ];
  return {
    id,
    at: base,
    pad: { base: { x, y: -0.5, z }, radius: 1.5, height: 1 },
    upSpeed: 16,
    minSpeed: 2,
    parts: [
      part('box', RED, [0, 0.02, 0], [2.9, 0.05, 2.6]),
      part('box', CHROME, [0, 0.03, 0], [2.5, 0.05, 2.2]),
      part('box', BLACK, [-0.55, 0.035, 0], [0.42, 0.05, 1.7]),
      part('box', BLACK, [0.55, 0.035, 0], [0.42, 0.05, 1.7]),
    ],
    popUp: [...slice(-0.55), ...slice(0.55)],
  };
}

export const GADGETS: readonly Gadget[] = [
  toaster('toaster-1', { x: -9, z: -28 }),
  toaster('toaster-2', { x: 12, z: 36 }),
];

export const EASTER_EGGS: readonly EasterEgg[] = [
  {
    id: 'gnome-sweet-gnome',
    name: 'Gnome sweet gnome',
    hint: 'Someone small enjoys the view from the hill.',
    points: 250,
    trigger: {
      kind: 'reach',
      region: { base: { ...GNOME, y: GNOME.y - 0.5 }, radius: 3, height: 3 },
    },
    landmarkId: 'gnome',
  },
  {
    id: 'duck-duck-scooter',
    name: 'Duck, duck, scooter',
    hint: 'Something squeaky hides behind the tallest building.',
    points: 250,
    trigger: { kind: 'reach', region: { base: { ...DUCK, y: -0.5 }, radius: 3.6, height: 4 } },
    landmarkId: 'duck',
  },
  {
    id: 'human-bowling-ball',
    name: 'Human bowling ball',
    hint: 'Ten pins, no ball. Improvise.',
    points: 250,
    trigger: { kind: 'topple-all', objectIds: BOWLING.map(({ id }) => id) },
  },
  {
    id: 'over-the-moon',
    name: 'Over the moon',
    hint: 'The cow did it without tricks. You should not.',
    points: 250,
    trigger: {
      kind: 'trick-over',
      region: { base: { ...MOON_SPOT, y: 1.9 }, radius: 2.5, height: 20 },
    },
    landmarkId: 'moon',
  },
];
