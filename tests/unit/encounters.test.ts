import { describe, expect, it } from 'vitest';
import { ENCOUNTERS } from '../../src/config/gameConfig';
import { Encounters, type Remark } from '../../src/game/encounters';
import type { Encounter } from '../../src/world/encounter';
import { DOG_PARTS, LADY_PARTS, LAWN_ENCOUNTER } from '../../src/world/neighbors';

const MEETING: Encounter = {
  id: 'pair',
  nearDistance: 10,
  hitDistance: 1,
  cast: [
    { landmarkId: 'a', name: 'A', near: ['hello', 'again'], hit: ['ouch'] },
    { landmarkId: 'b', name: 'B', near: [], hit: ['woof'] },
  ],
};
const AREA = {
  landmarks: [
    { id: 'a', at: { x: 0, y: 5, z: 0 }, parts: [] },
    { id: 'b', at: { x: 2, y: 5, z: 0 }, parts: [] },
    { id: 'tree', at: { x: 40, y: 5, z: 0 }, parts: [] },
  ],
  encounters: [MEETING],
};

/** Stays at one place for some steps and returns what was said. */
function stay(
  encounters: Encounters,
  steps: number,
  { x, y = 5, speed = 0 }: { x: number; y?: number; speed?: number },
): Remark[] {
  return Array.from({ length: steps }, () =>
    encounters.step({ foot: { x, y, z: 0 }, speed }, [AREA]),
  ).flat();
}
const textsOf = (remarks: readonly Remark[]): string[] => remarks.map(({ text }) => text);

describe('Encounters', () => {
  it('talks only to riders nearby, with pauses and new texts', () => {
    const encounters = new Encounters(ENCOUNTERS);
    expect(stay(encounters, 1000, { x: 39 })).toEqual([]);
    expect(textsOf(stay(encounters, ENCOUNTERS.talkSteps, { x: 9 }))).toEqual(['hello']);
    expect(textsOf(stay(encounters, ENCOUNTERS.talkSteps, { x: 9 }))).toEqual(['again']);
    expect(textsOf(stay(encounters, ENCOUNTERS.talkSteps, { x: 9 }))).toEqual(['hello']);
  });

  it('does not start over when the rider leaves and returns quickly', () => {
    const encounters = new Encounters(ENCOUNTERS);
    stay(encounters, 1, { x: 9 });
    stay(encounters, 10, { x: 30 });
    expect(stay(encounters, 10, { x: 9 })).toEqual([]);
  });

  it('notices a hit on anyone at once, and everybody complains once per flight', () => {
    const encounters = new Encounters(ENCOUNTERS);
    stay(encounters, 1, { x: 9 });
    const remarks = stay(encounters, ENCOUNTERS.flightSteps, { x: 2.5, speed: -3 });
    expect(textsOf(remarks)).toEqual(['ouch', 'woof']);
    expect(remarks.every(({ wasHit }) => wasHit)).toBe(true);
    expect(textsOf(stay(encounters, 1, { x: 2.5, speed: 3 }))).toEqual(['ouch', 'woof']);
  });

  it('does not count standing beside them, or jumping over them, as a hit', () => {
    const encounters = new Encounters(ENCOUNTERS);
    expect(stay(encounters, 50, { x: 0.5 }).some(({ wasHit }) => wasHit)).toBe(false);
    expect(stay(encounters, 50, { x: 0.5, y: 7, speed: 14 })).toEqual([]);
  });
});

describe('the visitors on the lawn', () => {
  it('have plenty to say, in texts short enough to read while riding', () => {
    for (const { near, hit } of LAWN_ENCOUNTER.cast) {
      for (const texts of [near, hit]) {
        expect(new Set(texts).size).toBe(texts.length);
        expect(texts.length).toBeGreaterThanOrEqual(5);
        for (const text of texts) expect(text.length, text).toBeLessThanOrEqual(70);
      }
    }
  });

  it('stand on the ground, and the lady is small and stooped', () => {
    for (const parts of [LADY_PARTS, DOG_PARTS]) {
      const lowest = Math.min(...parts.map(({ at, size }) => at.y - size.y / 2));
      expect(lowest).toBeGreaterThan(-0.05);
      expect(lowest).toBeLessThan(0.05);
    }
    const top = Math.max(...LADY_PARTS.map(({ at, size }) => at.y + size.y / 2));
    expect(top).toBeLessThan(1.4);
    // Everything at the height of her head is in front of the middle of her feet.
    const head = LADY_PARTS.filter(({ at }) => at.y > 1);
    expect(head.length).toBeGreaterThan(0);
    for (const { at } of head) expect(at.z).toBeGreaterThan(0.05);
  });
});
