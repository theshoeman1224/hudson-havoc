import {
  OPENING_KINDS,
  OPENING_SIZE,
  SURFACE_CELL,
  TREE_SIZE,
  type ChunkData,
  type MeshData,
  type OpeningKind,
} from './mapData';

const METERS = 0.01;

/** Triangles in meters, relative to the southwest corner of a chunk. */
export interface Triangles {
  readonly positions: Float32Array;
  readonly indices: Uint32Array;
}

export function toTriangles({ positions, indices }: MeshData): Triangles {
  return {
    positions: Float32Array.from(positions, (value) => value * METERS),
    indices: Uint32Array.from(indices),
  };
}

/** The ground. Splits each cell from southwest to northeast, exactly like the generator. */
export function terrainTriangles({ heights }: ChunkData, size: number, step: number): Triangles {
  const cells = size / step;
  const width = cells + 1;
  const positions = new Float32Array(width * width * 3);
  heights.forEach((height, index) => {
    positions[index * 3] = (index % width) * step;
    positions[index * 3 + 1] = height * METERS;
    positions[index * 3 + 2] = Math.floor(index / width) * step;
  });
  const indices = new Uint32Array(cells * cells * 6);
  let at = 0;
  for (let row = 0; row < cells; row += 1) {
    for (let column = 0; column < cells; column += 1) {
      const southwest = row * width + column;
      const northwest = southwest + width;
      indices.set(
        [southwest, southwest + 1, northwest + 1, southwest, northwest + 1, northwest],
        at,
      );
      at += 6;
    }
  }
  return { positions, indices };
}

/** A window or door, placed by the middle of its lower edge. */
export interface Opening {
  readonly kind: OpeningKind;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Direction out of the wall. */
  readonly out: readonly [x: number, z: number];
  readonly width: number;
  readonly height: number;
}

export function readOpenings({ openings }: ChunkData): Opening[] {
  return Array.from({ length: openings.length / OPENING_SIZE }, (_, index) => {
    const from = index * OPENING_SIZE;
    const [kind = 0, x = 0, y = 0, z = 0, outX = 0, outZ = 0, width = 0, height = 0] =
      openings.slice(from, from + OPENING_SIZE);
    return {
      kind: OPENING_KINDS[kind] ?? 'window',
      x: x * METERS,
      y: y * METERS,
      z: z * METERS,
      out: [outX / 1000, outZ / 1000],
      width: width * METERS,
      height: height * METERS,
    };
  });
}

export interface Tree {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly height: number;
  readonly hasLeaves: boolean;
}

/** Half the width of the trunk. */
export const trunkRadius = (height: number): number => 0.1 + height * 0.011;

export function readTrees({ trees }: ChunkData): Tree[] {
  return Array.from({ length: trees.length / TREE_SIZE }, (_, index) => {
    const from = index * TREE_SIZE;
    const [x = 0, y = 0, z = 0, height = 0, kind = 0] = trees.slice(from, from + TREE_SIZE);
    return {
      x: x * METERS,
      y: y * METERS,
      z: z * METERS,
      height: height * METERS,
      hasLeaves: kind === 1,
    };
  });
}

/** Everything solid that stands on the ground, as one collider: buildings and tree trunks. */
export function obstacleTriangles(chunk: ChunkData): Triangles | undefined {
  const buildings = toTriangles(chunk.buildings);
  const positions = [...buildings.positions];
  const indices = [...buildings.indices];
  for (const { x, y, z, height } of readTrees(chunk)) {
    const first = positions.length / 3;
    const radius = trunkRadius(height);
    const corners = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const;
    for (const level of [y - 1, y + height / 2]) {
      for (const [dx, dz] of corners) {
        positions.push(x + dx * radius, level, z + dz * radius);
      }
    }
    for (let side = 0; side < 4; side += 1) {
      const a = first + side;
      const b = first + ((side + 1) % 4);
      indices.push(a, b, b + 4, a, b + 4, a + 4);
    }
    indices.push(first + 4, first + 5, first + 6, first + 4, first + 6, first + 7);
  }
  return indices.length > 0
    ? { positions: Float32Array.from(positions), indices: Uint32Array.from(indices) }
    : undefined;
}

/** Height of the ground in meters; `x` and `z` are relative to the southwest corner of the chunk. */
export function groundHeight(
  { heights }: ChunkData,
  size: number,
  step: number,
  x: number,
  z: number,
): number {
  const cells = size / step;
  const column = Math.min(Math.max(Math.floor(x / step), 0), cells - 1);
  const row = Math.min(Math.max(Math.floor(z / step), 0), cells - 1);
  const [dx, dz] = [x / step - column, z / step - row];
  const at = (c: number, r: number): number => heights[(row + r) * (cells + 1) + column + c] ?? 0;
  const [southwest, northeast] = [at(0, 0), at(1, 1)];
  // The same two triangles per cell as in the mesh.
  const height =
    dx >= dz
      ? southwest + (at(1, 0) - southwest) * dx + (northeast - at(1, 0)) * dz
      : southwest + (at(0, 1) - southwest) * dz + (northeast - at(0, 1)) * dx;
  return height * METERS;
}

/** `x` and `z` are relative to the southwest corner of the chunk. */
export function isPaved({ surface }: ChunkData, size: number, x: number, z: number): boolean {
  const width = Math.floor(size / SURFACE_CELL);
  const clampCell = (value: number): number =>
    Math.min(Math.max(Math.floor(value / SURFACE_CELL), 0), width - 1);
  return surface[clampCell(z) * width + clampCell(x)] === '1';
}
