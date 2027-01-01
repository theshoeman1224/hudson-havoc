import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CROWD, MAP_STREAMING, SIMULATION, TOWN_MAP } from '../../src/config/gameConfig';
import type { GameEvent } from '../../src/core/gameEvent';
import type { Vec3 } from '../../src/core/pose';
import { createRandom } from '../../src/core/random';
import { Sandbox } from '../../src/game/sandbox';
import { parseChunk, parseManifest } from '../../src/geography/mapData';
import { StreamedGround } from '../../src/geography/streamedGround';
import { NEUTRAL_INPUT, type InputSnapshot } from '../../src/input/inputSnapshot';
import { Crowd } from '../../src/people/crowd';
import { PICKUP_KINDS } from '../../src/pickups/pickup';
import { createRayHit } from '../../src/physics/physicsWorld';
import { HUDSON_AREAS } from '../../src/world/hudson';
import { DOG_ID, LADY_ID } from '../../src/world/neighbors';
import { HUDSON_PICKUPS } from '../../src/world/pickupSpots';
import { createMapPlace } from '../../src/world/place';
import { spotsOf } from '../../src/world/playArea';
import { HUDSON_OUTINGS } from '../../src/world/townsfolk';
import { readLanes } from './trafficRun';
import { createPhysicsHarness, type PhysicsHarness } from './physicsHarness';

const read = (path: string): unknown =>
  JSON.parse(readFileSync(new URL(`../../public/${path}`, import.meta.url), 'utf8'));
const MAP = parseManifest(read(`world/${TOWN_MAP}/manifest.json`));
const PLACE = createMapPlace({
  mapId: TOWN_MAP,
  spawn: { foot: MAP.spawn, heading: MAP.spawn.heading },
  lowestGround: MAP.lowest,
});
const ALL_EGGS = HUDSON_AREAS.flatMap(({ eggs }) => eggs);

let harness: PhysicsHarness;
beforeAll(async () => {
  harness = await createPhysicsHarness();
});
afterAll(() => {
  harness.dispose();
});

/** A fresh world with only the ground around a point. */
async function groundAround(x: number, z: number): Promise<StreamedGround> {
  const ground = new StreamedGround({
    physics: harness.replaceWorld(),
    manifest: MAP,
    config: MAP_STREAMING,
    view: { addChunk: () => () => undefined, addBarrier: () => () => undefined },
    load: (entry) =>
      Promise.resolve(parseChunk(read(`assets/world/${TOWN_MAP}/${entry.file}`), entry, MAP)),
  });
  await ground.fill(x, z, 150);
  return ground;
}

interface Ride {
  readonly sandbox: Sandbox;
  readonly events: GameEvent[];
  foot(): Vec3;
  /** Steers towards a point until `done`, or gives up. */
  rideTo(
    to: { x: number; z: number },
    done: () => boolean,
    extra?: () => Partial<InputSnapshot>,
  ): void;
}

async function rideFrom(x: number, z: number, heading: number): Promise<Ride> {
  const ground = await groundAround(x, z);
  const spawn = { foot: { x, y: ground.heightAt(x, z), z }, heading };
  const sandbox = new Sandbox(harness.world, PLACE, { spawn, ground });
  const events: GameEvent[] = [];
  const foot = (): Vec3 => {
    const at = { x: 0, y: 0, z: 0 };
    sandbox.rider.readFoot(at);
    return at;
  };
  return {
    sandbox,
    events,
    foot,
    rideTo: (to, done, extra = () => ({})) => {
      for (let step = 0; step < 60 * 40 && !done(); step += 1) {
        const at = foot();
        const turn = Math.atan2(to.x - at.x, to.z - at.z) - sandbox.rider.heading;
        const steer = 3 * Math.atan2(Math.sin(turn), Math.cos(turn));
        const input = { ...NEUTRAL_INPUT, throttle: 1, steer: Math.max(-1, Math.min(1, steer)) };
        events.push(...sandbox.step({ ...input, ...extra() }).events);
      }
    },
  };
}

const count = (events: readonly GameEvent[], type: GameEvent['type']): number =>
  events.filter((event) => event.type === type).length;

describe('play areas in town', () => {
  it('stand on open ground, clear of houses, trees and streets', async () => {
    const problems: string[] = [];
    const hit = createRayHit();
    for (const area of HUDSON_AREAS) {
      const spots = spotsOf(area);
      const center = {
        x: spots.reduce((sum, { x }) => sum + x, 0) / spots.length,
        z: spots.reduce((sum, { z }) => sum + z, 0) / spots.length,
      };
      const ground = await groundAround(center.x, center.z);
      for (const { x, z } of spots) {
        const name = `${area.id} at ${x.toFixed(0)}, ${z.toFixed(0)}`;
        if (Math.hypot(x - center.x, z - center.z) > 100) problems.push(`${name}: far away`);
        const y = ground.heightAt(x, z);
        // The shrubs at home stand against the wall on purpose.
        const reach = area.id === 'home' ? 0 : 1.5;
        for (const [dx, dz] of [
          [0, 0],
          [reach, 0],
          [-reach, 0],
          [0, reach],
          [0, -reach],
        ] as const) {
          const at = { x: x + dx, z: z + dz };
          const isHit = harness.world.castRay({ ...at, y: y + 30 }, { ...at, y: y - 5 }, hit);
          if (!isHit || Math.abs(hit.point.y - y) > 1.2) {
            problems.push(
              `${name}: something stands there, ${(hit.point.y - y).toFixed(1)} m high`,
            );
          }
        }
        if (area.id !== 'skate-park' && ground.surfaceAt({ x, y, z }) === 'road') {
          problems.push(`${name}: on the pavement`);
        }
      }
      ground.dispose();
    }
    expect(problems).toEqual([]);
  });

  it('launch the rider from every ramp, who lands on both wheels', async () => {
    const results: string[] = [];
    for (const { id, statics } of HUDSON_AREAS) {
      for (const { standsAt, body } of statics) {
        if (!standsAt || !body.rotation) continue;
        const { x: qx, y: qy, z: qz, w } = body.rotation;
        // Where the ramp points on the map.
        const heading = Math.atan2(2 * (qx * qz + w * qy), 1 - 2 * (qx * qx + qy * qy));
        const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
        const ride = await rideFrom(standsAt.x - sin * 9, standsAt.z - cos * 9, heading);
        const start = ride.foot().y;
        let highest = 0;
        const to = { x: standsAt.x + sin * 60, z: standsAt.z + cos * 60 };
        ride.rideTo(to, () => {
          highest = Math.max(highest, ride.foot().y - start);
          return count(ride.events, 'landed') + count(ride.events, 'crashed') > 0;
        });
        const how = ride.events.map(({ type }) => type).join(' ');
        const isFine = highest > 1 && count(ride.events, 'landed') === 1;
        if (!isFine)
          results.push(`${id} ${standsAt.x}, ${standsAt.z}: ${highest.toFixed(1)} m, ${how}`);
      }
    }
    expect(results).toEqual([]);
  });

  it.each(
    ALL_EGGS.filter(({ trigger }) => trigger.kind === 'reach').map((egg) => [egg.id, egg] as const),
  )('lets the rider discover %s by riding there', async (id, { trigger }) => {
    if (trigger.kind !== 'reach') throw new Error('Unexpected');
    const { base } = trigger.region;
    let found = 0;
    // From at least three sides, so that nobody has to guess the one way in.
    for (const angle of [0, 1, 2, 3, 4, 5].map((index) => (index * Math.PI) / 3)) {
      const from = { x: base.x + Math.sin(angle) * 22, z: base.z + Math.cos(angle) * 22 };
      const ride = await rideFrom(from.x, from.z, angle + Math.PI);
      const isDone = (): boolean => ride.sandbox.summary().found.includes(id);
      for (let step = 0; step < 60 * 8 && !isDone(); step += 1)
        ride.rideTo(base, isDoneAfter(step));
      found += isDone() ? 1 : 0;

      function isDoneAfter(limit: number): () => boolean {
        let steps = 0;
        return () => isDone() || (steps += 1) > Math.max(limit, 60 * 8);
      }
    }
    expect(found).toBeGreaterThanOrEqual(3);
  });

  it('lets the rider clear the donut with a trick', async () => {
    const ride = await rideFrom(110, 480, 0);
    let wasAirborne = 0;
    ride.rideTo(
      { x: 110, z: 560 },
      () => count(ride.events, 'landed') + count(ride.events, 'crashed') > 0,
      () => {
        wasAirborne = ride.sandbox.rider.grounded ? 0 : wasAirborne + 1;
        return { jumpPressed: wasAirborne === 12, steer: 0 };
      },
    );
    expect(ride.sandbox.summary().found).toEqual(['glazed-over']);
  });

  it('lets the rider bowl all ten pins', async () => {
    const ride = await rideFrom(150, 515, 0);
    const isStanding = (id: string): boolean =>
      !ride.events.some((event) => event.type === 'toppled' && event.objectId === id);
    for (let round = 0; round < 40 && ride.sandbox.summary().found.length === 0; round += 1) {
      const pin = ride.sandbox.areas
        .flatMap(({ props }) => props)
        .find(({ id }) => id.startsWith('field-pin') && isStanding(id));
      let steps = 0;
      ride.rideTo(
        pin?.track.current.position ?? { x: 150, z: 540 },
        () => (steps += 1) > 200,
        () => ({ throttle: 0.6 }),
      );
    }
    expect(ride.sandbox.summary().found).toEqual(['split-happens']);
  });

  it('lets the rider meet and hit the lady and her dog, unharmed and for the points of one adult', async () => {
    const home = HUDSON_AREAS.find(({ id }) => id === 'home');
    for (const id of [LADY_ID, DOG_ID]) {
      const at = home?.landmarks.find((landmark) => landmark.id === id)?.at;
      if (!at) throw new Error(`${id} is missing`);
      // From the street.
      const [x, z] = [at.x + 3.5, at.z - 11];
      const ride = await rideFrom(x, z, Math.atan2(at.x - x, at.z - z));
      const spoken = (): GameEvent[] => ride.events.filter(({ type }) => type === 'spoke');
      const hits = (): number =>
        spoken().filter((event) => event.type === 'spoke' && event.wasHit).length;
      ride.rideTo(at, () => hits() > 0);
      expect(spoken().length, id).toBeGreaterThan(hits());
      expect(hits(), id).toBe(2);
      expect(ride.sandbox.rider.mode).toBe('riding');
      expect(ride.sandbox.summary().points).toBe(250);
    }
  });

  it('keeps quiet at the start, until the rider comes closer', async () => {
    const { x, z, heading } = MAP.spawn;
    const ride = await rideFrom(x, z, heading);
    for (let step = 0; step < 300; step += 1) {
      ride.events.push(...ride.sandbox.step(NEUTRAL_INPUT).events);
    }
    expect(count(ride.events, 'spoke')).toBe(0);
  });
});

describe('things to pick up in town', () => {
  const lanePoints = readLanes('public', TOWN_MAP).lanes.flatMap(({ path }) =>
    Array.from({ length: Math.ceil(path.length) }, (_, at) => {
      const point = { x: 0, y: 0, z: 0 };
      path.readPoint(at, point);
      return point;
    }),
  );

  it.each(PICKUP_KINDS)(
    'lie on streets or fields, clear of everything solid, and apart from each other: %s',
    async (kind) => {
      const spots = HUDSON_PICKUPS.filter((spot) => spot.kind === kind);
      const problems: string[] = [];
      const hit = createRayHit();
      let streets = 0;
      for (const { id, x, z } of spots) {
        const others = HUDSON_PICKUPS.filter((other) => other.id !== id);
        const nearest = Math.min(...others.map((other) => Math.hypot(other.x - x, other.z - z)));
        if (nearest < 30) problems.push(`${id}: ${nearest.toFixed(0)} m from the next`);
        const lane = Math.min(...lanePoints.map((at) => Math.hypot(at.x - x, at.z - z)));
        if (lane < 1.5) streets += 1;
        else if (lane < 15) problems.push(`${id}: ${lane.toFixed(1)} m beside a lane`);
        const ground = await groundAround(x, z);
        const y = ground.heightAt(x, z);
        for (const [dx, dz] of [
          [0, 0],
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          const at = { x: x + dx, z: z + dz };
          const isHit = harness.world.castRay({ ...at, y: y + 30 }, { ...at, y: y - 5 }, hit);
          if (!isHit || Math.abs(hit.point.y - y) > 0.5) problems.push(`${id}: blocked`);
        }
        ground.dispose();
      }
      expect(problems).toEqual([]);
      expect(streets / spots.length).toBeGreaterThan(0.9);
    },
    30_000,
  );

  it('include one of each kind close to the start', () => {
    const { x, z } = MAP.spawn;
    const near = HUDSON_PICKUPS.filter((spot) => Math.hypot(spot.x - x, spot.z - z) < 130);
    expect(new Set(near.map(({ kind }) => kind))).toEqual(new Set(PICKUP_KINDS));
  });
});

describe('people in town', () => {
  it.each(HUDSON_OUTINGS.map((outing) => [outing.id, outing] as const))(
    'have open ground without traffic wherever %s goes',
    async (_, outing) => {
      const middle =
        outing.kind === 'recess'
          ? outing.middle
          : (outing.way[Math.floor(outing.way.length / 2)] ?? { x: 0, z: 0 });
      const ground = await groundAround(middle.x, middle.z);
      const lanes = readLanes('public', TOWN_MAP)
        .lanes.flatMap(({ path }) =>
          Array.from({ length: Math.ceil(path.length) }, (_, at) => {
            const point = { x: 0, y: 0, z: 0 };
            path.readPoint(at, point);
            return point;
          }),
        )
        .filter(({ x, z }) => Math.hypot(x - middle.x, z - middle.z) < 150);
      const crowd = new Crowd({
        outings: [outing],
        config: CROWD,
        random: createRandom(1),
        stepSeconds: SIMULATION.stepSeconds,
        ground,
      });
      const hit = createRayHit();
      const problems = new Set<string>();
      let looks = 0;
      for (let step = 0; step < 60 * 180; step += 1) {
        crowd.step({ foot: { ...middle, y: 0 }, speed: 0, heading: 0 });
        if (step % 30 > 0) continue;
        for (const { id, track } of crowd.people) {
          looks += 1;
          const { x, y, z } = track.current.position;
          const name = `${id} at ${x.toFixed(0)}, ${z.toFixed(0)}`;
          const isHit = harness.world.castRay({ x, y: y + 30, z }, { x, y: y - 5, z }, hit);
          if (!isHit || Math.abs(hit.point.y - y) > 0.3) problems.add(`${name}: blocked`);
          const nearest = Math.min(...lanes.map((lane) => Math.hypot(lane.x - x, lane.z - z)));
          // Half a truck, and some room.
          if (nearest < 2.5) problems.add(`${name}: ${nearest.toFixed(1)} m from a lane`);
        }
      }
      ground.dispose();
      expect([...problems]).toEqual([]);
      expect(looks).toBeGreaterThan(900);
    },
    30_000,
  );

  it.each([
    ['school-kid', 1000],
    ['family-school', 1250],
  ])('pay when the rider hits %s', async (group, least) => {
    const outing = HUDSON_OUTINGS.find(({ id }) => id === group);
    if (!outing) throw new Error(`${group} is missing`);
    const near = outing.kind === 'recess' ? outing.middle : (outing.way[2] ?? { x: 0, z: 0 });
    const ride = await rideFrom(near.x + 2, near.z - 2, 0);
    const bonks = (): { personId: string; person: string }[] =>
      ride.events.flatMap((event) => (event.type === 'bonked' ? [event] : []));
    for (let round = 0; round < 12 && ride.sandbox.summary().points < least; round += 1) {
      let steps = 0;
      const target = (): { x: number; z: number } =>
        ride.sandbox.people.find(({ id, flight }) => id.startsWith(group) && !flight)?.track.current
          .position ?? near;
      for (let hop = 0; hop < 60; hop += 1) {
        steps = 0;
        ride.rideTo(
          target(),
          () => (steps += 1) > 10,
          () => ({ throttle: 0.5 }),
        );
      }
    }
    const paid = bonks().reduce((sum, { person }) => sum + (person === 'kid' ? 1000 : 250), 0);
    expect(paid).toBeGreaterThanOrEqual(least);
    // Nothing else is there to score with, so there is no combo.
    expect(ride.sandbox.summary().points).toBe(paid);
    expect(count(ride.events, 'crashed')).toBe(0);
    const first = bonks()[0];
    expect(ride.events.find(({ type }) => type === 'spoke')).toMatchObject({
      speakerId: first?.personId,
      wasHit: true,
    });
  });
});
