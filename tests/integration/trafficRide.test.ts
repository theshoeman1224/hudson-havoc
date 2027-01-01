import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAP_STREAMING, TOWN_MAP } from '../../src/config/gameConfig';
import { SCOOTERS } from '../../src/config/scooters';
import type { GameEvent } from '../../src/core/gameEvent';
import { createPose, type Vec3 } from '../../src/core/pose';
import { createRandom } from '../../src/core/random';
import { Sandbox } from '../../src/game/sandbox';
import { parseChunk, parseManifest } from '../../src/geography/mapData';
import { StreamedGround } from '../../src/geography/streamedGround';
import { NEUTRAL_INPUT, type InputSnapshot } from '../../src/input/inputSnapshot';
import { parseLaneGraph } from '../../src/traffic/laneGraph';
import { createMapPlace, type Place } from '../../src/world/place';
import { box } from '../../src/world/solids';
import { createPhysicsHarness, type PhysicsHarness } from './physicsHarness';
import { createTraffic, readLanes } from './trafficRun';

/** One lane along Z from -100 to 100, at x = 0, and a loop back far away. */
const ONE_LANE = parseLaneGraph(
  {
    version: 4,
    lanes: [{ points: [0, 0, -10000, 0, 0, 10000], speed: 1000, turns: [0] }],
    turns: [
      {
        points: [0, 0, 10000, 9000, 0, 10000, 9000, 0, -10000, 0, 0, -10000],
        speed: 1000,
        to: 0,
        priority: 0,
        conflicts: [],
      },
    ],
  },
  4,
);
const FLAT: Place = {
  spawn: { foot: { x: 0, y: 0, z: 0 }, heading: 0 },
  fallLimitY: -10,
  areas: [
    {
      id: 'flat',
      statics: [box({ x: 400, y: 1, z: 400 }, { x: 0, y: -0.5, z: 0 }, [1, 1, 1])],
      props: [],
      landmarks: [],
      gadgets: [],
      eggs: [],
    },
  ],
};

let harness: PhysicsHarness;
beforeEach(async () => {
  harness = await createPhysicsHarness();
});
afterEach(() => {
  harness.dispose();
});

const footOf = (sandbox: Sandbox): Vec3 => {
  const foot = { x: 0, y: 0, z: 0 };
  sandbox.rider.readFoot(foot);
  return foot;
};

/** A sandbox with one vehicle on its way to z = 0, and nobody near its lane yet. */
function meetVehicle(x: number, z: number, heading: number): Sandbox {
  for (let seed = 1; seed < 100; seed += 1) {
    const sandbox = new Sandbox(harness.replaceWorld(), FLAT, {
      spawn: { foot: { x, y: 0, z }, heading },
      traffic: createTraffic(ONE_LANE, { seed, limit: 1 }),
    });
    sandbox.step(NEUTRAL_INPUT);
    const at = sandbox.vehicles[0]?.track.current.position;
    if (at && Math.abs(at.x) < 0.1 && at.z < -40) return sandbox;
  }
  throw new Error('No vehicle on the lane');
}

describe('driven bodies', () => {
  it('goes exactly where it is sent, and pushes loose things along', () => {
    const { world } = harness;
    const size = { x: 2, y: 2, z: 4 };
    const car = world.createBody({
      shape: { kind: 'box', size },
      mass: null,
      driven: true,
      position: { x: 0, y: 1, z: 0 },
    });
    const ball = world.createBody({
      shape: { kind: 'sphere', radius: 0.5 },
      mass: 5,
      position: { x: 0, y: 1, z: 4 },
    });
    const pose = createPose();
    const target = createPose();
    target.position.y = 1;
    for (let step = 0; step < 60; step += 1) {
      target.position.z += 0.15;
      car.moveTo(target);
      world.step(1 / 60);
    }
    car.readPose(pose);
    expect(pose.position.z).toBeCloseTo(9, 2);
    expect(pose.position.y).toBeCloseTo(1, 3);
    ball.readPose(pose);
    expect(pose.position.z).toBeGreaterThan(11);
    // It stops when it is told to stay.
    for (let step = 0; step < 30; step += 1) {
      car.moveTo(target);
      world.step(1 / 60);
    }
    car.readPose(pose);
    expect(pose.position.z).toBeCloseTo(9, 2);
  });

  it('must not have a mass', () => {
    expect(() =>
      harness.world.createBody({
        shape: { kind: 'sphere', radius: 1 },
        mass: 1,
        driven: true,
        position: { x: 0, y: 0, z: 0 },
      }),
    ).toThrow('no mass');
  });
});

describe('the rider in traffic', () => {
  it('reports Quackzilla moving at 150 km/h to drivers', () => {
    const traffic = createTraffic(ONE_LANE, { limit: 0 });
    const observe = vi.spyOn(traffic, 'step');
    const sandbox = new Sandbox(harness.world, FLAT, { traffic });
    sandbox.rider.setHandling(SCOOTERS.quackzilla.handling);
    const go = { ...NEUTRAL_INPUT, throttle: 1 };
    for (let i = 0; i < 120; i++) sandbox.step(go);
    const from = footOf(sandbox).z;
    for (let i = 0; i < 60; i++) sandbox.step(go);
    expect((footOf(sandbox).z - from) * 3.6).toBeCloseTo(150, 1);
    expect(observe.mock.lastCall?.[0].velocity.z).toBeCloseTo(150 / 3.6, 2);

    // Ride off the end of the floor. Traffic must ignore the move back to a safe pose.
    for (let i = 0; i < 600 && sandbox.rider.mode !== 'recovering'; i++) sandbox.step(go);
    expect(sandbox.rider.mode).toBe('recovering');
    expect(observe.mock.lastCall?.[0].velocity).toEqual({ x: 0, y: 0, z: 0 });
  });

  it('crashes into the side of a vehicle and gets up clear of it', () => {
    const sandbox = meetVehicle(-14, 0, Math.PI / 2);
    const events: GameEvent[] = [];
    const isNear = (): boolean =>
      sandbox.vehicles.some(({ track }) => track.current.position.z > -18);
    // Wait beside the street, then ride straight into the vehicle.
    for (
      let step = 0;
      step < 60 * 20 && !events.some(({ type }) => type === 'crashed');
      step += 1
    ) {
      const input: InputSnapshot = { ...NEUTRAL_INPUT, throttle: isNear() ? 1 : 0 };
      events.push(...sandbox.step(input).events);
    }
    expect(events.map(({ type }) => type)).toContain('crashed');
    for (let step = 0; step < 60 * 4; step += 1) {
      events.push(...sandbox.step(NEUTRAL_INPUT).events);
    }
    expect(events.filter(({ type }) => type === 'crashed')).toHaveLength(1);
    expect(sandbox.rider.mode).toBe('riding');
    expect(Math.abs(footOf(sandbox).y)).toBeLessThan(0.3);
  });

  it('is honked at while standing in the way, and never run over', () => {
    const sandbox = meetVehicle(0, 0, 0);
    const events: GameEvent[] = [];
    for (let step = 0; step < 60 * 20; step += 1) {
      events.push(...sandbox.step(NEUTRAL_INPUT).events);
    }
    expect(events.map(({ type }) => type)).toContain('honked');
    expect(events.map(({ type }) => type)).not.toContain('crashed');
    expect(Math.hypot(footOf(sandbox).x, footOf(sandbox).z)).toBeLessThan(0.5);
  });

  it('is thrown a sensible distance when a vehicle cannot stop in time', () => {
    const sandbox = meetVehicle(-3.2, 0, Math.PI / 2);
    const events: GameEvent[] = [];
    let fastest = 0;
    let highest = 0;
    let last = footOf(sandbox);
    for (let step = 0; step < 60 * 14; step += 1) {
      const isClose = sandbox.vehicles.some(({ track }) => {
        const { x, z } = track.current.position;
        return Math.abs(x) < 1 && z > -9 && z < 0;
      });
      const { mode } = sandbox.rider;
      events.push(...sandbox.step({ ...NEUTRAL_INPUT, throttle: isClose ? 1 : 0 }).events);
      const foot = footOf(sandbox);
      if (mode === sandbox.rider.mode) {
        fastest = Math.max(fastest, 60 * Math.hypot(foot.x - last.x, foot.z - last.z));
      }
      highest = Math.max(highest, foot.y);
      last = foot;
    }
    expect(events.map(({ type }) => type)).toContain('crashed');
    expect(fastest).toBeLessThan(25);
    expect(highest).toBeLessThan(6);
    expect(sandbox.rider.mode).toBe('riding');
  });

  it(
    'survives long wild rides through the town without getting stuck or leaking',
    { timeout: 60_000 },
    async () => {
      const read = (path: string): unknown =>
        JSON.parse(readFileSync(new URL(`../../public/${path}`, import.meta.url), 'utf8'));
      const map = parseManifest(read(`world/${TOWN_MAP}/manifest.json`));
      const world = harness.replaceWorld();
      const ground = new StreamedGround({
        physics: world,
        manifest: map,
        config: MAP_STREAMING,
        view: { addChunk: () => () => undefined, addBarrier: () => () => undefined },
        load: (entry) =>
          Promise.resolve(parseChunk(read(`assets/world/${TOWN_MAP}/${entry.file}`), entry, map)),
      });
      await ground.fill(map.spawn.x, map.spawn.z, 5000);
      const before = world.nativeObjectCounts();
      const { heading, ...foot } = map.spawn;
      const random = createRandom(11);
      const traffic = createTraffic(readLanes('public', TOWN_MAP), { seed: 2, limit: 28 });
      const place = createMapPlace({
        mapId: TOWN_MAP,
        spawn: { foot, heading },
        lowestGround: map.lowest,
      });
      const sandbox = new Sandbox(world, place, { ground, traffic });
      const counts = new Map<string, number>();
      let input = NEUTRAL_INPUT;
      let lost = 0;
      let longest = 0;
      for (let step = 0; step < 60 * 240; step += 1) {
        if (step % 45 === 0) {
          // Head for a vehicle more or less, to stay in traffic. One that is right here has stopped
          // for the rider and would do so forever, so take the next.
          const at = footOf(sandbox);
          const [nearest] = [...sandbox.vehicles]
            .map(({ track }) => track.current.position)
            .filter(({ x, z }) => Math.hypot(x - at.x, z - at.z) > 6)
            .sort(
              (a, b) => Math.hypot(a.x - at.x, a.z - at.z) - Math.hypot(b.x - at.x, b.z - at.z),
            );
          const turn = nearest
            ? Math.atan2(nearest.x - at.x, nearest.z - at.z) - sandbox.rider.heading
            : 0;
          const steer = Math.atan2(Math.sin(turn), Math.cos(turn)) + random() - 0.5;
          input = {
            ...NEUTRAL_INPUT,
            throttle: random() < 0.85 ? 1 : 0,
            steer: Math.max(-1, Math.min(1, steer)),
            jumpPressed: random() < 0.2,
          };
        } else if (input.jumpPressed) {
          input = { ...input, jumpPressed: false };
        }
        for (const { type } of sandbox.step(input).events) {
          counts.set(type, (counts.get(type) ?? 0) + 1);
        }
        lost = sandbox.rider.mode === 'riding' ? 0 : lost + 1;
        longest = Math.max(longest, lost / 60);
      }
      const { x, y, z } = footOf(sandbox);
      expect([x, y, z].every(Number.isFinite)).toBe(true);
      // Real encounters happened, and every one of them ended.
      expect(counts.get('crashed')).toBeGreaterThan(5);
      expect(counts.get('honked')).toBeGreaterThan(3);
      expect(counts.get('recovered')).toBeGreaterThanOrEqual((counts.get('crashed') ?? 0) - 1);
      expect(longest).toBeLessThan(3);
      const after = world.nativeObjectCounts();
      const own = sandbox.areas
        .map(({ statics, props, landmarks, gadgets }) =>
          [statics, props, landmarks, gadgets].reduce((sum, items) => sum + items.length, 0),
        )
        .reduce((sum, count) => sum + count, 2);
      expect(after.bodies - before.bodies).toBeLessThanOrEqual(own + sandbox.vehicles.length);
      ground.dispose();
    },
  );
});
