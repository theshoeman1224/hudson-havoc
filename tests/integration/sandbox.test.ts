import type { PickupKind, PickupSpot } from '../../src/pickups/pickup';
import { RIDER_REMARKS } from '../../src/player/riderRemarks';
import { DIGESTION_SECONDS, HANDLING, HICCUPS, PICKUPS } from '../../src/config/gameConfig';
import { TEST_BLOCK_PICKUPS } from '../../src/world/pickupSpots';
import { SCOOTERS } from '../../src/config/scooters';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestBlock } from '../../src/world/place';
import type { GameEvent, GameEventType } from '../../src/core/gameEvent';
import type { Vec3 } from '../../src/core/pose';
import type { LiveProp } from '../../src/game/playAreas';
import { Sandbox } from '../../src/game/sandbox';
import { NEUTRAL_INPUT, type InputSnapshot } from '../../src/input/inputSnapshot';
import { EASTER_EGGS, GADGETS, PROPS } from '../../src/world/playground';
import { createPhysicsHarness, type PhysicsHarness } from './physicsHarness';

const GO: InputSnapshot = { ...NEUTRAL_INPUT, throttle: 1 };

let harness: PhysicsHarness;
let events: GameEvent[];

beforeEach(async () => {
  harness = await createPhysicsHarness();
  events = [];
});

afterEach(() => {
  harness.dispose();
});

function startAt(x: number, z: number, heading = 0, looseProps = 0): Sandbox {
  events = [];
  return new Sandbox(harness.replaceWorld(), createTestBlock(looseProps), {
    spawn: { foot: { x, y: 0, z }, heading },
  });
}

function run(sandbox: Sandbox, seconds: number, input = NEUTRAL_INPUT): void {
  for (let step = 0; step < Math.round(seconds * 60); step += 1) {
    events.push(...sandbox.step(input).events);
  }
}

function runUntil(
  sandbox: Sandbox,
  done: () => boolean,
  input: () => InputSnapshot = () => GO,
  limitSeconds = 30,
): void {
  for (let step = 0; step < 60 * limitSeconds; step += 1) {
    if (done()) return;
    run(sandbox, 1 / 60, input());
  }
  throw new Error(`Condition not reached within ${limitSeconds} simulated seconds`);
}

function footOf(sandbox: Sandbox): Vec3 {
  const foot = { x: 0, y: 0, z: 0 };
  sandbox.rider.readFoot(foot);
  return foot;
}

/** Steers towards a point on the ground. */
function towards(sandbox: Sandbox, { x, z }: { x: number; z: number }): InputSnapshot {
  const foot = footOf(sandbox);
  const turn = Math.atan2(x - foot.x, z - foot.z) - sandbox.rider.heading;
  const steer = Math.max(-1, Math.min(1, 3 * Math.atan2(Math.sin(turn), Math.cos(turn))));
  return { ...NEUTRAL_INPUT, throttle: Math.abs(steer) > 0.8 ? 0.3 : 0.7, steer };
}

const propsOf = (sandbox: Sandbox): readonly LiveProp[] =>
  sandbox.areas.flatMap(({ props }) => props);

const ofType = <T extends GameEventType>(type: T): Extract<GameEvent, { type: T }>[] =>
  events.filter((event): event is Extract<GameEvent, { type: T }> => event.type === type);

describe('Things to pick up', () => {
  const spotOf = (kind: PickupKind): PickupSpot => {
    const spot = TEST_BLOCK_PICKUPS.find((pickup) => pickup.kind === kind);
    if (!spot) throw new Error(`No ${kind}`);
    return spot;
  };

  it('make whoever eats a kiwi leave something behind after a few seconds', () => {
    const { x, z } = spotOf('kiwi');
    const sandbox = startAt(x, z - 5);
    runUntil(sandbox, () => ofType('collected').length > 0);
    expect(ofType('spoke')).toEqual([]);
    run(sandbox, DIGESTION_SECONDS - 0.1, { ...NEUTRAL_INPUT, throttle: 0.3 });
    expect(ofType('pooped')).toEqual([]);
    run(sandbox, 0.2, { ...NEUTRAL_INPUT, throttle: 0.3 });
    const [poop, ...more] = ofType('pooped');
    expect(more).toEqual([]);
    expect(poop?.groundY).toBeCloseTo(0, 2);
    const foot = footOf(sandbox);
    expect(poop?.from.z).toBeLessThan(foot.z - 0.5);
    expect(poop?.from.z).toBeGreaterThan(foot.z - 3);
    expect(ofType('spoke')).toMatchObject([{ speakerId: 'rider', wasHit: false }]);
    expect(RIDER_REMARKS.poop).toContain(ofType('spoke')[0]?.text);
    expect(sandbox.summary().points).toBe(0);
  });

  it('give whoever drinks a beer the hiccups, and something to say', () => {
    const { x, z } = spotOf('beer');
    const sandbox = startAt(x, z - 6);
    runUntil(sandbox, () => ofType('collected').length > 0);
    expect(ofType('spoke')).toMatchObject([{ speakerId: 'rider', wasHit: false }]);
    expect(ofType('spoke')[0]?.text).toContain('drink and drive');
    let highest = 0;
    for (let step = 0; step < 60 * (HICCUPS.seconds + 5); step += 1) {
      run(sandbox, 1 / 60);
      highest = Math.max(highest, footOf(sandbox).y);
    }
    // Small hops that neither count as jumps nor earn points.
    expect(ofType('hiccuped').length).toBeGreaterThanOrEqual(5);
    expect(highest).toBeGreaterThan(0.12);
    expect(highest).toBeLessThan(0.5);
    expect(ofType('landed')).toEqual([]);
    expect(ofType('crashed')).toEqual([]);
    expect(sandbox.summary().points).toBe(0);
    const count = ofType('hiccuped').length;
    run(sandbox, 5);
    expect(ofType('hiccuped')).toHaveLength(count);
  });

  it('boost whoever rides into a gas can, pay nothing, and come back', () => {
    const can = spotOf('gas');
    const sandbox = startAt(can.x, can.z - 6);
    run(sandbox, 0.5);
    expect(sandbox.pickups.map(({ id }) => id)).toContain(can.id);
    runUntil(sandbox, () => ofType('collected').length > 0);
    expect(ofType('collected')).toMatchObject([{ pickupId: can.id, pickup: 'gas' }]);
    expect(sandbox.pickups.map(({ id }) => id)).not.toContain(can.id);
    expect(sandbox.rider.isBoosted).toBe(true);
    run(sandbox, 1);
    expect(sandbox.rider.speed).toBeGreaterThan(HANDLING.maxSpeed + 4);
    expect(sandbox.summary().points).toBe(0);
    run(sandbox, PICKUPS.returnSeconds + 1, { ...NEUTRAL_INPUT, brake: 1 });
    expect(sandbox.pickups.map(({ id }) => id)).toContain(can.id);
  });
});

describe('Sandbox objects', () => {
  it('keeps Quackzilla on the test block when jumping over the fence', () => {
    const sandbox = startAt(14, -5);
    sandbox.rider.setHandling(SCOOTERS.quackzilla.handling);
    run(sandbox, 1.6, GO);
    expect(sandbox.rider.speed * 3.6).toBeCloseTo(150, 1);
    run(sandbox, 1 / 60, { ...GO, jumpPressed: true });
    run(sandbox, 0.6, GO);
    expect(footOf(sandbox).y).toBeGreaterThan(4.7);
    run(sandbox, 3);
    expect(ofType('crashed')).toMatchObject([{ cause: 'impact' }]);
    expect(ofType('recovered')).toHaveLength(1);
    expect(sandbox.rider.grounded).toBe(true);
    expect(footOf(sandbox).z).toBeLessThan(60);
  });

  it('has unique object ids', () => {
    const ids = [...propsOf(startAt(0, -45, 0, 200)), ...GADGETS].map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('earns nothing while nobody touches anything', () => {
    const sandbox = startAt(0, -45, 0, 24);
    run(sandbox, 20);
    expect(events).toEqual([]);
    expect(sandbox.summary()).toMatchObject({ points: 0, found: [] });
  });

  it('pays once for a cone, however often it is pushed', () => {
    const sandbox = startAt(2.8, -40);
    const cone = propsOf(sandbox).find(({ id }) => id === 'cone-1');
    if (!cone) throw new Error('cone-1 is missing');
    const cones = (): GameEvent[] =>
      ofType('toppled').filter(({ objectId }) => objectId === 'cone-1');
    runUntil(sandbox, () => cones().length > 0);
    expect(sandbox.summary().points).toBe(10);
    // Keep riding into it.
    const { position } = cone.track.current;
    const start = ofType('bumped').length;
    runUntil(
      sandbox,
      () => ofType('bumped').length > start + 3,
      () => towards(sandbox, position),
      60,
    );
    expect(cones()).toHaveLength(1);
  });

  it('counts pins that were knocked over by other pins', () => {
    const sandbox = startAt(42, -45);
    runUntil(sandbox, () => footOf(sandbox).z > -20);
    run(sandbox, 2);
    const pins = ofType('toppled').filter(({ objectId }) => objectId.startsWith('pin'));
    // The rider is far narrower than the group.
    expect(pins.length).toBeGreaterThan(4);
    expect(new Set(pins.map(({ objectId }) => objectId)).size).toBe(pins.length);
  });
});

describe('Sandbox gadgets', () => {
  it.each(GADGETS)('launches the rider from $id, and pays for the first time only', (gadget) => {
    const { x, z } = gadget.at;
    const sandbox = startAt(x, z - 6);
    let peak = 0;
    runUntil(sandbox, () => {
      peak = Math.max(peak, footOf(sandbox).y);
      return ofType('landed').length > 0;
    });
    expect(ofType('launched')).toMatchObject([{ objectId: gadget.id }]);
    expect(peak).toBeGreaterThan(5);
    expect(ofType('crashed')).toEqual([]);
    // For the launch; the flight without a trick earns nothing.
    expect(sandbox.summary().points).toBe(10);
    runUntil(
      sandbox,
      () => ofType('launched').length === 2,
      () => towards(sandbox, gadget.at),
    );
    expect(sandbox.summary().points).toBe(10);
  });

  it('does not launch a parked rider', () => {
    const { x, z } = GADGETS[0]?.at ?? { x: 0, z: 0 };
    const sandbox = startAt(x, z);
    run(sandbox, 5);
    expect(events).toEqual([]);
  });
});

/** One way to find each discovery by actually riding. */
const ROUTES: Readonly<Record<string, () => Sandbox>> = {
  'gnome-sweet-gnome': () => {
    const sandbox = startAt(-31.6, -45);
    runUntil(
      sandbox,
      () => ofType('discovered').length > 0,
      () => ({ ...GO, throttle: 0.6 }),
    );
    return sandbox;
  },
  'duck-duck-scooter': () => {
    const sandbox = startAt(54, 30, Math.PI);
    runUntil(sandbox, () => ofType('discovered').length > 0);
    return sandbox;
  },
  'human-bowling-ball': () => {
    const sandbox = startAt(42, -45);
    const isStanding = (id: string): boolean =>
      !ofType('toppled').some(({ objectId }) => objectId === id);
    runUntil(
      sandbox,
      () => ofType('discovered').length > 0,
      () => {
        const pin = propsOf(sandbox).find(({ id }) => id.startsWith('pin') && isStanding(id));
        return towards(sandbox, pin?.track.current.position ?? { x: 0, z: 0 });
      },
      180,
    );
    return sandbox;
  },
  'over-the-moon': () => {
    const sandbox = startAt(0, -5);
    // Past the lip of the ramp for long enough that a press is a trick, not a late jump.
    runUntil(sandbox, () => footOf(sandbox).z > 24);
    run(sandbox, 1 / 60, { ...GO, jumpPressed: true });
    runUntil(sandbox, () => ofType('landed').length > 0);
    return sandbox;
  },
};

describe('Sandbox discoveries', () => {
  it.each(EASTER_EGGS)('$name can be found by riding', ({ id, points }) => {
    const sandbox = ROUTES[id]?.();
    expect(ofType('discovered')).toMatchObject([{ eggId: id, points }]);
    expect(sandbox?.summary().found).toEqual([id]);
    expect(sandbox?.summary().points).toBeGreaterThanOrEqual(points);
  });

  it('does not count flying over the moon without a trick', () => {
    const sandbox = startAt(0, -5);
    runUntil(sandbox, () => ofType('landed').length > 0);
    expect(footOf(sandbox).z).toBeGreaterThan(29);
    expect(ofType('discovered')).toEqual([]);
  });
});

describe('Sandbox sessions', () => {
  /** Repeatable random riding with jumps and tricks. */
  function rideRandomly(sandbox: Sandbox, seconds: number): void {
    let state = 7919;
    const random = (): number => {
      state = (state * 48271) % 2147483647;
      return state / 2147483647;
    };
    for (let second = 0; second < seconds; second += 1) {
      const input = { ...GO, steer: Math.round(random() * 2 - 1), brake: random() < 0.15 ? 1 : 0 };
      const presses = random() < 0.5 ? [0, 15] : [];
      for (let step = 0; step < 60; step += 1) {
        run(sandbox, 1 / 60, { ...input, jumpPressed: presses.includes(step) });
      }
    }
  }

  it('is repeatable: the same input gives the same events and score', () => {
    const results = [1, 2].map(() => {
      const sandbox = startAt(0, -45, 0, 24);
      rideRandomly(sandbox, 60);
      return { events, summary: sandbox.summary() };
    });
    expect(results[0]?.summary.points).toBeGreaterThan(100);
    expect(results[1]).toEqual(results[0]);
  });

  it('never pays twice for an object or discovery, and never lowers the score', () => {
    const sandbox = startAt(0, -45, 0, 24);
    let points = 0;
    for (let round = 0; round < 10; round += 1) {
      rideRandomly(sandbox, 30);
      expect(sandbox.summary().points).toBeGreaterThanOrEqual(points);
      points = sandbox.summary().points;
    }
    expect(ofType('crashed').length).toBeGreaterThan(3);
    expect(ofType('trick').length).toBeGreaterThan(10);
    const toppled = ofType('toppled').map(({ objectId }) => objectId);
    expect(new Set(toppled).size).toBe(toppled.length);
    const found = sandbox.summary().found;
    expect(new Set(found).size).toBe(found.length);
    const ids = events.map(({ id }) => id);
    expect(ids).toEqual(ids.map((_, index) => index + 1));
  });

  it('starts from zero, with every object back in place', () => {
    const first = startAt(2.8, -40);
    runUntil(first, () => first.summary().points > 0);
    const second = startAt(2.8, -40);
    expect(second.summary()).toEqual({
      points: 0,
      multiplier: 1,
      comboLeft: 0,
      bestMultiplier: 1,
      tricksLanded: 0,
      found: [],
    });
    expect(propsOf(second).map(({ track }) => track.current.position)).toEqual(
      PROPS.map(({ body }) => body.position),
    );
  });
});
