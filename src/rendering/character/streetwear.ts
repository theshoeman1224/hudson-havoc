import type { Material } from '@babylonjs/core/Materials/material';
import type { Scene } from '@babylonjs/core/scene';
import { SKELETON } from '../../player/riderAnimator';
import { Sculptor, type Point } from './sculptor';
import type { RiderParts } from './riderParts';

const ink = '#171825',
  ash = '#2e3041',
  coal = '#222437',
  steel = '#596175',
  silver = '#d9e6f1',
  ivory = '#fff9ea',
  rose = '#ff3b92',
  violet = '#9558f7',
  red = '#ff3328',
  gold = '#ffca3c',
  skin = '#e2a47c',
  nose = '#ce8861',
  blush = '#e98971';

// Coordinates are in metres in the standing pose, then baked relative to the hips.
function oval(s: Sculptor, c: string, at: Point, w: number, h = w, d = w, tilt = 0): void {
  let segments = 3;
  if (w > 0.4) segments = 10;
  else if (w > 0.09) segments = 5;
  s.ball(c, at, 1, [w, h, d], segments, tilt);
}
function taper(s: Sculptor, c: string, points: Point[], radii: number[], depth = 1): void {
  s.loaf(
    c,
    points.map(([x, y, z]) => [x, y, z / depth]),
    radii,
    depth,
    7,
  );
}

function motif(s: Sculptor, kind: 'Rocker' | 'Emo', y: number, z: number, k: number): void {
  const flip = Math.sign(z);
  function piece(color: string, coords: [number, number][], offset = 0): void {
    s.patch(
      color,
      coords.map(([u, v]) => [-flip * u * k, y + v * k, z + offset * flip]),
    );
  }
  if (kind === 'Rocker') {
    piece(gold, [
      [-0.12, 1],
      [0.78, 1],
      [0.03, 0.17],
      [-0.64, -0.13],
    ]);
    piece(gold, [
      [-0.64, -0.13],
      [0.03, 0.17],
      [0.62, 0.17],
      [0.06, -0.13],
    ]);
    piece(gold, [
      [0.62, 0.17],
      [-0.12, -0.05],
      [-0.5, -1.04],
    ]);
  } else {
    piece(rose, [
      [-0.25, -0.51],
      [-0.96, 0.25],
      [-0.96, 0.64],
      [-0.66, 0.89],
      [-0.29, 0.89],
      [-0.04, 0.64],
      [-0.36, 0.04],
      [-0.05, 0.04],
    ]);
    piece(rose, [
      [-0.25, -0.51],
      [-0.05, 0.04],
      [-0.14, -0.64],
    ]);
    piece(rose, [
      [0.15, 0.51],
      [0.4, 0.89],
      [0.68, 0.89],
      [0.96, 0.64],
      [0.96, 0.25],
      [0.21, 0.17],
      [-0.08, 0.17],
    ]);
    piece(rose, [
      [0.21, 0.17],
      [0.96, 0.25],
      [0, -0.79],
      [-0.04, -0.74],
    ]);
    piece(
      ivory,
      [
        [-0.75, 0.43],
        [-0.75, 0.58],
        [-0.56, 0.73],
        [-0.41, 0.73],
      ],
      0.004,
    );
  }
}

function curls(s: Sculptor): void {
  const tones = ['#171720', '#101016', '#24232c', '#191821', '#1f1e27'];
  oval(s, '#111118', [0, 1.755, -0.104], 0.635, 0.598, 0.514);
  oval(s, '#17161e', [0, 1.92, -0.021], 0.619, 0.387, 0.466);
  // Layers of loose ringlets with a little extra lift over the part.
  for (let i = 0; i < 11; i++) {
    const angle = (i - 5) * 0.39;
    const sx = Math.sin(angle),
      sz = -Math.cos(angle);
    const points: Point[] = [],
      radii: number[] = [];
    const phase = i * 2.42;
    const end = 1.449 + 0.048 * Math.cos(phase) + 0.055 * Math.abs(sx);
    for (let n = 0; n <= 18; n++) {
      const t = n / 18,
        turn = phase + t * Math.PI * (5.52 + 0.39 * Math.sin(i));
      const r =
        0.15 + 0.166 * Math.sin((Math.min(t * 2.15, 1) * Math.PI) / 2) + 0.032 * Math.cos(turn);
      const wave = 0.045 * Math.sin(turn);
      points.push([sx * r + sz * wave, 2.042 + (end - 2.042) * t, -0.042 + sz * r - sx * wave]);
      radii.push(n === 0 ? 0.023 : 0.092 * (1 - 0.38 * t) * Math.min(1, (1 - t) * 7));
    }
    taper(s, tones[(i * 3) % 5] ?? ink, points, radii);
  }
  for (const j of [-1, 1]) {
    frontCurls(s, j, tones);
    sideCurls(s, j);
  }
}

function frontCurls(s: Sculptor, j: number, tones: readonly string[]): void {
  for (let k = 0; k < 3; k++) {
    const points: Point[] = [],
      radii: number[] = [];
    for (let n = 0; n <= 14; n++) {
      const t = n / 14,
        p = t * Math.PI * 0.83;
      const u = t * 12.6 + k * 1.8;
      points.push([
        -0.065 + j * (0.295 + 0.065 * j) * Math.sin(p * 0.73),
        1.895 + (0.14 + 0.046 * j) * Math.cos(p) + 0.039 * Math.sin(u) + k * 0.014,
        0.178 - 0.11 * t + 0.053 * Math.cos(u) - k * 0.076,
      ]);
      radii.push(0.094 * Math.min(1, 0.58 + t * 4, 5 * (1 - t)));
    }
    taper(s, tones[(k + 2 + j) % 5] ?? ink, points, radii);
  }
}

function sideCurls(s: Sculptor, j: number): void {
  for (let k = 0; k < 2; k++) {
    const points: Point[] = [],
      radii: number[] = [];
    for (let n = 0; n <= 18; n++) {
      const t = n / 18,
        u = t * 18.9 + j + k * 2.3;
      points.push([
        j * (0.268 + 0.076 * Math.sin(t * 2.08) + 0.046 * Math.cos(u)),
        1.982 - t * (0.578 - 0.033 * k) + 0.017 * Math.sin(u),
        0.066 + 0.048 * Math.sin(u) - 0.172 * k,
      ]);
      radii.push(0.058 * (1 - 0.44 * t) * Math.min(1, 8 * (1 - t)));
    }
    taper(s, k ? '#14141c' : '#202029', points, radii);
  }
  const points: Point[] = [],
    radii: number[] = [];
  for (let n = 0; n <= 16; n++) {
    const t = n / 16,
      u = t * 15.6 + j;
    points.push([
      j * (0.211 + 0.032 * Math.cos(u) + 0.002 * t),
      1.911 - t * (0.319 + 0.032 * j),
      0.159 + 0.035 * Math.sin(u),
    ]);
    radii.push(0.054 * (1 - 0.56 * t) * Math.min(1, 6 * (1 - t)));
  }
  taper(s, '#1b1b23', points, radii);
}

function head(s: Sculptor, woman: boolean, rock: boolean): void {
  const rockerHair = woman ? '#111118' : '#251e2a';
  const hair = rock ? rockerHair : '#1d1930',
    light = rock ? '#483041' : '#392f55';
  oval(s, skin, [0, 1.688, 0.035], woman ? 0.478 : 0.511, 0.512, 0.47);

  for (const j of [-1, 1]) {
    ear(s, j, woman, rock);
    eye(s, j, woman, hair);
  }
  oval(s, nose, [0, 1.65, 0.27], 0.061, 0.055, 0.055);
  if (!woman) beard(s, hair);
  oval(s, hair, [0, 1.794, -0.028], 0.552, 0.509, 0.486);
  for (const j of [-1, 1]) {
    oval(s, hair, [j * 0.206, 1.796, 0.084], 0.106, 0.305, 0.16, -j * 0.22);
  }
  if (rock && woman) {
    curls(s);
  } else if (rock) {
    mohawk(s);
  } else {
    emoSides(s, hair, light, woman);
    emoFringe(s, hair, light, woman);
  }
}

function beard(s: Sculptor, hair: string): void {
  taper(
    s,
    hair,
    [
      [0, 1.437, 0.137],
      [0, 1.47, 0.16],
      [0, 1.496, 0.2],
      [0, 1.507, 0.204],
    ],
    [0.017, 0.052, 0.047, 0],
    0.55,
  );
  for (const j of [-1, 1])
    for (let i = 0; i < 3; i++)
      s.cord(
        '#723c32',
        [
          [j * (0.113 + i * 0.02), 1.55 + i * 0.012, 0.202 - i * 0.008],
          [j * (0.111 + i * 0.02), 1.533 + i * 0.012, 0.19 - i * 0.008],
        ],
        0.004,
      );
}

function ear(s: Sculptor, j: number, woman: boolean, rock: boolean): void {
  oval(s, skin, [j * 0.23, 1.646, 0.021], 0.104, 0.135, 0.095);
  oval(s, nose, [j * 0.246, 1.647, 0.055], 0.061, 0.086, 0.05);
  oval(
    s,
    woman ? gold : silver,
    [j * 0.253, 1.595, woman && rock ? 0.146 : 0.071],
    woman ? 0.049 : 0.03,
  );
  if (woman) oval(s, gold, [j * 0.253, 1.564, rock ? 0.146 : 0.071], 0.021, 0.054, 0.021);
}

function eye(s: Sculptor, j: number, woman: boolean, hair: string): void {
  oval(s, blush, [j * 0.136, 1.629, woman ? 0.218 : 0.226], 0.071, 0.032, 0.021, 0);
  oval(s, ink, [j * 0.09, 1.719, 0.245], 0.126, 0.139, 0.043);
  oval(s, '#fffdf7', [j * 0.09, 1.712, 0.248], 0.118, 0.134, 0.052);
  oval(s, ink, [j * 0.084, 1.71, 0.272], 0.065, 0.084, 0.03);
  oval(s, '#ffffff', [j * 0.076, 1.729, 0.287], 0.018);
  if (woman)
    s.cord(
      ink,
      [
        [j * 0.134, 1.755, 0.232],
        [j * 0.163, 1.766, 0.213],
      ],
      0.008,
    );
  s.cord(
    hair,
    [
      [j * 0.045, 1.796, 0.245],
      [j * 0.093, 1.818, 0.221],
      [j * 0.143, 1.806, 0.196],
    ],
    woman ? 0.009 : 0.014,
  );
}

function mohawk(s: Sculptor): void {
  for (let i = 0; i < 6; i++) {
    const t = i * 0.505 - 0.86;
    const pt = (r: number, f = 0): Point => [
      0,
      1.786 + r * Math.cos(t + f),
      0.01 - r * Math.sin(t + f),
    ];
    taper(
      s,
      i % 2 ? '#e62233' : red,
      [pt(0.154), pt(0.238), pt(0.338, 0.045), pt(0.452 - i * 0.012, 0.155)],
      [0.045, 0.11, 0.074, 0],
    );
  }
}

function emoSides(s: Sculptor, hair: string, light: string, woman: boolean): void {
  oval(s, hair, [0, 1.872, 0.007], 0.584, 0.428, 0.503);
  for (const j of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const u = 0.206 - 0.023 * i,
        z = 0.095 - i * 0.091,
        h = woman ? 1.31 + i * 0.046 : 1.56 + i * 0.038;
      taper(
        s,
        i === 2 ? light : hair,
        [
          [j * u, 1.96, z],
          [j * (u + 0.018), 1.79, z],
          [j * (u + 0.046), h + 0.108, z],
          [j * (u + 0.107), h, z + 0.03],
        ],
        [0.012, 0.083, 0.051, 0],
      );
    }
    if (woman)
      taper(
        s,
        rose,
        [
          [j * 0.233, 1.858, 0.086],
          [j * 0.287, 1.64, 0.066],
          [j * 0.277, 1.49, 0.093],
          [j * 0.307, 1.317, 0.128],
        ],
        [0, 0.031, 0.027, 0],
      );
  }
}

function emoFringe(s: Sculptor, hair: string, light: string, woman: boolean): void {
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * 0.083;
    taper(
      s,
      i % 2 ? light : hair,
      [
        [x, 1.919, -0.114],
        [x, 1.752, -0.199],
        [x, woman ? 1.585 : 1.68, -0.233],
        [x * 1.42, (woman ? 1.459 : 1.584) + Math.abs(x) * 0.55, -0.266],
      ],
      [0.04, 0.088, 0.057, 0],
    );
  }
  taper(
    s,
    hair,
    [
      [-0.16, 1.961, 0.11],
      [-0.072, 1.978, 0.191],
      [0.045, 1.912, 0.223],
      [0.154, 1.812, 0.209],
      [0.216, 1.631, 0.189],
    ],
    [0.058, 0.12, 0.097, 0.058, 0],
    0.73,
  );
  taper(
    s,
    light,
    [
      [-0.15, 1.992, 0.102],
      [-0.049, 2, 0.186],
      [0.083, 1.947, 0.225],
      [0.193, 1.834, 0.208],
      [0.235, 1.705, 0.192],
    ],
    [0.022, 0.069, 0.052, 0.043, 0],
    0.78,
  );
  taper(
    s,
    rose,
    [
      [-0.103, 2.025, 0.141],
      [-0.027, 1.991, 0.247],
      [0.072, 1.94, 0.273],
      [0.174, 1.829, 0.246],
      [0.212, 1.722, 0.204],
    ],
    [0.006, 0.026, 0.029, 0.021, 0],
  );
  taper(
    s,
    rose,
    [
      [0.08, 1.98, -0.17],
      [0.128, 1.814, -0.282],
      [0.16, 1.665, -0.291],
      [0.201, 1.59, -0.245],
    ],
    [0, 0.033, 0.028, 0],
  );
}

function torso(s: Sculptor, woman: boolean, rock: boolean): void {
  const jacket = rock ? coal : '#332c4d',
    denim = rock ? '#375281' : '#252539',
    w = woman ? 0.9 : 1;
  oval(s, skin, [0, 1.431, 0.015], 0.211, 0.22, 0.207);
  oval(s, denim, [0, 0.919, -0.03], 0.409, 0.23, 0.294);
  taper(
    s,
    jacket,
    [
      [0, 0.901, -0.02],
      [0, 0.927, -0.02],
      [0, 1.049, -0.02],
      [0, 1.264, 0],
      [0, 1.355, 0.012],
      [0, 1.408, 0.012],
      [0, 1.421, 0.012],
    ],
    [0, 0.223, 0.218, 0.263 * w, 0.257 * w, 0.183, 0.058],
    0.718,
  );
  belt(s, rock);
  if (rock) {
    s.patch(red, [
      [-0.085, 1.398, 0.202],
      [0.085, 1.398, 0.202],
      [0.054, 0.981, 0.184],
      [-0.054, 0.981, 0.184],
    ]);
    for (const j of [-1, 1]) {
      s.patch(steel, [
        [0.055 * j, 1.411, 0.202],
        [0.195 * j, 1.354, 0.17],
        [0.117 * j, 1.318, 0.204],
        [0.047 * j, 1.202, 0.201],
      ]);
      s.patch('#444857', [
        [0.117 * j, 1.334, 0.203],
        [0.174 * j, 1.277, 0.163],
        [0.05 * j, 1.072, 0.176],
        [0.04 * j, 1.219, 0.214],
      ]);
      s.cord(
        silver,
        [
          [0.074 * j, 1.375, 0.212],
          [0.039 * j, 1.219, 0.211],
          [0.041 * j, 0.993, 0.19],
        ],
        0.006,
      );
      oval(s, silver, [0.138 * j, 1.35, 0.203], 0.028);
      s.cord(
        steel,
        [
          [0.114 * j, 1.056, 0.141],
          [0.176 * j, 1.121, 0.098],
        ],
        0.012,
      );
    }
    s.box(silver, [0, 0.951, 0.157], [0.101, 0.073, 0.024]).box(
      ink,
      [0, 0.951, 0.176],
      [0.065, 0.042, 0.018],
    );
    motif(s, 'Rocker', 1.187, -0.206, 0.158);
    for (const j of [-1, 1])
      s.cord(
        red,
        [
          [j * 0.115, 1.363, -0.161],
          [j * 0.156, 1.21, -0.152],
          [j * 0.13, 1.014, -0.153],
        ],
        0.013,
      );
  } else {
    oval(s, violet, [0, 1.36, -0.094], 0.546, 0.242, 0.427);
    oval(s, jacket, [0, 1.442, -0.083], 0.452, 0.143, 0.333);
    for (const j of [-1, 1]) {
      s.cord(
        violet,
        [
          [j * 0.2, 1.404, -0.132],
          [j * 0.184, 1.405, 0.079],
          [j * 0.11, 1.385, 0.143],
          [0, 1.37, 0.16],
        ],
        0.043,
      );
      s.cord(
        ivory,
        [
          [j * 0.072, 1.375, 0.18],
          [j * 0.083, 1.268, 0.195],
        ],
        0.007,
      );
    }
    motif(s, 'Emo', 1.142, 0.196, 0.102);
    motif(s, 'Emo', 1.118, -0.21, 0.134);
  }
}

export function buildStreetwear(
  scene: Scene,
  material: Material,
  woman: boolean,
  costume: 'rocker' | 'emo',
): RiderParts {
  const s = new Sculptor(scene);
  const rock = costume === 'rocker';
  const { hips } = SKELETON;
  const origin: Point = [hips.x, hips.y, hips.z];
  torso(s, woman, rock);
  const body = s.finish('costume-' + costume, material, origin);
  head(s, woman, rock);
  const face = s.finish('head', material, origin);
  s.cord(
    woman ? '#912e40' : '#4c2322',
    [
      [-0.074, 1.588, 0.239],
      [-0.042, 1.563, 0.24],
      [0, 1.556, 0.239],
      [0.042, 1.564, 0.24],
      [0.074, 1.592, 0.24],
    ],
    0.009,
  );

  const smile = s.finish('smile', material, origin);
  const shock = s
    .ball(ink, [0, 1.565, 0.237], 0.091, [0.92, 1, 0.4], 6)
    .finish('shock', material, origin);
  return { body, head: face, smile, shock, ...limbs(s, material, rock) };
}

function limbs(
  s: Sculptor,
  material: Material,
  rock: boolean,
): Pick<RiderParts, 'thigh' | 'shin' | 'shoe' | 'upperArm' | 'forearm'> {
  const { upperArm, forearm, thigh, shin } = SKELETON;
  const denim = rock ? '#375281' : '#252539';
  const accent = rock ? red : violet;
  const limb = (c: string, length: number, radius: number) =>
    s.cord(
      c,
      [
        [0, 0, 0],
        [0, -length, 0],
      ],
      radius,
      10,
    );
  limb(denim, thigh, 0.098);
  if (rock) {
    for (const y of [-0.21, -0.26])
      s.cord(
        '#8da8c4',
        [
          [-0.048, y, 0.085],
          [0, y + 0.008, 0.102],
          [0.048, y + 0.01, 0.085],
        ],
        0.009,
        5,
      );
  }
  const pants = s.finish('thigh', material);
  const leg = limb(denim, shin, 0.085).finish('shin', material);
  s.band(accent, 0.036, 0, 0.19, 0.13, 0.21)
    .ball(accent, [0, -0.025, 0.062], 1, [0.193, 0.165, 0.346], 5)
    .ball(ivory, [0, -0.044, 0.167], 1, [0.18, 0.108, 0.164], 4)
    .band(ivory, -0.084, 0.063, 0.198, 0.062, 0.382)
    .band(ink, -0.089, 0.063, 0.199, 0.013, 0.384);
  for (let i = 0; i < 3; i++)
    s.box(ivory, [0, 0.067 - 0.024 * i, 0.098 + i * 0.022], [0.102, 0.016, 0.016]);
  const shoe = s.finish('shoe', material);

  limb(rock ? coal : '#332c4d', upperArm, 0.091);
  if (rock) {
    s.band(red, -0.115, 0, 0.187, 0.032, 0.187);
    for (let i = -1; i <= 1; i++)
      oval(s, silver, [i * 0.048, 0.084 - Math.abs(i) * 0.014, 0], 0.04);
  }
  const sleeve = s.finish('upper-arm', material);
  limb(rock ? ash : ink, forearm - 0.075, 0.078);
  if (rock) studdedCuff(s);
  else stripedCuff(s);
  const hand = s.ball(skin, [0, -forearm, 0], 0.159, [1, 0.94, 1], 6).finish('forearm', material);
  return {
    thigh: pants,
    shin: leg,
    shoe,
    upperArm: sleeve,
    forearm: hand,
  };
}

function belt(s: Sculptor, rock: boolean): void {
  s.band(ink, 0.941, -0.02, 0.465, 0.082, 0.343);
  for (const j of [-1, 1]) {
    for (let i = -3; i <= 3; i++)
      oval(
        s,
        rock ? silver : violet,
        [0.23 * Math.sin(i * 0.42), 0.942, j * 0.172 * Math.cos(i * 0.42) - 0.02],
        0.024,
      );
  }
}

function studdedCuff(s: Sculptor): void {
  s.band(ink, -0.206, 0, 0.177, 0.077, 0.177);
  for (let i = 0; i < 6; i++)
    oval(s, silver, [0.087 * Math.cos(i), -0.206, 0.087 * Math.sin(i)], 0.029);
}

function stripedCuff(s: Sculptor): void {
  for (const y of [-0.04, -0.115, -0.19]) s.band(ivory, y, 0, 0.16, 0.038, 0.16);
  s.band(violet, -0.244, 0, 0.168, 0.05, 0.168);
}
