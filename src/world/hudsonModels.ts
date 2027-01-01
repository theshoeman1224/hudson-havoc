import { part, type ModelPart, type Rgb } from './model';

/** Original models for the hidden jokes in town. Each stands on its base and faces +Z. */

const WHITE: Rgb = [0.96, 0.95, 0.92];
const BLACK: Rgb = [0.1, 0.1, 0.12];
const RED: Rgb = [0.87, 0.22, 0.2];
const ORANGE: Rgb = [0.98, 0.5, 0.12];
const YELLOW: Rgb = [1, 0.82, 0.18];
const BLUE: Rgb = [0.25, 0.5, 0.86];
const PINK: Rgb = [0.96, 0.66, 0.76];
const DARK_PINK: Rgb = [0.88, 0.48, 0.62];
const TEAL: Rgb = [0.2, 0.62, 0.58];
const MINT: Rgb = [0.6, 0.85, 0.7];
const WOOD: Rgb = [0.6, 0.42, 0.28];
const SKIN: Rgb = [0.95, 0.75, 0.6];
const PAPER: Rgb = [0.98, 0.95, 0.85];
const DOUGH: Rgb = [0.87, 0.62, 0.34];

const both = (build: (side: 1 | -1) => ModelPart[]): ModelPart[] => [...build(1), ...build(-1)];

/** A high-top as big as a cottage, with a door, windows and a chimney. */
export const SHOE_PARTS: readonly ModelPart[] = [
  part('box', WHITE, [0, 0.25, 0.9], [3, 0.5, 6.6]),
  part('sphere', WHITE, [0, 0.55, 3.6], [2.9, 1.5, 2.4]),
  part('box', RED, [0, 1.15, 0.9], [2.7, 1.4, 4.8]),
  part('box', RED, [0, 2.7, -0.9], [2.6, 2.8, 2.4]),
  part('cylinder', RED, [0, 2.2, -0.9], [2.9, 3.6, 2.9]),
  part('cylinder', WHITE, [0, 4.05, -0.9], [3.05, 0.25, 3.05]),
  // Laces across the instep.
  ...[0, 1, 2, 3].map((index) =>
    part('box', WHITE, [0, 1.95 + index * 0.05, 2.4 - index * 0.55], [1.7, 0.14, 0.2]),
  ),
  ...both((side) => [
    part('cylinder', YELLOW, [side * 1.2, 3.05, -0.7], [0.75, 0.75, 0.75]),
    part('box', BLACK, [side * 1.4, 0.95, 0.2], [0.12, 1.1, 0.75]),
  ]),
  part('cone', TEAL, [0, 4.95, -0.9], [3.3, 1.7, 3.3]),
  part('box', WOOD, [0.75, 5.2, -1.3], [0.4, 1.3, 0.4]),
];

/** Pink, and far too big for the room around it. */
export const ELEPHANT_PARTS: readonly ModelPart[] = [
  part('sphere', PINK, [0, 2, -0.3], [2.5, 2.3, 3.2]),
  part('sphere', PINK, [0, 2.6, 1.5], [1.7, 1.7, 1.6]),
  ...both((side) => [
    part('cylinder', PINK, [side * 0.75, 0.6, 0.6], [0.75, 1.2, 0.75]),
    part('cylinder', PINK, [side * 0.75, 0.6, -1.1], [0.75, 1.2, 0.75]),
    part('sphere', DARK_PINK, [side * 1.15, 2.7, 1.2], [1.4, 1.6, 0.3]),
    part('sphere', BLACK, [side * 0.4, 2.85, 2.2], [0.17, 0.22, 0.14]),
    part('cone', WHITE, [side * 0.42, 2, 2.35], [0.2, 0.6, 0.2]),
    // The room: only its corners and beams are left.
    part('box', WOOD, [side * 2.1, 2.1, 2.9], [0.2, 4.2, 0.2]),
    part('box', WOOD, [side * 2.1, 2.1, -2.5], [0.2, 4.2, 0.2]),
    part('box', WOOD, [side * 2.1, 4.2, 0.2], [0.2, 0.2, 5.6]),
  ]),
  part('sphere', PINK, [0, 1.95, 2.45], [0.5, 1, 0.5]),
  part('sphere', PINK, [0, 1.35, 2.6], [0.4, 0.9, 0.42]),
  part('sphere', PINK, [0, 0.85, 2.8], [0.36, 0.4, 0.6]),
  part('box', WOOD, [0, 4.2, 2.9], [4.4, 0.2, 0.2]),
  part('box', WOOD, [0, 4.2, -2.5], [4.4, 0.2, 0.2]),
  // The lampshade it did not notice.
  part('cone', YELLOW, [0, 3.65, 1.4], [1.1, 0.6, 1.1]),
];

/** A rubber duck in a tutu, one leg up. */
export const BALLET_DUCK_PARTS: readonly ModelPart[] = [
  part('cylinder', ORANGE, [0, 0.45, 0], [0.12, 0.9, 0.12]),
  part('box', ORANGE, [0, 0.05, 0.12], [0.34, 0.08, 0.5]),
  part('box', ORANGE, [0.1, 1.05, -0.95], [0.12, 0.12, 0.9]),
  part('sphere', YELLOW, [0, 1.35, 0], [1, 0.95, 1.3]),
  part('cylinder', WHITE, [0, 1.2, 0], [2, 0.06, 2]),
  part('cylinder', PINK, [0, 1.27, 0], [1.6, 0.06, 1.6]),
  part('sphere', YELLOW, [0, 2.1, 0.3], [0.75, 0.75, 0.75]),
  part('box', ORANGE, [0, 2.05, 0.75], [0.3, 0.1, 0.3]),
  part('sphere', YELLOW, [0, 1.7, -0.6], [0.4, 0.45, 0.5]),
  ...both((side) => [part('sphere', BLACK, [side * 0.18, 2.2, 0.6], [0.1, 0.13, 0.08])]),
];

/** What everybody in town has heard of and nobody has seen: in sunglasses, on a swim ring. */
export const POND_MONSTER_PARTS: readonly ModelPart[] = [
  ...[0, 1, 2].map((index) =>
    part('sphere', TEAL, [0, 0.35 - index * 0.1, -1.9 - index * 1.9], [1.1, 1.8, 1.7]),
  ),
  part('sphere', MINT, [0, 0.95, -1.9], [0.35, 0.8, 0.5]),
  part('sphere', MINT, [0, 0.85, -3.8], [0.35, 0.8, 0.5]),
  part('cylinder', TEAL, [0, 1.3, 0], [0.9, 2.8, 0.9]),
  part('cylinder', RED, [0, 0.35, 0], [2.4, 0.5, 2.4]),
  part('cylinder', WHITE, [0, 0.45, 0], [1.6, 0.5, 1.6]),
  part('sphere', TEAL, [0, 2.9, 0.35], [1.2, 1.05, 1.7]),
  part('sphere', MINT, [0, 2.6, 0.75], [0.9, 0.5, 1.2]),
  part('box', BLACK, [0, 3.1, 1.02], [1.1, 0.3, 0.3]),
  ...both((side) => [
    part('cone', MINT, [side * 0.3, 3.6, 0.1], [0.25, 0.5, 0.25]),
    part('box', BLACK, [side * 0.55, 3.12, 0.6], [0.06, 0.08, 0.8]),
  ]),
];

/** Taller than its readers, and with a snail as a bookmark. */
export const BOOK_PARTS: readonly ModelPart[] = [
  ...both((side) => [
    part('box', BLUE, [side * 1.25, 1.8, 0], [2.4, 3.6, 0.16]),
    part('box', PAPER, [side * 1.2, 1.8, 0.16], [2.2, 3.3, 0.24]),
    ...[0, 1, 2, 3, 4].map((line) =>
      part(
        'box',
        BLACK,
        [side * 1.2, 2.9 - line * 0.5, 0.29],
        [1.6 - (line % 2) * 0.4, 0.07, 0.02],
      ),
    ),
  ]),
  part('box', RED, [0.2, 0.25, 0.32], [0.3, 0.5, 0.05]),
  part('sphere', DOUGH, [0.2, 0.55, 0.5], [0.5, 0.5, 0.25]),
  part('sphere', SKIN, [0.3, 0.32, 0.5], [0.8, 0.18, 0.2]),
  part('sphere', SKIN, [0.65, 0.5, 0.5], [0.14, 0.4, 0.14]),
];

/** A garden gnome who has had enough of gardens. */
export const TRAVELING_GNOME_PARTS: readonly ModelPart[] = [
  part('cylinder', RED, [0, 0.35, 0], [0.62, 0.7, 0.62]),
  part('cylinder', BLACK, [0, 0.36, 0], [0.65, 0.09, 0.65]),
  part('sphere', SKIN, [0, 0.8, 0], [0.46, 0.44, 0.46]),
  part('sphere', WHITE, [0, 0.66, 0.16], [0.44, 0.5, 0.26]),
  part('sphere', SKIN, [0, 0.8, 0.25], [0.12, 0.11, 0.12]),
  part('box', BLACK, [0, 0.89, 0.22], [0.4, 0.1, 0.06]),
  part('cone', TEAL, [0, 1.2, 0], [0.54, 0.66, 0.54]),
  // A suitcase, and a sign that says where to.
  part('box', WOOD, [0.75, 0.28, 0.05], [0.7, 0.5, 0.26]),
  part('box', YELLOW, [0.6, 0.32, 0.19], [0.18, 0.14, 0.02]),
  part('box', BLACK, [0.75, 0.57, 0.05], [0.26, 0.08, 0.06]),
  part('cylinder', WOOD, [-0.7, 0.9, 0], [0.07, 1.8, 0.07]),
  part('box', WHITE, [-0.55, 1.6, 0], [0.9, 0.3, 0.05]),
  part('cone', RED, [-0.05, 1.6, 0], [0.12, 0.2, 0.05]),
];

/** A ring of dough standing on its edge, with icing and sprinkles. */
const DONUT_PIECES = 14;
export const DONUT_PARTS: readonly ModelPart[] = Array.from(
  { length: DONUT_PIECES },
  (_, index) => {
    const angle = (index / DONUT_PIECES) * 2 * Math.PI;
    const [x, y] = [Math.cos(angle) * 1.15, 1.75 + Math.sin(angle) * 1.15];
    const sprinkle = [RED, YELLOW, BLUE, WHITE][index % 4] ?? WHITE;
    return [
      part('sphere', DOUGH, [x, y, 0], [1.15, 1.15, 0.95]),
      part('sphere', DARK_PINK, [x, y, -0.12], [0.98, 0.98, 0.9]),
      part('box', sprinkle, [x * 0.95, y, -0.56], [0.16, 0.06, 0.06]),
    ];
  },
).flat();

/** An open pavilion; the roof is out of the way of any jump. */
export const GAZEBO_PARTS: readonly ModelPart[] = [
  part('cylinder', WHITE, [0, 0.06, 0], [5.4, 0.12, 5.4]),
  part('cone', TEAL, [0, 4, 0], [6.4, 1.6, 6.4]),
  part('sphere', WHITE, [0, 4.9, 0], [0.4, 0.4, 0.4]),
  ...Array.from({ length: 6 }, (_, index) => {
    const angle = (index / 6) * 2 * Math.PI;
    return part(
      'cylinder',
      WHITE,
      [Math.cos(angle) * 2.4, 1.65, Math.sin(angle) * 2.4],
      [0.18, 3.2, 0.18],
    );
  }),
];
