import type { Rgb } from '../world/model';
import {
  readOpenings,
  readTrees,
  toTriangles,
  trunkRadius,
  type Opening,
  type Tree,
  type Triangles,
} from './chunkGeometry';
import { LAYER_NAMES, type ChunkData, type LayerName } from './mapData';

/** Layers lie a little apart, so that they do not flicker. Only roads are exactly on the ground. */
const LAYER_GAP = 0.012;
const GRASS: Rgb = [0.45, 0.68, 0.38];
/** Meters covered by one copy of the ground's grain. Chunks are a multiple of it, so no seams show. */
export const GRAIN_SIZE = 16;
const LAYER_COLORS: Readonly<Record<LayerName, Rgb>> = {
  water: [0.36, 0.62, 0.8],
  parking: [0.46, 0.48, 0.52],
  path: [0.76, 0.72, 0.64],
  road: [0.36, 0.38, 0.42],
  white: [0.88, 0.89, 0.88],
  yellow: [0.86, 0.68, 0.22],
};
/** Made up; used where the map data has no color. */
const WALLS: readonly Rgb[] = [
  [0.93, 0.92, 0.87],
  [0.72, 0.42, 0.36],
  [0.82, 0.77, 0.62],
  [0.5, 0.62, 0.72],
  [0.62, 0.7, 0.58],
  [0.86, 0.72, 0.5],
];
const ROOFS: readonly Rgb[] = [
  [0.36, 0.34, 0.36],
  [0.46, 0.36, 0.31],
  [0.42, 0.46, 0.5],
];
const TRIM: Rgb = [0.97, 0.97, 0.95];
const GLASS: Rgb = [0.3, 0.42, 0.52];
/** The shadow line below each board. */
const BOARD_GAP: Rgb = [0.45, 0.45, 0.45];
const GARAGE_DOOR: Rgb = [0.87, 0.87, 0.84];
const GARAGE_GROOVE: Rgb = [0.66, 0.67, 0.67];
const KNOB: Rgb = [0.9, 0.75, 0.3];
const DOORS: readonly Rgb[] = [
  [0.62, 0.16, 0.16],
  [0.16, 0.3, 0.42],
  [0.2, 0.36, 0.26],
  [0.32, 0.2, 0.14],
];
/** Width of the trim around windows and doors. */
const TRIM_WIDTH = 0.12;
/** Each layer on a wall stands out this far from the one below, so that they do not flicker. */
const RELIEF = 0.03;
const TRUNK: Rgb = [0.45, 0.33, 0.24];
const CROWNS: readonly Rgb[] = [
  [0.24, 0.48, 0.28],
  [0.31, 0.55, 0.27],
  [0.2, 0.42, 0.3],
];
const LEAVES: readonly Rgb[] = [
  [0.42, 0.62, 0.3],
  [0.5, 0.66, 0.32],
  [0.36, 0.57, 0.31],
];
const CROWN_SIDES = 6;

/** Ready to draw, in meters from the southwest corner of the chunk. */
export interface ChunkMesh extends Triangles {
  readonly normals: Float32Array;
  /** Red, green, blue and alpha of each corner. */
  readonly colors: Float32Array;
  /** Place of each corner in the ground's grain. Everything but the ground stays at 0, 0. */
  readonly uvs: Float32Array;
}

type Point = readonly [x: number, y: number, z: number];

class MeshBuilder {
  readonly #positions: number[] = [];
  readonly #normals: number[] = [];
  readonly #colors: number[] = [];
  readonly #uvs: number[] = [];
  readonly #indices: number[] = [];

  /** Returns the index of the new corner. */
  corner(x: number, y: number, z: number, normal: Point, color: Rgb, isGround = false): number {
    this.#positions.push(x, y, z);
    this.#normals.push(...normal);
    this.#colors.push(...color, 1);
    this.#uvs.push(isGround ? x / GRAIN_SIZE : 0, isGround ? z / GRAIN_SIZE : 0);
    return this.#positions.length / 3 - 1;
  }

  triangle(a: number, b: number, c: number): void {
    this.#indices.push(a, b, c);
  }

  /** A triangle with corners of its own, for hard edges. */
  flat(a: Point, b: Point, c: Point, color: Rgb | ((normal: Point) => Rgb)): void {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as const;
    // With x east, y up and z north, this order points out of a counterclockwise triangle.
    const normal = normalize([
      v[1] * u[2] - v[2] * u[1],
      v[2] * u[0] - v[0] * u[2],
      v[0] * u[1] - v[1] * u[0],
    ]);
    const paint = typeof color === 'function' ? color(normal) : color;
    const [first, second, third] = [a, b, c].map((point) => this.corner(...point, normal, paint));
    this.triangle(first ?? 0, second ?? 0, third ?? 0);
  }

  build(): ChunkMesh {
    return {
      positions: Float32Array.from(this.#positions),
      normals: Float32Array.from(this.#normals),
      colors: Float32Array.from(this.#colors),
      uvs: Float32Array.from(this.#uvs),
      indices: Uint32Array.from(this.#indices),
    };
  }
}

function normalize([x, y, z]: Point): Point {
  const length = Math.hypot(x, y, z) || 1;
  return [x / length, y / length, z / length];
}

function pointAt({ positions }: Triangles, corner: number): Point {
  const at = corner * 3;
  return [positions[at] ?? 0, positions[at + 1] ?? 0, positions[at + 2] ?? 0];
}

const pick = (colors: readonly Rgb[], index: number): Rgb => colors[index % colors.length] ?? GRASS;

/** From 0xrrggbb. */
const toRgb = (color: number): Rgb => [
  ((color >> 16) & 255) / 255,
  ((color >> 8) & 255) / 255,
  (color & 255) / 255,
];

/** Everything visible of a chunk in one mesh, because each mesh costs time on a phone. */
export function buildChunkMesh(
  data: ChunkData,
  terrain: Triangles,
  size: number,
  step: number,
): ChunkMesh {
  const mesh = new MeshBuilder();
  const width = size / step + 1;
  const heightAt = (column: number, row: number): number =>
    (data.heights[row * width + column] ?? 0) / 100;
  const slopeAt = (x: number, z: number): Point => {
    const column = Math.min(Math.max(Math.round(x / step), 0), width - 1);
    const row = Math.min(Math.max(Math.round(z / step), 0), width - 1);
    const [west, east] = [Math.max(column - 1, 0), Math.min(column + 1, width - 1)];
    const [south, north] = [Math.max(row - 1, 0), Math.min(row + 1, width - 1)];
    return normalize([
      (heightAt(west, row) - heightAt(east, row)) / ((east - west) * step),
      1,
      (heightAt(column, south) - heightAt(column, north)) / ((north - south) * step),
    ]);
  };
  const lay = (surface: Triangles, drop: number, color: Rgb): void => {
    const corners = Array.from({ length: surface.positions.length / 3 }, (_, index) => {
      const [x, y, z] = pointAt(surface, index);
      return mesh.corner(x, y - drop, z, slopeAt(x, z), color, true);
    });
    for (let i = 0; i < surface.indices.length; i += 3) {
      const [a = 0, b = 0, c = 0] = surface.indices.subarray(i, i + 3);
      mesh.triangle(corners[a] ?? 0, corners[b] ?? 0, corners[c] ?? 0);
    }
  };

  const exact = LAYER_NAMES.indexOf('road');
  lay(terrain, (exact + 1) * LAYER_GAP, GRASS);
  LAYER_NAMES.forEach((name, index) => {
    const drop = (exact - index) * LAYER_GAP;
    lay(toTriangles(data.layers[name]), drop, LAYER_COLORS[name]);
  });
  addBuildings(mesh, data);
  for (const opening of readOpenings(data)) {
    addOpening(mesh, opening);
  }
  for (const [index, tree] of readTrees(data).entries()) {
    addTree(mesh, tree, index);
  }
  return mesh.build();
}

function addBuildings(mesh: MeshBuilder, { buildings }: ChunkData): void {
  const walls = toTriangles(buildings);
  let at = 0;
  for (const { look, indexCount, ...colors } of buildings.parts) {
    const wall = colors.wall >= 0 ? toRgb(colors.wall) : pick(WALLS, look);
    const roof =
      colors.roof >= 0 ? toRgb(colors.roof) : pick(ROOFS, Math.floor(look / WALLS.length));
    for (const end = at + indexCount; at < end; at += 3) {
      const [a = 0, b = 0, c = 0] = walls.indices.subarray(at, at + 3);
      mesh.flat(pointAt(walls, a), pointAt(walls, b), pointAt(walls, c), ([, up]) =>
        up > 0.5 ? roof : wall,
      );
    }
  }
}

/** Flat shapes on the wall. They are drawn only; the wall stays solid. */
function addOpening(mesh: MeshBuilder, { kind, x, y, z, out, width, height }: Opening): void {
  const [outX, outZ] = out;
  /** A rectangle, in meters from the middle of the lower edge; `layer` counts from the wall. */
  const panel = (
    layer: number,
    [left, right]: readonly [number, number],
    [low, high]: readonly [number, number],
    color: Rgb,
  ): void => {
    // Seen from outside, left is the direction out of the wall turned clockwise from above.
    const at = (along: number, up: number): Point => [
      x + outX * layer * RELIEF - outZ * along,
      y + up,
      z + outZ * layer * RELIEF + outX * along,
    ];
    mesh.flat(at(left, low), at(right, low), at(right, high), color);
    mesh.flat(at(left, low), at(right, high), at(left, high), color);
  };
  const half = width / 2;
  if (kind === 'trim') {
    panel(1, [-half, half], [0, height], TRIM);
    return;
  }
  if (kind === 'siding') {
    // Below everything else on the wall.
    panel(0.4, [-half, half], [0, height], BOARD_GAP);
    return;
  }
  const isWindow = kind === 'window';
  panel(
    1,
    [-half - TRIM_WIDTH, half + TRIM_WIDTH],
    [isWindow ? -TRIM_WIDTH : 0, height + TRIM_WIDTH],
    TRIM,
  );
  if (isWindow) {
    const middle = height / 2;
    panel(2, [-half, half], [0, middle - 0.04], GLASS);
    panel(2, [-half, half], [middle + 0.04, height], GLASS);
  } else if (kind === 'door') {
    panel(2, [-half, half], [0, height], pick(DOORS, Math.abs(Math.round(x * 7 + z * 3))));
    panel(3, [-half * 0.55, half * 0.55], [height * 0.62, height * 0.88], GLASS);
    panel(3, [half * 0.62, half * 0.82], [height * 0.44, height * 0.5], KNOB);
  } else if (kind === 'white-door') {
    panel(2, [-half * 0.7, half * 0.7], [height * 0.45, height * 0.92], GLASS);
    panel(3, [half * 0.78, half * 0.9], [height * 0.42, height * 0.48], KNOB);
  } else {
    panel(2, [-half, half], [0, height], GARAGE_DOOR);
    for (const share of [0.25, 0.5, 0.75]) {
      panel(3, [-half, half], [height * share - 0.02, height * share + 0.02], GARAGE_GROOVE);
    }
  }
}

function addTree(mesh: MeshBuilder, { x, y, z, height, hasLeaves }: Tree, index: number): void {
  const ring = (sides: number, radius: number, level: number): Point[] =>
    Array.from({ length: sides }, (_, side) => {
      const angle = (side / sides) * 2 * Math.PI;
      return [x + Math.cos(angle) * radius, y + level, z + Math.sin(angle) * radius];
    });
  /** Joins two rings, or closes one if the other is a single point; `low` lies below `high`. */
  const join = (low: readonly Point[], high: readonly Point[], color: Rgb): void => {
    const at = (points: readonly Point[], side: number): Point =>
      points[side % points.length] ?? [x, y, z];
    for (let side = 0; side < Math.max(low.length, high.length); side += 1) {
      if (low.length > 1) {
        mesh.flat(at(low, side), at(low, side + 1), at(high, side + 1), color);
      }
      if (high.length > 1) {
        mesh.flat(at(low, side), at(high, side + 1), at(high, side), color);
      }
    }
  };
  const crownFrom = height * 0.28;
  // Tall trees stand close together, so their crowns grow less than their trunks.
  const spread = Math.min(height * 0.23, 2.2 + height * 0.06);
  const trunk = trunkRadius(height) * 1.2;
  join(ring(4, trunk, -0.5), ring(4, trunk * 0.8, crownFrom + 0.3), TRUNK);
  if (hasLeaves) {
    const color = pick(LEAVES, index);
    const [low, high] = [ring(5, spread * 0.85, height * 0.45), ring(5, spread, height * 0.72)];
    join([[x, y + crownFrom, z]], low, color);
    join(low, high, color);
    join(high, [[x, y + height, z]], color);
    return;
  }
  const color = pick(CROWNS, index);
  const rim = ring(CROWN_SIDES, spread, crownFrom);
  join([[x, y + crownFrom + 0.2, z]], rim, color);
  join(rim, [[x, y + height, z]], color);
}
