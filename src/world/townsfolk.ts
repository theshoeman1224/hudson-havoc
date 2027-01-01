import type { FamilyMember, Outing } from '../people/outing';
import type { Spot } from './playground';

/**
 * Who is out and about in Hudson: families on the sidewalks, and kids on the lawn beside the school.
 * All of them are invented. The ways follow the middle of sidewalks on the map and cross no street.
 * To change how people look, see src/people/looks.ts.
 */

const way = (...points: readonly (readonly [x: number, z: number])[]): Spot[] =>
  points.map(([x, z]) => ({ x, z }));

const member = (look: FamilyMember['look'], beside: number, behind: number): FamilyMember => ({
  look,
  beside,
  behind,
});

const FAMILIES: readonly Outing[] = [
  {
    kind: 'stroll',
    id: 'family-driveway',
    way: way(
      [-30.6, 10.2],
      [-19.8, 16],
      [-8.8, 21.3],
      [2.2, 26.4],
      [13.3, 31.7],
      [24.4, 36.6],
      [39, 42.9],
    ),
    speed: 1.2,
    members: [
      member('dad-plaid', 0.1, 0),
      member('kid-propeller', -0.3, 0.9),
      member('kid-pigtails', 0.4, 1.3),
      member('mom-bun', 0, 2.3),
    ],
  },
  {
    kind: 'stroll',
    id: 'family-east',
    way: way(
      [138.5, 75.5],
      [150.2, 78.1],
      [162, 80.7],
      [173.8, 83.1],
      [185.7, 85.3],
      [197.6, 87.6],
    ),
    speed: 1.1,
    members: [
      member('kid-stripes', 0.1, 0),
      member('mom-curly', -0.2, 1.1),
      member('dad-cap', 0.3, 2),
      member('kid-curly', -0.2, 2.9),
    ],
  },
  {
    kind: 'stroll',
    id: 'family-far-east',
    way: way([227.2, 91.9], [251.6, 94.4], [276.2, 97.1], [301, 100.4], [325.6, 105.5]),
    speed: 1.3,
    members: [
      member('mom-long', 0.1, 0),
      member('kid-backpack', -0.2, 1),
      member('kid-cap', 0.3, 1.8),
    ],
  },
  {
    kind: 'stroll',
    id: 'family-west',
    way: way(
      [-199.8, -88.7],
      [-178.8, -76.2],
      [-157.7, -63.9],
      [-136.4, -51.5],
      [-115.2, -38.9],
      [-94.5, -26.6],
    ),
    speed: 1.2,
    members: [
      member('dad-bald', -0.35, 0),
      member('mom-long', 0.4, 0.2),
      member('kid-cap', -0.3, 1.2),
      member('kid-pigtails', 0.3, 1.5),
      member('kid-stripes', 0, 2.4),
    ],
  },
  {
    kind: 'stroll',
    id: 'family-school',
    way: way(
      [-294.5, -439.7],
      [-308, -460.1],
      [-321.4, -480.6],
      [-328.1, -490.9],
      [-334.3, -501.5],
    ),
    speed: 1.1,
    members: [
      member('mom-curly', 0.2, 0),
      member('kid-curly', -0.3, 0.9),
      member('kid-backpack', 0.3, 1.5),
      member('dad-cap', -0.1, 2.5),
    ],
  },
  {
    kind: 'stroll',
    id: 'family-downtown',
    way: way(
      [-1461.3, -115.1],
      [-1467.4, -104.4],
      [-1473.7, -93.4],
      [-1479.7, -82.8],
      [-1489.2, -66],
    ),
    speed: 1,
    members: [
      member('dad-plaid', -0.3, 0),
      member('mom-bun', 0.4, 0.1),
      member('kid-propeller', 0.1, 1.2),
    ],
  },
];

/** The big lawn southwest of the school, clear of trees and sheds. */
const SCHOOL_FIELD: Outing = {
  kind: 'recess',
  id: 'school-kid',
  middle: { x: -374, z: -437 },
  radius: 32,
  looks: [
    'kid-propeller',
    'kid-pigtails',
    'kid-stripes',
    'kid-curly',
    'kid-backpack',
    'kid-cap',
    'kid-pigtails',
    'kid-stripes',
    'kid-propeller',
    'kid-cap',
    'kid-curly',
    'kid-backpack',
    'kid-stripes',
    'kid-pigtails',
    'kid-propeller',
    'kid-curly',
    'kid-cap',
    'kid-backpack',
    'kid-propeller',
    'kid-pigtails',
  ],
};

export const HUDSON_OUTINGS: readonly Outing[] = [...FAMILIES, SCHOOL_FIELD];
