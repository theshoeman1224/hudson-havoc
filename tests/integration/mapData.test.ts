import { describe, expect, it } from 'vitest';
import { isPaved, terrainTriangles } from '../../src/geography/chunkGeometry';
import { parseChunk, parseManifest } from '../../src/geography/mapData';
import { FIXTURE_MAP, readFixture, readFixtureChunk } from './fixtureMap';

type Json = Record<string, unknown>;
const manifest = (): Json => readFixture('world/fixture/manifest.json') as Json;
const [entry] = FIXTURE_MAP.chunks;
if (!entry) throw new Error('the fixture has no chunks');
const chunk = (): Json => readFixture(`assets/world/fixture/${entry.file}`) as Json;

describe('map files', () => {
  it('accepts everything the generator makes', () => {
    expect(FIXTURE_MAP.chunks).toHaveLength(9);
    for (const item of FIXTURE_MAP.chunks) {
      expect(readFixtureChunk(item).id).toBe(item.id);
    }
  });

  it.each<[string, Json, RegExp]>([
    ['another version', { version: 2 }, /version 2 is not supported/],
    ['no attribution', { attribution: [] }, /attribution is missing/],
    ['a spawn point off the map', { spawn: { x: 999, y: 0, z: 0, heading: 0 } }, /outside the map/],
    ['an uneven grid', { terrainStep: 5 }, /multiple of terrainStep/],
    ['repeated chunks', { chunks: [entry, entry] }, /repeated id/],
    ['files outside the map', { chunks: [{ ...entry, file: '../x.json' }] }, /plain name/],
  ])('rejects a manifest with %s', (_, change, message) => {
    expect(() => parseManifest({ ...manifest(), ...change })).toThrow(message);
  });

  it.each<[string, Json, RegExp]>([
    ['the wrong id', { id: '7_7' }, /is for chunk "7_7"/],
    ['missing heights', { heights: [1, 2] }, /wrong number of heights/],
    ['broken heights', { heights: [null] }, /whole numbers/],
    ['missing layers', { layers: {} }, /water/],
    [
      'bad triangles',
      { buildings: { positions: [0, 0, 0], indices: [0, 0, 1], parts: [] } },
      /index out of range/,
    ],
    ['half a window', { openings: [0, 1] }, /wrong window or door/],
    ['an unknown opening', { openings: [9, 0, 0, 0, 0, 0, 0, 0] }, /wrong window or door/],
    ['half a tree', { trees: [1, 2] }, /incomplete tree/],
    ['the wrong surface', { surface: '01' }, /wrong surface/],
  ])('rejects a chunk with %s', (_, change, message) => {
    expect(() => parseChunk({ ...chunk(), ...change }, entry, FIXTURE_MAP)).toThrow(message);
  });

  it('rejects answers that are not map data at all', () => {
    for (const value of [null, 'Not found', [], 3]) {
      expect(() => parseManifest(value)).toThrow(/Invalid map data/);
    }
  });

  it('rebuilds the terrain grid with matching corners and paving', () => {
    const { chunkSize, terrainStep } = FIXTURE_MAP;
    const data = readFixtureChunk(entry);
    const { positions, indices } = terrainTriangles(data, chunkSize, terrainStep);
    expect(positions).toHaveLength(data.heights.length * 3);
    expect(indices).toHaveLength((chunkSize / terrainStep) ** 2 * 6);
    expect([...positions.slice(-3)]).toEqual([
      64,
      Math.fround((data.heights.at(-1) ?? 0) / 100),
      64,
    ]);
    const home = FIXTURE_MAP.chunks.find(({ id }) => id === '0_-1');
    if (!home) throw new Error('chunk 0_-1 is missing');
    // Way 1 runs north at x = 30.
    expect(isPaved(readFixtureChunk(home), chunkSize, 30, 20)).toBe(true);
    expect(isPaved(readFixtureChunk(home), chunkSize, 10, 20)).toBe(false);
  });
});
