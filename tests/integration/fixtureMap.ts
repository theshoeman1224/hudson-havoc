import { readFileSync } from 'node:fs';
import { parseChunk, parseManifest, type ChunkEntry } from '../../src/geography/mapData';

const ROOT = new URL('../fixtures/world/', import.meta.url);

export function readFixture(path: string): unknown {
  return JSON.parse(readFileSync(new URL(path, ROOT), 'utf8'));
}

/** The invented map made by tools/world-generator/tests/fixture.py. */
export const FIXTURE_MAP = parseManifest(readFixture('world/fixture/manifest.json'));

export function readFixtureChunk(entry: ChunkEntry): ReturnType<typeof parseChunk> {
  return parseChunk(readFixture(`assets/world/fixture/${entry.file}`), entry, FIXTURE_MAP);
}
