import { beforeEach, describe, expect, it } from 'vitest';
import { RideSounds, type RideSoundState, type SoundOutput } from '../../src/audio/rideSounds';
import { HANDLING, RIDE_SOUNDS } from '../../src/config/gameConfig';
import type { GameEvent } from '../../src/core/gameEvent';
import { surfaceAt } from '../../src/world/testBlock';

const RIDING: RideSoundState = { mode: 'riding', grounded: true, speed: 7, surface: 'road' };

let played: { name: string; strength: number }[];
let ride: { motor: number; rolling: number; surface: string } | undefined;
let sounds: RideSounds;

beforeEach(() => {
  played = [];
  ride = undefined;
  const output: SoundOutput = {
    play: (name, strength = 1) => {
      played.push({ name, strength });
    },
    setRide: (motor, rolling, surface) => {
      ride = { motor, rolling, surface };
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
const landing = (airSeconds: number): GameEvent => ({ id: 1, step: 1, type: 'landed', airSeconds });

describe('RideSounds', () => {
  it('follows speed in both directions and never exceeds full pace', () => {
    sounds.update(RIDING);
    expect(ride).toEqual({ motor: 0.5, rolling: 0.5, surface: 'road' });
    sounds.update({ ...RIDING, speed: -HANDLING.maxReverseSpeed, surface: 'grass' });
    expect(ride?.motor).toBeCloseTo(HANDLING.maxReverseSpeed / HANDLING.maxSpeed);
    expect(ride?.surface).toBe('grass');
    sounds.update({ ...RIDING, speed: 99 });
    expect(ride).toMatchObject({ motor: 1, rolling: 1 });
  });

  it('revs up without road noise in the air', () => {
    sounds.update({ ...RIDING, grounded: false });
    expect(ride?.motor).toBeGreaterThan(0.5);
    expect(ride?.rolling).toBe(0);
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
});
