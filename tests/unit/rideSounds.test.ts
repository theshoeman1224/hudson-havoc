import { beforeEach, describe, expect, it } from 'vitest';
import { RideSounds, type RideSoundState, type SoundOutput } from '../../src/audio/rideSounds';
import { HANDLING, RIDE_SOUNDS } from '../../src/config/gameConfig';
import type { GameEvent, TrickId } from '../../src/core/gameEvent';
import { PICKUP_KINDS } from '../../src/pickups/pickup';
import { VEHICLE_KINDS } from '../../src/traffic/vehicles';
import { surfaceAt } from '../../src/world/testBlock';

const RIDING: RideSoundState = {
  mode: 'riding',
  grounded: true,
  speed: 7,
  maxSpeed: HANDLING.maxSpeed,
  surface: 'road',
};

let played: { name: string; strength: number }[];
let ride: { motor: number; rolling: number; surface: string; motorVolume: number } | undefined;
let sounds: RideSounds;

beforeEach(() => {
  played = [];
  ride = undefined;
  const output: SoundOutput = {
    play: (name, strength = 1) => {
      played.push({ name, strength });
    },
    setRide: (motor, rolling, surface, motorVolume) => {
      ride = { motor, rolling, surface, motorVolume };
    },
    stopRide: () => {
      ride = undefined;
    },
  };
  sounds = new RideSounds(output, RIDE_SOUNDS);
});

const names = (): string[] => played.map(({ name }) => name);
const bump = (step: number, into: 'prop' | 'wall' = 'prop', impulse = 20): GameEvent => ({
  id: step,
  step,
  type: 'bumped',
  into,
  impulse,
});
const landing = (airSeconds: number, tricks: readonly TrickId[] = []): GameEvent => ({
  id: 1,
  step: 1,
  type: 'landed',
  airSeconds,
  tricks,
});

describe('RideSounds', () => {
  it('follows speed in both directions and never exceeds full pace', () => {
    sounds.update(RIDING);
    expect(ride).toEqual({ motor: 0.5, rolling: 0.5, surface: 'road', motorVolume: 1 });
    sounds.update({ ...RIDING, speed: -HANDLING.maxReverseSpeed, surface: 'grass' });
    expect(ride?.motor).toBeCloseTo(HANDLING.maxReverseSpeed / HANDLING.maxSpeed);
    expect(ride?.surface).toBe('grass');
    sounds.update({ ...RIDING, speed: 99 });
    expect(ride).toMatchObject({ motor: 1, rolling: 1 });
  });

  it('turns the motor down at top speed until the scooter accelerates again', () => {
    const volumeAt = (share: number): number | undefined => {
      sounds.update({ ...RIDING, speed: HANDLING.maxSpeed * share });
      return ride?.motorVolume;
    };
    expect([0, 0.5, 0.95].map(volumeAt)).toEqual([1, 1, 1]);
    const { cruiseVolume } = RIDE_SOUNDS;
    // Reaching top speed, keeping it, and coasting down.
    expect([1, 1, 0.9, 0.5].map(volumeAt)).toEqual(Array(4).fill(cruiseVolume));
    expect(volumeAt(0.6)).toBe(1);
    expect(volumeAt(1)).toBe(cruiseVolume);
    sounds.end();
    expect(volumeAt(0.5)).toBe(1);
  });

  it('uses the chosen scooter’s top speed for motor and rolling sounds', () => {
    sounds.update({ ...RIDING, speed: 14, maxSpeed: 28 });
    expect(ride).toMatchObject({ motor: 0.5, rolling: 0.5, motorVolume: 1 });
    sounds.update({ ...RIDING, speed: 28, maxSpeed: 28 });
    expect(ride).toMatchObject({ motor: 1, rolling: 1, motorVolume: RIDE_SOUNDS.cruiseVolume });
  });

  it('revs up without road noise in the air', () => {
    sounds.update({ ...RIDING, grounded: false });
    expect(ride?.motor).toBeGreaterThan(0.5);
    expect(ride?.rolling).toBe(0);
  });

  it('rewards a landed trick with its own sound, instead of the squish', () => {
    sounds.handleEvent({ id: 1, step: 1, type: 'trick', trick: 'spin' });
    sounds.handleEvent(landing(2, ['spin']));
    expect(names()).toEqual(['trick', 'landing', 'success']);
  });

  it('announces gadgets and discoveries, but not every falling object', () => {
    sounds.handleEvent({ id: 1, step: 1, type: 'launched', objectId: 'toaster-1' });
    sounds.handleEvent({ id: 2, step: 2, type: 'toppled', objectId: 'pin-1' });
    sounds.handleEvent({ id: 3, step: 3, type: 'discovered', eggId: 'egg', points: 250 });
    expect(names()).toEqual(['launch', 'discovery']);
  });

  it('plays the crash, then the recovery exactly once, with the motor off', () => {
    sounds.handleEvent({ id: 1, step: 1, type: 'crashed', cause: 'impact', impactSpeed: 9 });
    for (const mode of ['crashed', 'crashed', 'recovering', 'recovering'] as const) {
      sounds.update({ ...RIDING, mode, grounded: false });
      expect(ride).toMatchObject({ motor: 0, rolling: 0 });
    }
    sounds.handleEvent({ id: 2, step: 9, type: 'recovered' });
    sounds.update(RIDING);
    expect(names()).toEqual(['crash', 'recovery']);
  });

  it('lands louder after longer flights and squishes only after big ones', () => {
    sounds.handleEvent(landing(0.3));
    sounds.handleEvent(landing(1));
    expect(names()).toEqual(['landing', 'landing']);
    expect(played[0]?.strength).toBeLessThan(played[1]?.strength ?? 0);
    sounds.handleEvent(landing(2));
    expect(names().slice(2)).toEqual(['landing', 'squish']);
  });

  it('squishes against walls and hits heavy things louder', () => {
    sounds.handleEvent(bump(10, 'wall', 200));
    sounds.handleEvent(bump(100, 'prop', 3));
    sounds.handleEvent(bump(200, 'prop', 500));
    expect(names()).toEqual(['squish', 'bump', 'bump']);
    expect(played[1]?.strength).toBeLessThan(played[2]?.strength ?? 0);
    expect(played[2]?.strength).toBe(1);
  });

  it('is silent while paused and starts fresh in a new session', () => {
    sounds.update({ ...RIDING, mode: 'crashed' });
    sounds.end();
    expect(ride).toBeUndefined();
    sounds.update({ ...RIDING, mode: 'recovering' });
    expect(names()).toEqual([]);
    sounds.pause();
    expect(ride).toBeUndefined();
  });
});

describe('surfaceAt', () => {
  it('tells roads and raised surfaces from the lawn', () => {
    expect(surfaceAt({ x: 0, y: 0, z: -45 })).toBe('road');
    expect(surfaceAt({ x: 30, y: 0, z: 48 })).toBe('road');
    expect(surfaceAt({ x: 15, y: 0, z: -20 })).toBe('grass');
    expect(surfaceAt({ x: -28, y: 3, z: -10 })).toBe('road');
  });

  it('gives every kind of vehicle its own horn, quieter from afar', () => {
    VEHICLE_KINDS.forEach((vehicle, index) => {
      const at = { id: index, step: index, type: 'honked', vehicleId: 1, vehicle } as const;
      sounds.handleEvent({ ...at, distance: 5 });
      sounds.handleEvent({ ...at, distance: 30 });
    });
    const horns = names();
    expect(new Set(horns).size).toBe(VEHICLE_KINDS.length);
    expect(horns.every((name) => name.endsWith('horn'))).toBe(true);
  });

  it('gives every object to pick up its own sound', () => {
    PICKUP_KINDS.forEach((pickup, id) => {
      sounds.handleEvent({ id, step: id, type: 'collected', pickupId: 'any', pickup });
    });
    expect(new Set(names()).size).toBe(PICKUP_KINDS.length);
  });

  it('plays one spring for everybody who is hit at the same time, and none for their remark', () => {
    const bonk = (id: number, step: number): GameEvent => ({
      id,
      step,
      type: 'bonked',
      personId: `kid-${id}`,
      person: 'kid',
    });
    sounds.handleEvent(bonk(1, 5));
    sounds.handleEvent(bonk(2, 5));
    sounds.handleEvent({
      id: 3,
      step: 5,
      type: 'spoke',
      speakerId: 'kid-1',
      name: 'Kid',
      text: 'Hey!',
      wasHit: true,
    });
    sounds.handleEvent(bonk(4, 6));
    expect(names()).toEqual(['boing', 'boing']);
  });

  it('plays one sound for everybody who talks at the same time', () => {
    const remark = (id: number, step: number, wasHit: boolean): GameEvent => ({
      id,
      step,
      type: 'spoke',
      speakerId: 'somebody',
      name: 'Somebody',
      text: 'Hey!',
      wasHit,
    });
    sounds.handleEvent(remark(1, 5, false));
    sounds.handleEvent(remark(2, 5, false));
    sounds.handleEvent(remark(3, 9, true));
    sounds.handleEvent(remark(4, 9, true));
    expect(names()).toEqual(['chatter', 'launch']);
  });
});
