import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HANDLING, MAP_STREAMING, PILOT_MAP, RIDER, SIMULATION } from '../../src/config/gameConfig';
import { parseChunk, parseManifest } from '../../src/geography/mapData';
import { StreamedGround } from '../../src/geography/streamedGround';
import { NEUTRAL_INPUT } from '../../src/input/inputSnapshot';
import { createRayHit } from '../../src/physics/physicsWorld';
import { RiderSimulation } from '../../src/player/riderSimulation';
import { MapView } from '../../src/rendering/mapView';
import { createMapPlace } from '../../src/world/place';
import { createPhysicsHarness, type PhysicsHarness } from './physicsHarness';

const readJson = (path: string): unknown =>
  JSON.parse(readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8'));

const MAP = parseManifest(readJson(`public/world/${PILOT_MAP}/manifest.json`));
const EDGE = 6;
const LOOK_AHEAD = 5;

interface Point {
  readonly x: number;
  readonly z: number;
}
interface OsmWay {
  readonly type: string;
  readonly id: number;
  readonly tags: Readonly<Record<string, string>>;
  readonly geometry?: readonly { readonly lat: number; readonly lon: number }[];
}

const bounds = {
  west: Math.min(...MAP.chunks.map(({ column }) => column)) * MAP.chunkSize,
  south: Math.min(...MAP.chunks.map(({ row }) => row)) * MAP.chunkSize,
  east: (Math.max(...MAP.chunks.map(({ column }) => column)) + 1) * MAP.chunkSize,
  north: (Math.max(...MAP.chunks.map(({ row }) => row)) + 1) * MAP.chunkSize,
};
const isInMap = ({ x, z }: Point): boolean =>
  x > bounds.west + EDGE &&
  x < bounds.east - EDGE &&
  z > bounds.south + EDGE &&
  z < bounds.north - EDGE;

/** A second, much simpler projection, so that this also checks the generator's. */
function toLocal({ lat, lon }: { lat: number; lon: number }): Point {
  const { origin } = readJson(`public/world/${PILOT_MAP}/manifest.json`) as {
    origin: { lat: number; lon: number };
  };
  const radians = Math.PI / 180;
  const e2 = 0.00669438;
  const w = 1 - e2 * Math.sin(origin.lat * radians) ** 2;
  return {
    x: ((lon - origin.lon) * radians * Math.cos(lat * radians) * 6378137) / Math.sqrt(w),
    z: ((lat - origin.lat) * radians * 6378137 * (1 - e2)) / w ** 1.5,
  };
}

/** Public roads from the source data, cut to the parts inside the map. */
function readRoads(): { id: number; line: Point[] }[] {
  const { elements } = readJson(`tools/world-generator/maps/${PILOT_MAP}/osm.json`) as {
    elements: OsmWay[];
  };
  return elements
    .filter(({ tags }) => ['residential', 'tertiary', 'secondary'].includes(tags.highway ?? ''))
    .flatMap(({ id, geometry = [] }) => {
      const parts: Point[][] = [[]];
      for (const point of geometry.map(toLocal)) {
        if (isInMap(point)) {
          parts.at(-1)?.push(point);
        } else {
          parts.push([]);
        }
      }
      return parts.filter(({ length }) => length > 1).map((line) => ({ id, line }));
    });
}

const ROADS = readRoads();
let harness: PhysicsHarness;
let ground: StreamedGround;
const hit = createRayHit();

beforeAll(async () => {
  harness = await createPhysicsHarness();
  ground = new StreamedGround({
    physics: harness.world,
    manifest: MAP,
    config: MAP_STREAMING,
    view: { addChunk: () => () => undefined, addBarrier: () => () => undefined },
    load: (entry) =>
      Promise.resolve(
        parseChunk(readJson(`public/assets/world/${PILOT_MAP}/${entry.file}`), entry, MAP),
      ),
  });
  await ground.fill(MAP.spawn.x, MAP.spawn.z, 5000);
}, 30_000);

afterAll(() => {
  ground.dispose();
  harness.dispose();
});

function heightAt({ x, z }: Point): number | undefined {
  const from = { x, y: MAP.highest + 40, z };
  return harness.world.castRay(from, { x, y: MAP.lowest - 5, z }, hit) ? hit.point.y : undefined;
}

/** Follows a line at a careful speed. Returns where something got in the way. */
function rideAlong(line: readonly Point[]): string | undefined {
  const [start, second] = line;
  const end = line.at(-1);
  if (!start || !second || !end) return 'empty line';
  const rider = new RiderSimulation({
    physics: harness.world,
    handling: HANDLING,
    config: { ...RIDER, fallLimitY: MAP.lowest - 10 },
    spawn: {
      foot: { x: start.x, y: heightAt(start) ?? 0, z: start.z },
      heading: Math.atan2(second.x - start.x, second.z - start.z),
    },
    stepSeconds: SIMULATION.stepSeconds,
  });
  const foot = { x: 0, y: 0, z: 0 };
  let next = 1;
  let problem: string | undefined;
  for (let step = 0; step < 60 * 240 && problem === undefined; step += 1) {
    rider.readFoot(foot);
    while (next < line.length - 1) {
      const target = line[next] ?? end;
      if (Math.hypot(target.x - foot.x, target.z - foot.z) > LOOK_AHEAD) break;
      next += 1;
    }
    const target = line[next] ?? end;
    if (next === line.length - 1 && Math.hypot(end.x - foot.x, end.z - foot.z) < 3) break;
    let turn = Math.atan2(target.x - foot.x, target.z - foot.z) - rider.heading;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    const wanted = Math.abs(turn) > 0.5 ? 3 : 9;
    const events = rider.step({
      ...NEUTRAL_INPUT,
      steer: Math.min(Math.max(turn * 2, -1), 1),
      throttle: rider.speed < wanted ? 1 : 0,
    });
    harness.world.step(SIMULATION.stepSeconds);
    const trouble = events.find(({ type }) => type === 'bumped' || type === 'crashed');
    if (trouble) problem = `${trouble.type} at ${foot.x.toFixed(1)}, ${foot.z.toFixed(1)}`;
    if (step === 60 * 240 - 1) problem = `stuck at ${foot.x.toFixed(1)}, ${foot.z.toFixed(1)}`;
  }
  rider.dispose();
  return problem;
}

describe('the pilot map', () => {
  it('has ground everywhere, also along every seam', () => {
    const holes: Point[] = [];
    const check = (point: Point): void => {
      if (heightAt(point) === undefined) holes.push(point);
    };
    for (let x = bounds.west + 2; x < bounds.east; x += 3.7) {
      for (let z = bounds.south + 2; z < bounds.north; z += 3.7) check({ x, z });
    }
    for (let seam = bounds.west; seam <= bounds.east; seam += MAP.chunkSize) {
      for (let z = bounds.south + 0.5; z < bounds.north - 0.5; z += 0.9) {
        if (seam > bounds.west && seam < bounds.east) check({ x: seam, z });
      }
    }
    for (let seam = bounds.south; seam <= bounds.north; seam += MAP.chunkSize) {
      for (let x = bounds.west + 0.5; x < bounds.east - 0.5; x += 0.9) {
        if (seam > bounds.south && seam < bounds.north) check({ x, z: seam });
      }
    }
    expect(holes).toEqual([]);
  });

  it('has the roads where the source data has them', () => {
    const points = ROADS.flatMap(({ line }) => line);
    expect(points.length).toBeGreaterThan(100);
    const off = points.filter(({ x, z }) => ground.surfaceAt({ x, y: 0, z }) !== 'road');
    expect(off).toEqual([]);
  });

  it('starts on a road, on the ground', () => {
    const { x, y, z } = MAP.spawn;
    expect(ground.surfaceAt({ x, y, z })).toBe('road');
    expect(heightAt({ x, z })).toBeCloseTo(y, 1);
  });

  it('starts in a lot with a free way to the street', () => {
    const { x, z, heading } = MAP.spawn;
    const to = { x: x + Math.sin(heading) * 19, z: z + Math.cos(heading) * 19 };
    expect(rideAlong([{ x, z }, to])).toBeUndefined();
    expect(ground.surfaceAt({ ...to, y: 0 })).toBe('road');
  });

  it('stands hand-placed scenery on the ground, off the pavement', () => {
    const { landmarks } = createMapPlace({
      mapId: PILOT_MAP,
      spawn: { foot: MAP.spawn, heading: 0 },
      lowestGround: MAP.lowest,
      heightAt: (x, z) => ground.heightAt(x, z),
    });
    expect(landmarks.length).toBeGreaterThan(3);
    for (const { id, at } of landmarks) {
      expect(at.y, id).toBeCloseTo(heightAt(at) ?? NaN, 1);
      expect(ground.surfaceAt(at), id).toBe('grass');
    }
  });

  it(
    'lets the rider follow every public road from end to end, both ways',
    { timeout: 60_000 },
    () => {
      const problems = ROADS.flatMap(({ id, line }) =>
        [line, line.toReversed()].map((way) => ({ id, problem: rideAlong(way) })),
      ).filter(({ problem }) => problem !== undefined);
      expect(problems).toEqual([]);
    },
  );

  it('holds a bounded part of the map, lap after lap', { timeout: 60_000 }, async () => {
    const world = harness.replaceWorld();
    const drawn = new Set<string>();
    const view = new MapView(harness.scene, MAP);
    const track = (id: string, remove: () => void): (() => void) => {
      drawn.add(id);
      return () => {
        drawn.delete(id);
        remove();
      };
    };
    const lapped = new StreamedGround({
      physics: world,
      manifest: MAP,
      config: MAP_STREAMING,
      view: {
        addChunk: (entry, data, terrain) => track(entry.id, view.addChunk(entry, data, terrain)),
        addBarrier: (barrier) => track(barrier.id, view.addBarrier(barrier)),
      },
      load: (entry) =>
        Promise.resolve(
          parseChunk(readJson(`public/assets/world/${PILOT_MAP}/${entry.file}`), entry, MAP),
        ),
    });
    const count = (): unknown => ({
      native: world.nativeObjectCounts(),
      meshes: harness.scene.meshes.length,
      geometries: harness.scene.geometries.length,
    });
    const empty = count();
    const radius = 380;
    const center = { x: bounds.east - 60 - radius, z: bounds.north - 60 - radius };
    let now = 0;
    let most = 0;
    const lap = async (): Promise<void> => {
      // One update per 7 m, which is much rarer than in the game.
      for (let step = 0; step < 340; step += 1) {
        const angle = (step / 340) * 2 * Math.PI;
        const position = {
          x: center.x + Math.sin(angle) * radius,
          z: center.z + Math.cos(angle) * radius,
        };
        now += 0.5;
        lapped.update(position.x, position.z, now);
        await new Promise((resolve) => setImmediate(resolve));
        const chunk = `${Math.floor(position.x / MAP.chunkSize)}_${Math.floor(position.z / MAP.chunkSize)}`;
        expect(drawn.has(chunk), `ground at ${position.x}, ${position.z}`).toBe(true);
        most = Math.max(most, lapped.counts().active);
      }
    };
    await lapped.fill(center.x, center.z + radius, MAP_STREAMING.loadDistance);
    await lap();
    const first = { counts: count(), drawn: drawn.size };
    for (let round = 0; round < 4; round += 1) await lap();
    expect({ counts: count(), drawn: drawn.size }).toEqual(first);
    expect(most).toBeLessThanOrEqual(24);
    lapped.dispose();
    expect(drawn.size).toBe(0);
    expect(count()).toEqual(empty);
  });
});
