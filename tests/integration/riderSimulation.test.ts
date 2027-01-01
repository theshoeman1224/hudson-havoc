import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BOOST, HANDLING, RIDER, SIMULATION } from '../../src/config/gameConfig';
import { jumpHeight, SCOOTERS } from '../../src/config/scooters';
import type { GameEvent } from '../../src/core/gameEvent';
import type { Vec3 } from '../../src/core/pose';
import { NEUTRAL_INPUT, type InputSnapshot } from '../../src/input/inputSnapshot';
import type { BodyDescriptor } from '../../src/physics/physicsWorld';
import { RiderSimulation } from '../../src/player/riderSimulation';
import type { RidePose } from '../../src/player/safePoseHistory';
import { BLOCK_SIZE, createProps, createStaticObjects, SPAWN } from '../../src/world/testBlock';
import { createPhysicsHarness, type PhysicsHarness } from './physicsHarness';

const GO: InputSnapshot = { ...NEUTRAL_INPUT, throttle: 1 };
const BRAKE: InputSnapshot = { ...NEUTRAL_INPUT, brake: 1 };
const JUMP: InputSnapshot = { ...NEUTRAL_INPUT, jumpPressed: true };
const FLOOR: BodyDescriptor = {
  shape: { kind: 'box', size: { x: 200, y: 1, z: 200 } },
  mass: null,
  position: { x: 0, y: -0.5, z: 0 },
};

let harness: PhysicsHarness;
let events: GameEvent[];

beforeEach(async () => {
  harness = await createPhysicsHarness();
  events = [];
});

afterEach(() => {
  harness.dispose();
});

function wallAt(z: number): BodyDescriptor {
  return {
    shape: { kind: 'box', size: { x: 40, y: 4, z: 1 } },
    mass: null,
    position: { x: 0, y: 2, z },
  };
}

function createRider(
  bodies: readonly BodyDescriptor[],
  spawn: RidePose = { foot: { x: 0, y: 0, z: 0 }, heading: 0 },
): RiderSimulation {
  bodies.forEach((body) => harness.world.createBody(body));
  return new RiderSimulation({
    physics: harness.world,
    handling: HANDLING,
    config: RIDER,
    spawn,
    stepSeconds: SIMULATION.stepSeconds,
  });
}

function run(rider: RiderSimulation, seconds: number, input = NEUTRAL_INPUT): void {
  for (let step = 0; step < Math.round(seconds * 60); step += 1) {
    events.push(...rider.step(input));
    harness.world.step(SIMULATION.stepSeconds);
  }
}

/** Runs until `done`, failing instead of hanging if that never happens. */
function runUntil(rider: RiderSimulation, done: () => boolean, input = NEUTRAL_INPUT): void {
  for (let step = 0; step < 60 * 30; step += 1) {
    if (done()) return;
    run(rider, 1 / 60, input);
  }
  throw new Error('Condition not reached within 30 simulated seconds');
}

function footOf(rider: RiderSimulation): Vec3 {
  const foot = { x: 0, y: 0, z: 0 };
  rider.readFoot(foot);
  return foot;
}

const typesOf = (list: readonly GameEvent[]): string[] => list.map(({ type }) => type);

describe('scooter tuning on flat ground', () => {
  it.each([
    ['classic', 9, 14, 1, 2.25],
    ['hornet', 15, 12, 1.4, 1.96],
    ['redline', 7, 20, 0.8, 1.69],
    ['moonshot', 8, 13, 1.1, 4.84],
    ['quackzilla', 27, 150 / 3.6, 1.5, 5],
  ] as const)('%s delivers the four advertised stats', (id, acceleration, top, turn, height) => {
    const rider = createRider([FLOOR]);
    const { handling } = SCOOTERS[id];
    rider.setHandling(handling);
    run(rider, 0.5);
    run(rider, 1 / 60, JUMP);
    let apex = 0;
    for (let step = 0; step < 130; step++) {
      run(rider, 1 / 60);
      apex = Math.max(apex, footOf(rider).y);
    }
    expect(typesOf(events)).toEqual(['jumped', 'landed']);
    expect(apex).toBeCloseTo(jumpHeight(handling), 1);
    expect(jumpHeight(handling)).toBeCloseTo(height, 2);
    run(rider, 0.5, GO);
    expect(rider.speed).toBeCloseTo(acceleration * 0.5, 1);
    run(rider, 2.5, GO);
    expect(rider.speed).toBeCloseTo(top, 1);
    run(rider, 0.1, { ...GO, steer: 1 });
    expect(rider.heading).toBeCloseTo(0.1 * HANDLING.turnRateFast * turn, 3);
  });

  it('keeps a jump in progress when switching back from Quackzilla', () => {
    const rider = createRider([FLOOR]);
    rider.setHandling(SCOOTERS.quackzilla.handling);
    run(rider, 0.5, GO);
    run(rider, 1 / 60, JUMP);
    run(rider, 0.2);
    const before = footOf(rider);
    rider.setHandling(HANDLING);
    expect(footOf(rider)).toEqual(before);
    run(rider, 0.53);
    expect(footOf(rider).y).toBeCloseTo(5, 1);
    run(rider, 1.5);
    expect(typesOf(events)).toEqual(['jumped', 'landed']);
  });
});

describe('a boost', () => {
  const TOP = HANDLING.maxSpeed;

  it('pushes beyond top speed for 5 s without throttle, and then wears off slowly', () => {
    const rider = createRider([
      { ...FLOOR, shape: { kind: 'box', size: { x: 20, y: 1, z: 900 } } },
    ]);
    run(rider, 0.5);
    rider.boost();
    run(rider, 2);
    expect(rider.speed).toBeCloseTo(TOP * (1 + BOOST.extraShare), 1);
    run(rider, 2.9);
    expect(rider.speed).toBeCloseTo(TOP * (1 + BOOST.extraShare), 1);
    // From here on the rider has to hold the throttle.
    run(rider, 2.6, GO);
    expect(rider.speed).toBeGreaterThan(TOP * 1.2);
    expect(rider.speed).toBeLessThan(TOP * 1.4);
    run(rider, 3, GO);
    expect(rider.speed).toBeCloseTo(TOP, 1);
    expect(events).toEqual([]);
  });

  it('obeys the brake', () => {
    const rider = createRider([FLOOR]);
    run(rider, 0.5);
    rider.boost();
    run(rider, 1);
    run(rider, 1.2, BRAKE);
    expect(rider.speed).toBeLessThan(1);
  });

  it('ends in a crash, even for a boosted Quackzilla, which goes through no wall', () => {
    for (const handling of [HANDLING, SCOOTERS.quackzilla.handling]) {
      harness.replaceWorld();
      events = [];
      const rider = createRider([FLOOR, wallAt(90)]);
      rider.setHandling(handling);
      run(rider, 0.5);
      rider.boost();
      runUntil(rider, () => rider.mode === 'crashed');
      expect(rider.isBoosted).toBe(false);
      runUntil(rider, () => rider.mode === 'riding');
      expect(footOf(rider).z).toBeLessThan(90);
      run(rider, 1);
      expect(rider.speed).toBeCloseTo(0, 1);
    }
  });
});

describe('RiderSimulation riding', () => {
  it('accelerates to top speed, brakes to a stop and then reverses', () => {
    const rider = createRider([FLOOR]);
    run(rider, 3, GO);
    expect(rider.speed).toBeCloseTo(HANDLING.maxSpeed, 0);
    expect(footOf(rider).z).toBeGreaterThan(20);
    run(rider, 0.75, BRAKE);
    expect(Math.abs(rider.speed)).toBeLessThan(1);
    run(rider, 1, BRAKE);
    expect(rider.speed).toBeCloseTo(-HANDLING.maxReverseSpeed, 0);
    expect(events).toEqual([]);
  });

  it('covers exactly the distance that the shown speed promises', () => {
    const rider = createRider([FLOOR]);
    run(rider, 3, GO);
    const from = footOf(rider).z;
    run(rider, 4, GO);
    const metersPerSecond = (footOf(rider).z - from) / 4;
    expect(metersPerSecond).toBeCloseTo(rider.speed, 2);
    // 50 km/h. One unit is one meter, as on the map; see hudsonMap.test.ts for the scale of the town.
    expect(metersPerSecond * 3.6).toBeCloseTo(50.4, 1);
  });

  it('turns right towards +X when steering right', () => {
    const rider = createRider([FLOOR]);
    run(rider, 1.5, { ...GO, steer: 1 });
    expect(rider.heading).toBeGreaterThan(1);
    expect(footOf(rider).x).toBeGreaterThan(2);
  });

  it('jumps once per press and reports the landing', () => {
    const rider = createRider([FLOOR]);
    run(rider, 0.5);
    run(rider, 1 / 60, JUMP);
    run(rider, 0.4);
    expect(footOf(rider).y).toBeGreaterThan(1.5);
    expect(rider.grounded).toBe(false);
    run(rider, 1.5);
    expect(rider.grounded).toBe(true);
    expect(typesOf(events)).toEqual(['jumped', 'landed']);
  });

  it('buffers a jump pressed just before landing', () => {
    const rider = createRider([FLOOR]);
    run(rider, 0.5);
    run(rider, 1 / 60, JUMP);
    runUntil(rider, () => footOf(rider).y >= 0.7);
    runUntil(rider, () => footOf(rider).y <= 0.5);
    run(rider, 1 / 60, JUMP);
    run(rider, 0.3);
    expect(typesOf(events)).toEqual(['jumped', 'landed', 'jumped']);
  });

  it('does a trick, not a second jump, when jump is pressed in mid-air', () => {
    const rider = createRider([FLOOR]);
    run(rider, 0.5);
    run(rider, 1 / 60, JUMP);
    run(rider, 0.3);
    const rising = footOf(rider).y;
    run(rider, 1 / 60, JUMP);
    expect(rider.trick).toMatchObject({ id: 'tailwhip' });
    run(rider, 1.5);
    expect(rising).toBeGreaterThan(1);
    expect(typesOf(events)).toEqual(['jumped', 'trick', 'landed']);
    expect(events[2]).toMatchObject({ tricks: ['tailwhip'] });
  });

  it('stays parked on a slope without input', () => {
    const slope: BodyDescriptor = {
      shape: { kind: 'box', size: { x: 20, y: 1, z: 40 } },
      mass: null,
      position: { x: 0, y: -0.5, z: 0 },
      rotation: { x: Math.sin(-0.1), y: 0, z: 0, w: Math.cos(-0.1) },
    };
    const rider = createRider([slope]);
    run(rider, 1);
    const before = footOf(rider);
    run(rider, 4);
    expect(Math.abs(footOf(rider).z - before.z)).toBeLessThan(0.3);
  });
});

describe('RiderSimulation tricks', () => {
  /** Jumps, waits, presses jump again with `input` held, and rides on until it is over. */
  function trickAfter(seconds: number, input: Partial<InputSnapshot> = {}): RiderSimulation {
    const rider = createRider([FLOOR]);
    run(rider, 0.5);
    run(rider, 1 / 60, JUMP);
    run(rider, seconds);
    run(rider, 1 / 60, { ...JUMP, ...input });
    run(rider, 1.2);
    return rider;
  }

  it.each([
    ['tailwhip', {}],
    ['spin', { steer: 1 }],
    ['spin', { steer: -1 }],
    ['backflip', { brake: 1 }],
    ['frontflip', { throttle: 1 }],
  ] as const)('lands a %s from a plain jump (%o)', (trick, input) => {
    trickAfter(0.15, input);
    expect(events).toMatchObject([
      { type: 'jumped' },
      { type: 'trick', trick },
      { type: 'landed', tricks: [trick] },
    ]);
  });

  it('crashes when the wheels touch down in the middle of a trick', () => {
    const rider = trickAfter(0.6, { brake: 1 });
    expect(events).toMatchObject([
      { type: 'jumped' },
      { type: 'trick' },
      { type: 'crashed', cause: 'bailed' },
    ]);
    expect(rider.trick).toBeUndefined();
    run(rider, 2);
    expect(rider.mode).toBe('riding');
  });

  it('does not punish pressing jump a little too early for the next jump', () => {
    trickAfter(0.8);
    expect(typesOf(events)).not.toContain('trick');
    expect(typesOf(events)).not.toContain('crashed');
  });

  it('counts several tricks in one long flight', () => {
    const rider = createRider([FLOOR], { foot: { x: 0, y: 25, z: 0 }, heading: 0 });
    run(rider, 0.2);
    for (let count = 0; count < 2; count += 1) {
      run(rider, 1 / 60, { ...JUMP, steer: 1 - count });
      run(rider, 0.65);
    }
    run(rider, 1.5);
    expect(events.at(-1)).toMatchObject({ type: 'landed', tricks: ['spin', 'tailwhip'] });
  });

  it('is launched only from the ground, and can do tricks on the way', () => {
    const rider = createRider([FLOOR]);
    expect(rider.launch(16)).toBe(false);
    run(rider, 1, GO);
    expect(rider.launch(16)).toBe(true);
    expect(rider.launch(16)).toBe(false);
    run(rider, 0.6, GO);
    expect(footOf(rider).y).toBeGreaterThan(4);
    run(rider, 1 / 60, JUMP);
    run(rider, 1.5);
    expect(events).toMatchObject([{ type: 'trick' }, { type: 'landed', tricks: ['tailwhip'] }]);
  });
});

describe('RiderSimulation crashes', () => {
  it('goes riding, crashed, recovering, riding after hitting a wall', () => {
    const rider = createRider([FLOOR, wallAt(20)]);
    const modes: string[] = [];
    for (let step = 0; step < 360; step += 1) {
      run(rider, 1 / 60, modes.includes('crashed') ? NEUTRAL_INPUT : GO);
      if (modes.at(-1) !== rider.mode) modes.push(rider.mode);
    }
    expect(modes).toEqual(['riding', 'crashed', 'recovering', 'riding']);
    expect(typesOf(events)).toEqual(['crashed', 'recovered']);
    expect(events[0]).toMatchObject({ cause: 'impact' });
    // Recovered on the ground, clear of the wall, and rideable.
    const foot = footOf(rider);
    expect(foot.y).toBeCloseTo(0, 1);
    expect(foot.z).toBeLessThan(20 - RIDER.recoveryClearance);
    run(rider, 0.5, GO);
    expect(rider.speed).toBeGreaterThan(3);
  });

  it('only bumps when touching a wall slowly', () => {
    const rider = createRider([FLOOR, wallAt(2)]);
    run(rider, 3, GO);
    expect(rider.mode).toBe('riding');
    expect(events).toMatchObject([{ type: 'bumped', into: 'wall' }]);
  });

  it('does not crash when landing from a high drop', () => {
    const rider = createRider([FLOOR], { foot: { x: 0, y: 12, z: 0 }, heading: 0 });
    run(rider, 3, GO);
    expect(typesOf(events)).toEqual(['landed']);
  });

  it('returns to safety after falling out of the world', () => {
    const island = { ...FLOOR, shape: { kind: 'box', size: { x: 20, y: 1, z: 20 } } } as const;
    const rider = createRider([island]);
    run(rider, 3, GO);
    run(rider, 4);
    expect(events).toMatchObject([{ type: 'crashed', cause: 'fell' }, { type: 'recovered' }]);
    expect(footOf(rider).y).toBeCloseTo(0, 1);
  });

  it('avoids recovery poses that have since been blocked', () => {
    const rider = createRider([FLOOR, wallAt(20)]);
    runUntil(rider, () => rider.mode !== 'riding', GO);
    // Bury the whole approach, leaving only the area behind the spawn point.
    harness.world.createBody({
      shape: { kind: 'box', size: { x: 40, y: 4, z: 20 } },
      mass: null,
      position: { x: 0, y: 2, z: 11 },
    });
    run(rider, 3);
    expect(rider.mode).toBe('riding');
    expect(footOf(rider).z).toBeLessThan(1);
    expect(footOf(rider).y).toBeCloseTo(0, 1);
  });

  it('releases tumbling bodies after each recovery and on disposal', () => {
    const rider = createRider([FLOOR, wallAt(20)]);
    const before = harness.world.nativeObjectCounts();
    runUntil(rider, () => rider.mode !== 'riding', GO);
    expect(harness.world.nativeObjectCounts().bodies).toBe(before.bodies + 1);
    run(rider, 3);
    expect(harness.world.nativeObjectCounts()).toEqual(before);
    rider.dispose();
    expect(harness.world.nativeObjectCounts().bodies).toBe(before.bodies - 1);
  });

  it('gives every event a unique, increasing id', () => {
    const rider = createRider([FLOOR, wallAt(20)]);
    run(rider, 20, GO);
    const ids = events.map(({ id }) => id);
    expect(ids.length).toBeGreaterThan(3);
    expect(ids).toEqual(ids.map((_, index) => index + 1));
  });
});

describe('RiderSimulation bumps', () => {
  const crate: BodyDescriptor = {
    shape: { kind: 'box', size: { x: 0.8, y: 0.8, z: 0.8 } },
    mass: 4,
    position: { x: 0, y: 0.4, z: 12 },
  };

  it('reports riding into a loose object, harder at higher speed', () => {
    const hit = (z: number): number => {
      events = [];
      const world = harness.replaceWorld();
      const rider = createRider([FLOOR, { ...crate, position: { ...crate.position, z } }]);
      runUntil(rider, () => events.some(({ type }) => type === 'bumped'), GO);
      expect(rider.mode).toBe('riding');
      world.dispose();
      const [first] = events.filter((event) => event.type === 'bumped');
      expect(first?.into).toBe('prop');
      return first?.impulse ?? 0;
    };
    expect(hit(12)).toBeGreaterThan(hit(1.5));
  });

  it('reports a slow wall hit as a bump and a fast one only as a crash', () => {
    const rider = createRider([FLOOR, wallAt(2)]);
    runUntil(rider, () => events.length > 0, GO);
    expect(events).toMatchObject([{ type: 'bumped', into: 'wall' }]);

    events = [];
    harness.replaceWorld();
    const fast = createRider([FLOOR, wallAt(25)]);
    runUntil(fast, () => fast.mode === 'riding' && events.length > 1, GO);
    expect(typesOf(events)).toEqual(['crashed', 'recovered']);
  });

  it('does not report ground, ramps or landings as bumps', () => {
    const rider = createRider(
      createStaticObjects().map(({ body }) => body),
      SPAWN,
    );
    runUntil(rider, () => footOf(rider).z > 5, GO);
    expect(typesOf(events)).toContain('landed');
    expect(typesOf(events)).not.toContain('bumped');
  });
});

describe('RiderSimulation on the test block', () => {
  const bodies = (): BodyDescriptor[] =>
    [...createStaticObjects(), ...createProps(24)].map(({ body }) => body);

  it('flies off the first ramp and lands without crashing', () => {
    const rider = createRider(bodies(), SPAWN);
    let peak = 0;
    for (let step = 0; step < 300; step += 1) {
      run(rider, 1 / 60, GO);
      peak = Math.max(peak, footOf(rider).y);
    }
    expect(peak).toBeGreaterThan(2);
    expect(typesOf(events)[0]).toBe('landed');
  });

  it('climbs the hill, crosses the top and rides down', () => {
    const rider = createRider(bodies(), { foot: { x: -28, y: 0, z: -45 }, heading: 0 });
    let peak = 0;
    const crossed = (): boolean => {
      const { y, z } = footOf(rider);
      peak = Math.max(peak, y);
      return z >= 28;
    };
    runUntil(rider, crossed, { ...GO, throttle: 0.6 });
    expect(events.filter(({ type }) => type === 'crashed')).toEqual([]);
    expect(peak).toBeCloseTo(20 * Math.sin((11 * Math.PI) / 180), 0);
  });

  // The M1 exit gate: ride, steer, jump, land, collide and recover repeatedly without sticking.
  it.each([1, 2, 3, 4])('survives five minutes of random riding (seed %i)', (seed) => {
    let state = seed * 7919;
    const random = (): number => {
      state = (state * 48271) % 2147483647;
      return state / 2147483647;
    };
    const rider = createRider(bodies(), SPAWN);
    let input = GO;
    let farthest = 0;
    let anchor = footOf(rider);
    for (let second = 0; second < 300; second += 1) {
      const steer = Math.round(random() * 2 - 1);
      input = { ...input, steer, throttle: random() < 0.85 ? 1 : 0, brake: random() < 0.1 ? 1 : 0 };
      run(rider, 1 / 60, { ...input, jumpPressed: random() < 0.3 });
      run(rider, 59 / 60, input);
      const foot = footOf(rider);
      expect(foot.y).toBeGreaterThan(-1);
      expect(Math.abs(foot.x)).toBeLessThan(BLOCK_SIZE / 2);
      expect(Math.abs(foot.z)).toBeLessThan(BLOCK_SIZE / 2);
      farthest = Math.max(farthest, Math.hypot(foot.x - anchor.x, foot.z - anchor.z));
      if (second % 30 === 29) {
        // In every half minute the rider must have been able to get somewhere.
        expect(farthest).toBeGreaterThan(5);
        farthest = 0;
        anchor = foot;
      }
    }
    const count = (type: GameEvent['type']): number =>
      events.filter((event) => event.type === type).length;
    expect(count('crashed')).toBeGreaterThan(3);
    expect(count('landed')).toBeGreaterThan(10);
    expect(count('crashed') - count('recovered')).toBeLessThanOrEqual(1);
    expect(events.filter((event) => event.type === 'crashed' && event.cause === 'fell')).toEqual(
      [],
    );
  });
});
