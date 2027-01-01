import type { PickupKind, PickupSpot } from '../pickups/pickup';

type Spots = readonly (readonly [x: number, z: number])[];

function spots(place: string, kind: PickupKind, at: Spots): PickupSpot[] {
  return at.map(([x, z], index) => ({ id: `${place}-${kind}-${index + 1}`, kind, x, z }));
}

/** On a quiet corner of the test block, behind the start. */
export const TEST_BLOCK_PICKUPS: readonly PickupSpot[] = [
  ...spots('block', 'gas', [[12, -50]]),
  ...spots('block', 'beer', [[-12, -50]]),
];

/**
 * In the lanes of the town, about 145 m from one to the next, and never at a junction. The first
 * ones lie close to the driveway where every ride starts. Some lie on fields.
 */
export const HUDSON_PICKUPS: readonly PickupSpot[] = [
  ...spots('town', 'gas', [
    [19, 21],
    [144, 346],
    [346, -205],
    [-88, 479],
    [-408, 129],
    [-237, -351],
    [562, 237],
    [566, -171],
    [-542, -130],
    [408, -584],
    [-583, 407],
    [631, -406],
    [-527, -619],
    [637, 733],
    [-791, -319],
    [-825, 483],
    [938, 547],
    [-1035, -139],
    [-1090, 229],
    [-1108, -482],
    [1138, 730],
    [1341, -330],
    [1369, 412],
    [-1396, 33],
    [-1350, -327],
    [1478, -566],
    [-1490, 482],
    [-1611, -170],
    [-1591, -573],
    [-1752, 719],
  ]),
  ...spots('town', 'beer', [
    [89, 49],
    [-162, 309],
    [379, 242],
    [436, -64],
    [96, 520],
    [-384, -202],
    [395, -415],
    [-529, 225],
    [-32, -600],
    [-611, 9],
    [-583, -330],
    [-359, -581],
    [-594, 658],
    [-839, -166],
    [905, 420],
    [-893, 290],
    [-924, -486],
    [970, 706],
    [-1168, 352],
    [-1218, 34],
    [1264, 525],
    [-1255, -450],
    [1313, -547],
    [1499, 347],
    [-1473, -117],
    [1486, 683],
    [-1509, 315],
    [-1681, 77],
    [-1621, -421],
    [-1650, 515],
    [-1761, -122],
  ]),
];
