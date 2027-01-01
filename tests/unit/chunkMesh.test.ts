import { describe, expect, it } from 'vitest';
import { terrainTriangles } from '../../src/geography/chunkGeometry';
import { buildChunkMesh, GRAIN_SIZE } from '../../src/geography/chunkMesh';
import type { ChunkData, MeshData } from '../../src/geography/mapData';

const EMPTY: MeshData = { positions: [], indices: [] };
const SIZE = 8;
const STEP = 4;
/** A slope that rises 1 m per 4 m to the east. */
const FLAT: ChunkData = {
  id: '0_0',
  heights: [0, 100, 200, 0, 100, 200, 0, 100, 200],
  layers: { water: EMPTY, parking: EMPTY, path: EMPTY, road: EMPTY, white: EMPTY, yellow: EMPTY },
  buildings: { ...EMPTY, parts: [] },
  openings: [],
  trees: [],
  surface: '0'.repeat(16),
};

const build = (change: Partial<ChunkData>): ReturnType<typeof buildChunkMesh> => {
  const data = { ...FLAT, ...change };
  return buildChunkMesh(data, terrainTriangles(data, SIZE, STEP), SIZE, STEP);
};

/** Rises 1 m by x = 4: the southwest triangle of the first cell. */
const PATCH: MeshData = { positions: [0, 0, 0, 400, 100, 0, 400, 100, 400], indices: [0, 1, 2] };

describe('buildChunkMesh', () => {
  it('gives every corner a position, a unit normal and a color', () => {
    const mesh = build({
      trees: [200, 50, 200, 600, 0, 600, 150, 200, 900, 1],
      layers: { ...FLAT.layers, road: PATCH },
    });
    const corners = mesh.positions.length / 3;
    expect(mesh.normals).toHaveLength(corners * 3);
    expect(mesh.colors).toHaveLength(corners * 4);
    expect(Math.max(...mesh.indices)).toBe(corners - 1);
    for (let i = 0; i < mesh.normals.length; i += 3) {
      expect(Math.hypot(...mesh.normals.subarray(i, i + 3))).toBeCloseTo(1);
      expect(Number.isFinite(mesh.positions[i])).toBe(true);
    }
  });

  it('lays the grain over the ground only, without seams between chunks', () => {
    const { positions, uvs } = build({
      trees: [200, 50, 200, 600, 0],
      layers: { ...FLAT.layers, road: PATCH },
    });
    const ground = 9 + 3;
    expect(uvs).toHaveLength((positions.length / 3) * 2);
    for (let corner = 0; corner < ground; corner += 1) {
      expect(uvs[corner * 2]).toBeCloseTo((positions[corner * 3] ?? NaN) / GRAIN_SIZE);
      expect(uvs[corner * 2 + 1]).toBeCloseTo((positions[corner * 3 + 2] ?? NaN) / GRAIN_SIZE);
    }
    expect(uvs.length).toBeGreaterThan(ground * 2);
    expect(uvs.subarray(ground * 2).every((value) => value === 0)).toBe(true);
    expect(128 % GRAIN_SIZE).toBe(0);
  });

  it('lights slopes by their direction', () => {
    const [x = 0, y = 0, z = 0] = build({}).normals.subarray(12, 15);
    expect(x / y).toBeCloseTo(-0.25);
    expect(z).toBeCloseTo(0);
  });

  it('draws roads exactly on the ridden ground, above grass and the other layers', () => {
    const top = (change: Partial<ChunkData>): number => build(change).positions[9 * 3 + 1] ?? NaN;
    const road = top({ layers: { ...FLAT.layers, road: PATCH } });
    const water = top({ layers: { ...FLAT.layers, water: PATCH } });
    const grass = build({}).positions[1] ?? NaN;
    expect(road).toBe(0);
    expect(water).toBeLessThan(road);
    expect(grass).toBeLessThan(water);
    expect(grass).toBeGreaterThan(-0.1);
  });

  it.each([
    ['window', 0],
    ['door', 1],
    ['garage', 2],
  ])('draws a %s on the outside of its wall, facing out', (_, kind) => {
    // On a wall that faces south at z = 2.
    const openings = [kind, 400, 100, 200, 0, -1000, 120, 200];
    const { positions, normals } = build({ openings });
    const first = 9;
    expect(positions.length / 3).toBeGreaterThan(first + 12);
    for (let i = first * 3; i < positions.length; i += 3) {
      const [x = 0, y = 0, z = 0] = positions.subarray(i, i + 3);
      expect(z).toBeLessThan(2);
      expect(z).toBeGreaterThan(1.85);
      expect(Math.abs(x - 4)).toBeLessThan(0.8);
      expect(y).toBeGreaterThan(0.8);
      expect(y).toBeLessThan(3.2);
      expect(normals[i + 2]).toBeCloseTo(-1);
    }
  });

  it('paints a roof in its own color, if that is known', () => {
    const buildings = {
      positions: [0, 500, 0, 400, 500, 0, 400, 500, 400],
      indices: [0, 1, 2],
      parts: [{ id: 1, look: 0, indexCount: 3, wall: -1, roof: 0xff8000 }],
    };
    const [red = 0, green = 0, blue = 0] = build({ buildings }).colors.subarray(9 * 4);
    expect([red, blue]).toEqual([1, 0]);
    expect(green).toBeCloseTo(0.5);
  });

  it.each([0, 1])('closes a tree of kind %i, with every face outwards', (kind) => {
    const { positions, normals } = build({ trees: [400, 0, 400, 1000, kind] });
    let volume = 0;
    for (let i = 9 * 3; i < positions.length; i += 9) {
      const [x = 0, y = 0, z = 0] = positions.subarray(i, i + 3);
      const [nx = 0, ny = 0, nz = 0] = normals.subarray(i, i + 3);
      // Seen from inside the middle of the trunk or crown, outwards is away.
      const middle = y < 2.7 ? 0 : 5;
      volume += Math.sign((x - 4) * nx + (y - middle) * ny * 0.2 + (z - 4) * nz);
      expect(y).toBeLessThanOrEqual(10.001);
    }
    expect(volume).toBe((positions.length - 27) / 9);
  });

  it('turns walls and roofs outwards', () => {
    // A roof facing up and a wall facing south.
    const buildings = {
      positions: [0, 500, 0, 400, 500, 0, 400, 500, 400, 0, 0, 0, 400, 0, 0],
      indices: [0, 1, 2, 3, 4, 1],
      parts: [{ id: 1, look: 0, indexCount: 6, wall: -1, roof: -1 }],
    };
    const { normals, colors } = build({ buildings });
    const first = 9;
    expect([...normals.subarray(first * 3, first * 3 + 3)].map(Math.round)).toEqual([0, 1, 0]);
    expect(Math.round(normals[(first + 3) * 3 + 2] ?? 0)).toBe(-1);
    expect(colors[first * 4]).not.toBe(colors[(first + 3) * 4]);
  });
});
