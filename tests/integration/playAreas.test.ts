import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { GameEvent } from '../../src/core/gameEvent';
import { PlayAreas, type AreaGround } from '../../src/game/playAreas';
import { Sandbox } from '../../src/game/sandbox';
import { NEUTRAL_INPUT } from '../../src/input/inputSnapshot';
import type { PhysicsWorld } from '../../src/physics/physicsWorld';
import type { Place } from '../../src/world/place';
import type { PlayArea } from '../../src/world/playArea';
import { cones, toaster } from '../../src/world/playground';
import { box, ramp } from '../../src/world/solids';
import { createPhysicsHarness, type PhysicsHarness } from './physicsHarness';

const HILL = 12;

/** Everything west of `open` is there, on a plateau. */
class FakeGround implements AreaGround {
  open = Infinity;

  constructor(physics: PhysicsWorld) {
    const { body } = box({ x: 400, y: 1, z: 400 }, { x: 0, y: HILL - 0.5, z: 0 }, [1, 1, 1]);
    physics.createBody(body);
  }

  isLoaded(x: number): boolean {
    return x < this.open;
  }

  heightAt(x: number): number {
    if (!this.isLoaded(x)) throw new Error('Not loaded');
    return HILL;
  }
}

const YARD: PlayArea = {
  id: 'yard',
  statics: [ramp({ x: 30, z: 20, heading: 0, degrees: 15, length: 6, width: 4 })],
  props: cones('yard-cone', [
    { x: 40, z: 0 },
    { x: 40, z: 2 },
  ]),
  landmarks: [
    { id: 'yard-sign', at: { x: 30, y: 0, z: 8 }, collider: { x: 1, y: 2, z: 1 }, parts: [] },
  ],
  gadgets: [toaster('yard-toaster', { x: 30, z: -20 })],
  eggs: [
    {
      id: 'yard-egg',
      name: 'Egg',
      hint: 'Hint',
      points: 100,
      trigger: { kind: 'reach', region: { base: { x: 36, y: -0.5, z: 0 }, radius: 2, height: 3 } },
      landmarkId: 'yard-sign',
    },
  ],
};
const PLACE: Place = {
  spawn: { foot: { x: 20, y: HILL, z: 0 }, heading: Math.PI / 2 },
  fallLimitY: -10,
  areas: [YARD],
};

let harness: PhysicsHarness;
beforeEach(async () => {
  harness = await createPhysicsHarness();
});
afterEach(() => {
  harness.dispose();
});

/** Looks for changes happen only now and then. */
function settle(areas: PlayAreas): void {
  for (let step = 0; step < 20; step += 1) areas.update();
}

describe('PlayAreas', () => {
  it('stands everything on the ground below it', () => {
    const areas = new PlayAreas(harness.world, [YARD], new FakeGround(harness.world));
    const [yard] = areas.live;
    expect(yard?.props[0]?.track.current.position.y).toBeCloseTo(HILL + 0.38, 5);
    expect(yard?.landmarks[0]?.at.y).toBe(HILL);
    expect(yard?.gadgets[0]?.pad.base.y).toBe(HILL - 0.5);
    expect(yard?.statics[0]?.body.position.y).toBeCloseTo(
      HILL + (YARD.statics[0]?.body.position.y ?? NaN),
      5,
    );
    expect(yard?.eggs[0]?.trigger).toMatchObject({ region: { base: { y: HILL - 0.5 } } });
  });

  it('waits until there is ground below all of it, and leaves nothing behind', () => {
    const ground = new FakeGround(harness.world);
    ground.open = 38;
    const empty = harness.world.nativeObjectCounts();
    const areas = new PlayAreas(harness.world, [YARD], ground);
    expect(areas.live).toEqual([]);
    expect(harness.world.nativeObjectCounts()).toEqual(empty);
    for (let round = 0; round < 3; round += 1) {
      ground.open = Infinity;
      settle(areas);
      expect(areas.live).toHaveLength(1);
      // The ramp, two cones and the sign.
      expect(harness.world.nativeObjectCounts().bodies).toBe(empty.bodies + 4);
      ground.open = 38;
      settle(areas);
      expect(areas.live).toEqual([]);
      expect(harness.world.nativeObjectCounts()).toEqual(empty);
    }
  });

  it('keeps the same list while nothing changes', () => {
    const areas = new PlayAreas(harness.world, [YARD], new FakeGround(harness.world));
    const before = areas.live;
    settle(areas);
    expect(areas.live).toBe(before);
  });

  it('rejects ids that are used twice, also across areas', () => {
    const copy = { ...YARD, id: 'copy', eggs: [] };
    expect(() => new PlayAreas(harness.world, [YARD, copy])).toThrow('used twice');
  });

  it('scores an object and a discovery only once, however often the area comes back', () => {
    const ground = new FakeGround(harness.world);
    const sandbox = new Sandbox(harness.world, PLACE, { ground });
    const events: GameEvent[] = [];
    const count = (type: GameEvent['type']): number =>
      events.filter((event) => event.type === type).length;
    const rideUntil = (done: () => boolean, throttle = 0.6): void => {
      for (let step = 0; step < 60 * 20 && !done(); step += 1) {
        events.push(...sandbox.step({ ...NEUTRAL_INPUT, throttle }).events);
      }
      expect(done()).toBe(true);
    };
    rideUntil(() => count('toppled') > 0);
    expect(count('discovered')).toBe(1);
    const { points } = sandbox.summary();

    ground.open = 38;
    rideUntil(() => sandbox.areas.length === 0, 0);
    ground.open = Infinity;
    rideUntil(() => sandbox.areas.length === 1, 0);
    // Standing again.
    const cone = sandbox.areas[0]?.props[0];
    expect(cone?.track.current.position).toMatchObject({ x: 40, z: 0 });
    const fell = (): boolean => (cone?.track.current.position.x ?? 0) > 41;
    const { body } = cone ?? {};
    expect(body).toBeDefined();
    // Knock it over a second time, this time without the rider.
    const push = harness.world.createBody({
      shape: { kind: 'sphere', radius: 0.5 },
      mass: 50,
      position: { x: 38.5, y: HILL + 0.6, z: 0 },
    });
    for (let step = 0; step < 45; step += 1) events.push(...sandbox.step(NEUTRAL_INPUT).events);
    push.setVelocity({ x: 8, y: 0, z: 0 });
    rideUntil(fell, 0);
    for (let step = 0; step < 60; step += 1) events.push(...sandbox.step(NEUTRAL_INPUT).events);
    expect(count('toppled')).toBe(1);
    expect(count('discovered')).toBe(1);
    expect(sandbox.summary().points).toBe(points);
  });
});
