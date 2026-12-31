import { parseLaneGraph, type LaneGraph } from '../traffic/laneGraph';
import {
  FORMAT_VERSION,
  parseChunk,
  parseManifest,
  type ChunkData,
  type ChunkEntry,
  type MapManifest,
} from './mapData';

async function fetchJson(path: string, signal?: AbortSignal): Promise<unknown> {
  const response = await fetch(new URL(path, document.baseURI), signal ? { signal } : {});
  if (!response.ok) {
    throw new Error(`The map could not be loaded (${response.status})`);
  }
  // Not `response.json()`, whose error for anything else than JSON differs between browsers.
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    // Some servers answer with a web page instead of an error.
    throw new Error('The map could not be loaded');
  }
}

/** Only the manifest has a fixed address. The chunk files are named after their content. */
export async function loadManifest(mapId: string): Promise<MapManifest> {
  const manifest = parseManifest(await fetchJson(`world/${mapId}/manifest.json`));
  if (manifest.id !== mapId) {
    throw new Error(`Expected the map "${mapId}", got "${manifest.id}"`);
  }
  return manifest;
}

export async function loadChunk(
  manifest: MapManifest,
  entry: ChunkEntry,
  signal: AbortSignal,
): Promise<ChunkData> {
  const data = await fetchJson(`assets/world/${manifest.id}/${entry.file}`, signal);
  return parseChunk(data, entry, manifest);
}

export async function loadLanes({ id, lanes }: MapManifest): Promise<LaneGraph> {
  return parseLaneGraph(await fetchJson(`assets/world/${id}/${lanes}`), FORMAT_VERSION);
}
