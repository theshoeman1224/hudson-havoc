import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { HANDLING, RIDER, SIMULATION } from '../../src/config/gameConfig';
import type { GameEvent } from '../../src/core/gameEvent';
import type { ChunkEntry } from '../../src/geography/mapData';
import { StreamedGround } from '../../src/geography/streamedGround';
import { NEUTRAL_INPUT, type InputSnapshot } from '../../src/input/inputSnapshot';
import { createRayHit } from '../../src/physics/physicsWorld';
import { RiderSimulation } from '../../src/player/riderSimulation';
import { FIXTURE_MAP, readFixtureChunk } from './fixtureMap';
import { createPhysicsHarness, type PhysicsHarness } from './physicsHarness';

const GO: InputSnapshot = { ...NEUTRAL_INPUT, throttle: 1 };
const EVERYWHERE = 1000;

let harness: PhysicsHarness;
let drawn: Set<string>;
let missing: Set<string>;
let ground: StreamedGround;

beforeEach(async () => {
  harness = await createPhysicsHarness();
  drawn = new Set();
  missing = new Set();
  const draw = (id: string): (() => void) => {
    drawn.add(id);
    return () => drawn.delete(id);
  };
  ground = new StreamedGround({
    physics: harness.world,
    manifest: FIXTURE_MAP,
    config: {
      loadDistance: 20,
      unloadDistance: 40,
      maxDownloads: 4,
      retrySeconds: 1,
      maxRetrySeconds: 1,
    },
    view: { addChunk: ({ id }) => draw(id), addBarrier: ({ id }) => draw(id) },
    load: (entry: ChunkEntry) =>
      missing.has(entry.id)
        ? Promise.reject(new Error('offline'))
        : Promise.resolve(readFixtureChunk(entry)),
  });
});

afterEach(() => {
  harness.dispose();
});

function groundAt(x: number, z: number): number | undefined {
  const hit = createRayHit();
  const { highest, lowest } = FIXTURE_MAP;
  const from = { x, y: highest + 5, z };
  return harness.world.castRay(from, { x, y: lowest - 5, z }, hit) ? hit.point.y : undefined;
}

function startRide(x: number, z: number, heading: number): RiderSimulation {
  return new RiderSimulation({
    physics: harness.world,
    handling: HANDLING,
    config: { ...RIDER, fallLimitY: FIXTURE_MAP.lowest - 10 },
    spawn: { foot: { x, y: groundAt(x, z) ?? 0, z }, heading },
    stepSeconds: SIMULATION.stepSeconds,
  });
}

function footOf(rider: RiderSimulation): { x: number; y: number; z: number } {
  const foot = { x: 0, y: 0, z: 0 };
  rider.readFoot(foot);
  return foot;
}

describe('StreamedGround', () => {
  it('has no holes, also exactly on and beside every seam', async () => {
    await ground.fill(0, 0, EVERYWHERE);
    for (const seam of [0, 64]) {
      for (const offset of [-0.01, 0, 0.01]) {
        for (let along = -60; along < 124; along += 1.7) {
          expect(groundAt(seam + offset, along), `x ${seam + offset}, z ${along}`).toBeDefined();
          expect(groundAt(along, seam + offset), `x ${along}, z ${seam + offset}`).toBeDefined();
        }
      }
    }
  });

  it.each([
    ['along the road', 30, -55, 0, 60],
    ['along the road, back', 45, 115, Math.PI, 100],
    ['across open ground', -30, -55, 0, 90],
    ['diagonally over chunk corners', -50, -35, Math.PI / 4, 60],
  ])('lets the rider cross chunks %s without a bump', async (_, x, z, heading, distance) => {
    await ground.fill(0, 0, EVERYWHERE);
    const rider = startRide(x, z, heading);
    const events: GameEvent[] = [];
    let slowest = Infinity;
    for (let step = 0; step < 60 * 20; step += 1) {
      events.push(...rider.step(GO));
      harness.world.step(SIMULATION.stepSeconds);
      const foot = footOf(rider);
      if (step > 120) slowest = Math.min(slowest, rider.speed);
      if (Math.hypot(foot.x - x, foot.z - z) > distance) break;
    }
    const foot = footOf(rider);
    expect(Math.hypot(foot.x - x, foot.z - z)).toBeGreaterThan(distance);
    expect(events.filter(({ type }) => type === 'bumped' || type === 'crashed')).toEqual([]);
    expect(slowest).toBeGreaterThan(HANDLING.maxSpeed * 0.8);
  });

  it('closes the map edge, and opens inner edges once the neighbor is there', async () => {
    await ground.fill(30, -50, 0);
    expect([...drawn].sort()).toEqual([
      '0_-1',
      '0_-1:east',
      '0_-1:north',
      '0_-1:south',
      '0_-1:west',
    ]);
    await ground.fill(0, 0, EVERYWHERE);
    // Nine chunks have twelve outer sides.
    expect(ground.barriers).toBe(12);
    expect(drawn.has('0_-1:north')).toBe(false);
    expect(drawn.has('0_-1:south')).toBe(true);
  });

  it('stops the rider in front of a chunk that failed to load, and recovers', async () => {
    missing.add('0_0');
    await ground.fill(30, -50, 30);
    const rider = startRide(30, -55, 0);
    const types: string[] = [];
    let farthest = -Infinity;
    for (let step = 0; step < 60 * 15; step += 1) {
      types.push(...rider.step(GO).map(({ type }) => type));
      harness.world.step(SIMULATION.stepSeconds);
      farthest = Math.max(farthest, footOf(rider).z);
      expect(footOf(rider).y).toBeGreaterThan(FIXTURE_MAP.lowest - 1);
    }
    expect(farthest).toBeLessThan(0);
    expect(types).toContain('recovered');

    // Once the download works, the way is open.
    missing.clear();
    for (let now = 10; now < 20; now += 1) {
      ground.update(30, -20, now);
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    expect(drawn.has('0_0')).toBe(true);
    expect(drawn.has('0_-1:north')).toBe(false);
  });

  it('gives everything back when chunks unload and when it is disposed', async () => {
    const empty = harness.world.nativeObjectCounts();
    const ride = async (x: number, z: number, now: number): Promise<void> => {
      for (let round = 0; round < 12; round += 1) {
        ground.update(x, z, now);
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    };
    await ground.fill(-50, -50, 20);
    await ride(-50, -50, 0);
    const start = { counts: harness.world.nativeObjectCounts(), drawn: [...drawn].sort() };
    for (let round = 1; round <= 3; round += 1) {
      await ride(110, 110, round);
      expect(drawn.has('-1_-1')).toBe(false);
      await ride(-50, -50, round);
      expect({ counts: harness.world.nativeObjectCounts(), drawn: [...drawn].sort() }).toEqual(
        start,
      );
    }
    ground.dispose();
    expect(drawn.size).toBe(0);
    expect(harness.world.nativeObjectCounts()).toEqual(empty);
  });

  it('knows roads from grass', async () => {
    await ground.fill(0, 0, EVERYWHERE);
    expect(ground.surfaceAt({ x: 30, y: 0, z: -40 })).toBe('road');
    expect(ground.surfaceAt({ x: -30, y: 0, z: 40 })).toBe('grass');
    expect(ground.surfaceAt({ x: 999, y: 0, z: 0 })).toBe('grass');
  });
});
