import { describe, expect, it } from 'vitest';
import { CROWD, SIMULATION } from '../../src/config/gameConfig';
import { createRandom } from '../../src/core/random';
import { Crowd, type CrowdGround } from '../../src/people/crowd';
import type { Outing } from '../../src/people/outing';
import type { Person } from '../../src/people/person';
import { postureOf } from '../../src/people/posture';

const FAMILY: Outing = {
  kind: 'stroll',
  id: 'family',
  way: [
    { x: 0, z: 0 },
    { x: 0, z: 20 },
    { x: 10, z: 20 },
  ],
  speed: 1.2,
  members: [
    { look: 'dad-cap', beside: 0.3, behind: 0 },
    { look: 'kid-cap', beside: -0.3, behind: 1.5 },
  ],
};
const RECESS: Outing = {
  kind: 'recess',
  id: 'kid',
  middle: { x: 100, z: 0 },
  radius: 12,
  looks: ['kid-cap', 'kid-curly', 'kid-stripes'],
};
const RIDER = { x: 0, y: 0, z: 0 };

function createCrowd(outings: readonly Outing[], ground?: CrowdGround, seed = 1): Crowd {
  const { stepSeconds } = SIMULATION;
  return new Crowd({ outings, config: CROWD, random: createRandom(seed), stepSeconds, ground });
}

const spotOf = ({ track }: Person): { x: number; z: number } => track.current.position;

/** Calls `look` after every step. */
function watch(crowd: Crowd, seconds: number, look: (people: readonly Person[]) => void): void {
  for (let step = 0; step < seconds * 60; step += 1) {
    crowd.step(RIDER);
    look(crowd.people);
  }
}

describe('a family on the sidewalk', () => {
  it('walks to both ends of its way, together and without jumps', () => {
    const crowd = createCrowd([FAMILY]);
    const xs: number[] = [];
    const zs: number[] = [];
    watch(crowd, 120, (people) => {
      expect(people.map(({ kind }) => kind)).toEqual(['adult', 'kid']);
      const [dad, kid] = people.map(spotOf);
      if (!dad || !kid) throw new Error('Somebody is missing');
      expect(Math.hypot(dad.x - kid.x, dad.z - kid.z)).toBeLessThan(3.5);
      xs.push(dad.x);
      zs.push(dad.z);
      for (const { track } of people) {
        const [from, to] = [track.previous.position, track.current.position];
        expect(Math.hypot(to.x - from.x, to.z - from.z)).toBeLessThan(0.05);
      }
    });
    expect(Math.min(...zs)).toBeLessThan(3);
    expect(Math.max(...xs)).toBeGreaterThan(7);
    // On the way, give or take their place beside it.
    expect(Math.min(...xs)).toBeGreaterThan(-0.5);
    expect(Math.max(...zs)).toBeLessThan(20.5);
  });

  it('faces where it walks', () => {
    const crowd = createCrowd([{ ...FAMILY, way: FAMILY.way.slice(0, 2) }]);
    let compared = 0;
    watch(crowd, 60, ([dad]) => {
      if (!dad || dad.pace < 1.1) return;
      const north = dad.track.current.position.z - dad.track.previous.position.z;
      const { y, w } = dad.track.current.rotation;
      const facing = Math.cos(2 * Math.atan2(y, w));
      if (Math.abs(facing) > 0.9) {
        expect(Math.sign(facing)).toBe(Math.sign(north));
        compared += 1;
      }
    });
    expect(compared).toBeGreaterThan(1000);
  });

  it('needs a way that is long enough for everybody', () => {
    const way = [
      { x: 0, z: 0 },
      { x: 0, z: 2 },
    ];
    expect(() => createCrowd([{ ...FAMILY, way }])).toThrow('too short');
    expect(() => createCrowd([FAMILY, FAMILY])).toThrow('share an id');
  });
});

describe('kids on the field', () => {
  it('run all over it and take breaks, but never leave it', () => {
    const crowd = createCrowd([RECESS]);
    const reached = new Set<string>();
    let cheers = 0;
    watch(crowd, 120, (people) => {
      expect(people).toHaveLength(3);
      for (const person of people) {
        const { x, z } = spotOf(person);
        expect(Math.hypot(x - 100, z)).toBeLessThanOrEqual(12.01);
        expect(person.pace).toBeLessThanOrEqual(CROWD.runSpeeds[1]);
        reached.add(`${Math.sign(x - 100)} ${Math.sign(z)}`);
        cheers += person.isCheering ? 1 : 0;
      }
    });
    expect(reached.size).toBeGreaterThanOrEqual(4);
    expect(cheers).toBeGreaterThan(100);
  });
});

describe('who is there', () => {
  it('is only whoever is near the rider and on ground that is loaded', () => {
    let isOpen = true;
    const ground: CrowdGround = {
      isLoaded: () => isOpen,
      heightAt: () => {
        if (!isOpen) throw new Error('Not loaded');
        return 7;
      },
    };
    const crowd = createCrowd([FAMILY, RECESS], ground);
    crowd.step(RIDER);
    expect(crowd.people).toHaveLength(5);
    expect(crowd.people.every(({ track }) => track.current.position.y === 7)).toBe(true);
    const before = crowd.people;
    crowd.step(RIDER);
    expect(crowd.people).toBe(before);
    crowd.step({ x: 100 + CROWD.reach, y: 0, z: 0 });
    expect(crowd.people.map(({ id }) => id)).toEqual(['kid-1', 'kid-2', 'kid-3']);
    isOpen = false;
    crowd.step(RIDER);
    expect(crowd.people).toEqual([]);
    isOpen = true;
    crowd.step(RIDER);
    expect(crowd.people).toHaveLength(5);
  });

  it('repeats exactly with the same seed', () => {
    const run = (seed: number): string => {
      const crowd = createCrowd([FAMILY, RECESS], undefined, seed);
      watch(crowd, 20, () => undefined);
      return JSON.stringify(crowd.people);
    };
    expect(run(3)).toBe(run(3));
    expect(run(3)).not.toBe(run(4));
  });
});

describe('posture', () => {
  it('swings the limbs of walkers, holds those who stand still, and lifts those who cheer', () => {
    const crowd = createCrowd([RECESS]);
    let widest = 0;
    let highest = 0;
    let seconds = 0;
    watch(crowd, 60, (people) => {
      seconds += 1 / 60;
      for (const person of people) {
        const posture = postureOf(person, 1, seconds);
        if (person.isCheering) {
          highest = Math.max(highest, posture.lift);
          expect(posture.leftArm).toBeGreaterThan(2);
        } else if (person.pace === 0) {
          expect([posture.lift, posture.leftLeg, posture.leftArm]).toEqual(
            [0, 0, 0].map(() => expect.closeTo(0, 5) as number),
          );
        } else {
          expect(posture.leftLeg).toBeCloseTo(-posture.rightLeg);
          widest = Math.max(widest, Math.abs(posture.leftLeg));
        }
      }
    });
    expect(widest).toBeGreaterThan(0.6);
    expect(highest).toBeGreaterThan(0.25);
  });
});
