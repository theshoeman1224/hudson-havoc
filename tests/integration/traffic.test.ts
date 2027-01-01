import { describe, expect, it } from 'vitest';
import { TOWN_MAP, TRAFFIC } from '../../src/config/gameConfig';
import type { Vec3 } from '../../src/core/pose';
import type { Obstacle, Vehicle } from '../../src/traffic/trafficSimulation';
import { createTraffic, overlap, readLanes } from './trafficRun';

const LANES = readLanes('public', TOWN_MAP);
const STILL: Vec3 = { x: 0, y: 0, z: 0 };
/** Up in the air, where drivers do not see anyone. */
const watching = (x: number, z: number): Obstacle => ({
  position: { x, y: 200, z },
  velocity: STILL,
});
const between = (vehicle: Vehicle, { x, z }: { x: number; z: number }): number =>
  Math.hypot(vehicle.track.current.position.x - x, vehicle.track.current.position.z - z);

describe('traffic on the town map', () => {
  it.each([1, 2, 3])(
    'flows for ten minutes without collisions or jams (seed %i)',
    { timeout: 60_000 },
    (seed) => {
      const limit = 28;
      const traffic = createTraffic(LANES, { seed, limit });
      const steps = 60 * 600;
      const standing = new Map<number, number>();
      const problems: string[] = [];
      let longestStop = 0;
      let total = 0;
      for (let step = 0; step < steps; step += 1) {
        const angle = (step / steps) * 4 * Math.PI;
        const center = { x: 100 + Math.sin(angle) * 260, z: Math.cos(angle) * 260 };
        const { added, removed } = traffic.step(watching(center.x, center.z));
        const { vehicles } = traffic;
        total += vehicles.length;
        if (vehicles.length > limit) problems.push(`${vehicles.length} vehicles`);
        if (step > 0) {
          for (const vehicle of [...added, ...removed]) {
            const distance = between(vehicle, center);
            if (distance < TRAFFIC.appearFrom - 2) problems.push(`change at ${distance} m`);
          }
        }
        for (const { id, speed, track } of vehicles) {
          const stood = speed < 0.3 ? (standing.get(id) ?? 0) + 1 : 0;
          standing.set(id, stood);
          longestStop = Math.max(longestStop, stood / 60);
          const [from, to] = [track.previous.position, track.current.position];
          const moved = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
          if (moved > 0.4) problems.push(`#${id} jumped ${moved} m`);
        }
        if (step % 6 === 0) {
          vehicles.forEach((vehicle, index) => {
            for (const other of vehicles.slice(index + 1)) {
              if (overlap(vehicle, other)) problems.push(`#${vehicle.id} hits #${other.id}`);
            }
          });
        }
      }
      expect(problems.slice(0, 5)).toEqual([]);
      expect(longestStop).toBeLessThan(TRAFFIC.stuckSeconds);
      // There are enough streets around for most of them.
      expect(total / steps).toBeGreaterThan(12);
    },
  );

  it('repeats exactly with the same seed, and differs with another', () => {
    const run = (seed: number): string => {
      const traffic = createTraffic(LANES, { seed });
      for (let step = 0; step < 1200; step += 1) traffic.step(watching(0, 0));
      return JSON.stringify(traffic.vehicles.map(({ id, kind, track }) => [id, kind, track]));
    };
    expect(run(5)).toBe(run(5));
    expect(run(5)).not.toBe(run(6));
  });

  it('keeps clear of the rider at the start', () => {
    for (let seed = 1; seed <= 10; seed += 1) {
      const traffic = createTraffic(LANES, { seed });
      const { added } = traffic.step(watching(50, 59));
      expect(added.length).toBeGreaterThan(10);
      for (const vehicle of added) {
        expect(between(vehicle, { x: 50, z: 59 })).toBeGreaterThan(TRAFFIC.startClear - 2);
      }
    }
  });

  it('only uses the part of the map that is loaded', () => {
    let edge = Infinity;
    const traffic = createTraffic(LANES, { isOpen: (x) => x < edge });
    for (let step = 0; step < 600; step += 1) traffic.step(watching(0, 0));
    expect(traffic.vehicles.some(({ track }) => track.current.position.x > 40)).toBe(true);
    edge = 0;
    for (let step = 0; step < 11; step += 1) traffic.step(watching(0, 0));
    // One step of driving may follow the check.
    expect(Math.max(...traffic.vehicles.map(({ track }) => track.current.position.x))).toBeLessThan(
      5,
    );
  });

  it('removes every vehicle in a closed area in order on the first cleanup', () => {
    let open = true;
    const traffic = createTraffic(LANES, { isOpen: () => open });
    const { added } = traffic.step(watching(0, 0));
    expect(added.length).toBeGreaterThan(1);
    open = false;
    for (let step = 0; step < 60; step += 1) {
      const { removed } = traffic.step(watching(0, 0));
      if (removed.length) {
        expect(removed.map((vehicle) => vehicle.id)).toEqual(added.map((vehicle) => vehicle.id));
        break;
      }
    }
    expect(traffic.vehicles).toHaveLength(0);
  });

  it('thins out without vanishing in front of the rider', () => {
    const traffic = createTraffic(LANES, { limit: 20 });
    traffic.step(watching(0, 0));
    traffic.setLimit(0);
    for (let step = 0; step < 60 * 90; step += 1) {
      for (const vehicle of traffic.step(watching(0, 0)).removed) {
        expect(between(vehicle, { x: 0, z: 0 })).toBeGreaterThan(TRAFFIC.appearFrom - 2);
      }
    }
    expect(traffic.vehicles.length).toBeLessThan(6);
  });
});

describe('drivers and the rider', () => {
  /** A vehicle with a long way ahead, and a point on its lane. */
  function approach(meters: number): {
    traffic: ReturnType<typeof createTraffic>;
    vehicle: Vehicle;
    at: Vec3;
  } {
    for (let seed = 1; seed < 200; seed += 1) {
      const traffic = createTraffic(LANES, { seed, limit: 1 });
      const [vehicle] = traffic.step(watching(0, 0)).added;
      if (!vehicle) continue;
      // Look where it will be, using a copy of the same traffic.
      const copy = createTraffic(LANES, { seed, limit: 1 });
      copy.step(watching(0, 0));
      const [ghost] = copy.vehicles;
      if (!ghost) continue;
      const start = { ...ghost.track.current.position };
      let slowest = Infinity;
      for (let step = 0; step < 1200 && between(ghost, start) < meters; step += 1) {
        copy.step(watching(0, 0));
        slowest = Math.min(slowest, ghost.speed);
      }
      if (slowest > 6 && between(ghost, start) >= meters) {
        return { traffic, vehicle, at: { ...ghost.track.current.position } };
      }
    }
    throw new Error('No vehicle with a free way');
  }

  it('stops for a rider who stands in the lane, honks, and goes on afterwards', () => {
    const { traffic, vehicle, at } = approach(50);
    let honks = 0;
    let closest = Infinity;
    for (let step = 0; step < 60 * 15; step += 1) {
      honks += traffic.step({ position: at, velocity: STILL }).honking.length;
      closest = Math.min(closest, between(vehicle, at));
    }
    expect(vehicle.speed).toBeLessThan(0.1);
    // Measured from the middle of the vehicle, so that the bumper stops short of the rider.
    expect(closest).toBeGreaterThan(3);
    expect(closest).toBeLessThan(9);
    // Once while braking, and then again and again, but not without a break.
    expect(honks).toBeGreaterThanOrEqual(3);
    expect(honks).toBeLessThanOrEqual(15 / TRAFFIC.hornGapSeconds);
    for (let step = 0; step < 60 * 4; step += 1) traffic.step(watching(0, 0));
    expect(vehicle.speed).toBeGreaterThan(4);
  });

  it('honks at a rider in the way before it has to stop', () => {
    const { traffic, vehicle, at } = approach(50);
    let speed = 0;
    let distance = 0;
    for (let step = 0; step < 60 * 15 && speed === 0; step += 1) {
      if (traffic.step({ position: at, velocity: STILL }).honking.includes(vehicle)) {
        speed = vehicle.speed;
        distance = between(vehicle, at);
      }
    }
    // Still moving, and far enough away for the rider to do something about it.
    expect(speed).toBeGreaterThan(3);
    expect(distance).toBeGreaterThan(10);
  });

  it('passes a rider beside the street without slowing down', () => {
    const { traffic, vehicle, at } = approach(50);
    let slowest = Infinity;
    const { position } = vehicle.track.current;
    const length = Math.hypot(at.x - position.x, at.z - position.z);
    // To the right, seen by the driver.
    const beside = {
      x: at.x + ((at.z - position.z) / length) * 4,
      y: at.y,
      z: at.z - ((at.x - position.x) / length) * 4,
    };
    for (let step = 0; step < 60 * 5; step += 1) {
      const { honking } = traffic.step({ position: beside, velocity: STILL });
      expect(honking).toEqual([]);
      slowest = Math.min(slowest, vehicle.speed);
    }
    expect(slowest).toBeGreaterThan(5);
  });

  it.each([
    { pace: 0.35, honks: true },
    { pace: 1, honks: false },
  ])('behind a rider at $pace of the speed of the street honks: $honks', ({ pace, honks }) => {
    const { traffic, vehicle, at } = approach(90);
    const { position } = vehicle.track.current;
    const length = Math.hypot(at.x - position.x, at.z - position.z);
    const speed = vehicle.speed * pace;
    const velocity = {
      x: ((at.x - position.x) / length) * speed,
      y: 0,
      z: ((at.z - position.z) / length) * speed,
    };
    const rider = { ...position };
    rider.x += (velocity.x / speed) * 25;
    rider.z += (velocity.z / speed) * 25;
    let heard = 0;
    for (let step = 0; step < 60 * 5; step += 1) {
      rider.x += velocity.x / 60;
      rider.z += velocity.z / 60;
      heard += traffic.step({ position: rider, velocity }).honking.length;
    }
    expect(heard > 0).toBe(honks);
    expect(heard).toBeLessThanOrEqual(2);
  });

  it('follows a rider who moves on at the same speed', () => {
    const { traffic, vehicle, at } = approach(40);
    const { position } = vehicle.track.current;
    const length = Math.hypot(at.x - position.x, at.z - position.z);
    const velocity = {
      x: ((at.x - position.x) / length) * 6,
      y: 0,
      z: ((at.z - position.z) / length) * 6,
    };
    const rider = { ...position };
    rider.x += (velocity.x / 6) * 12;
    rider.z += (velocity.z / 6) * 12;
    for (let step = 0; step < 60 * 3; step += 1) {
      rider.x += velocity.x / 60;
      rider.z += velocity.z / 60;
      traffic.step({ position: rider, velocity });
    }
    expect(vehicle.speed).toBeGreaterThan(4);
    expect(vehicle.speed).toBeLessThan(7.5);
    expect(between(vehicle, rider)).toBeGreaterThan(4);
  });
});
