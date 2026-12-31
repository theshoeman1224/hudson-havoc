import { describe, expect, it } from 'vitest';
import type { GameEvent } from '../../src/core/gameEvent';
import type { Region } from '../../src/core/region';
import { assertValidEggs, type EasterEgg, type EggTrigger } from '../../src/easter-eggs/easterEgg';
import { EggHunt, type HunterState } from '../../src/easter-eggs/eggHunt';

const REGION: Region = { base: { x: 10, y: 0, z: 0 }, radius: 2, height: 5 };
const KNOWN = { objectIds: new Set(['pin-1', 'pin-2']), landmarkIds: new Set(['duck']) };

const egg = (trigger: EggTrigger, more: Partial<EasterEgg> = {}): EasterEgg => ({
  id: 'egg',
  name: 'Egg',
  hint: 'Look',
  points: 250,
  trigger,
  ...more,
});
const at = (x: number, state: Partial<HunterState> = {}): HunterState => ({
  foot: { x, y: 1, z: 0 },
  riding: true,
  grounded: true,
  ...state,
});
const topple = (objectId: string): GameEvent => ({ id: 1, step: 1, type: 'toppled', objectId });
const land = (hasTrick: boolean): GameEvent => ({
  id: 1,
  step: 1,
  type: 'landed',
  airSeconds: 1,
  tricks: hasTrick ? ['spin'] : [],
});
const CRASH: GameEvent = { id: 1, step: 1, type: 'crashed', cause: 'bailed', impactSpeed: 0 };

describe('EggHunt', () => {
  it('finds a place once per session, and again in a new one', () => {
    const eggs = [egg({ kind: 'reach', region: REGION })];
    for (let session = 0; session < 2; session += 1) {
      const hunt = new EggHunt(eggs);
      expect(hunt.step(at(0), [])).toEqual([]);
      expect(hunt.step(at(9), [])).toEqual(eggs);
      expect(hunt.step(at(9), [])).toEqual([]);
      expect(hunt.step(at(0), [])).toEqual([]);
      expect(hunt.step(at(10), [])).toEqual([]);
      expect(hunt.found).toEqual(['egg']);
    }
  });

  it('does not count being thrown into a place by a crash, or passing far above it', () => {
    const hunt = new EggHunt([egg({ kind: 'reach', region: REGION })]);
    expect(hunt.step(at(10, { riding: false }), [])).toEqual([]);
    expect(hunt.step(at(10, { foot: { x: 10, y: 6, z: 0 } }), [])).toEqual([]);
  });

  it('needs every object toppled, over any time and in any order', () => {
    const hunt = new EggHunt([egg({ kind: 'topple-all', objectIds: ['pin-1', 'pin-2'] })]);
    expect(hunt.step(at(0), [topple('pin-2'), topple('cone-1')])).toEqual([]);
    expect(hunt.step(at(0), [])).toEqual([]);
    expect(hunt.step(at(0), [topple('pin-1')])).toHaveLength(1);
  });

  describe('trick over a place', () => {
    const start = (): EggHunt => new EggHunt([egg({ kind: 'trick-over', region: REGION })]);
    const over = at(10, { grounded: false });

    it('needs the flight over it and a landed trick', () => {
      const hunt = start();
      expect(hunt.step(over, [])).toEqual([]);
      expect(hunt.step(at(20, { grounded: false }), [])).toEqual([]);
      expect(hunt.step(at(25), [land(true)])).toHaveLength(1);
    });

    it('does not accept a flight without tricks, or a trick in a later flight', () => {
      const hunt = start();
      hunt.step(over, []);
      expect(hunt.step(at(25), [land(false)])).toEqual([]);
      expect(hunt.step(at(25), [land(true)])).toEqual([]);
    });

    it('does not accept riding through, or crashing afterwards', () => {
      const hunt = start();
      hunt.step(at(10), []);
      expect(hunt.step(at(25), [land(true)])).toEqual([]);
      hunt.step(over, []);
      hunt.step(at(20, { riding: false }), [CRASH]);
      expect(hunt.step(at(25), [land(true)])).toEqual([]);
    });
  });
});

describe('assertValidEggs', () => {
  const reach: EggTrigger = { kind: 'reach', region: REGION };

  it('accepts valid definitions', () => {
    const pins: EggTrigger = { kind: 'topple-all', objectIds: ['pin-1', 'pin-2'] };
    expect(() => {
      assertValidEggs([egg(reach, { landmarkId: 'duck' }), egg(pins, { id: 'b' })], KNOWN);
    }).not.toThrow();
  });

  it.each<[string, EasterEgg[], RegExp]>([
    ['duplicate ids', [egg(reach), egg(reach)], /"egg": the id must be unique/],
    ['missing texts', [egg(reach, { hint: '' })], /hint must not be empty/],
    ['worthless eggs', [egg(reach, { points: 0 })], /points/],
    ['unknown landmarks', [egg(reach, { landmarkId: 'goose' })], /unknown landmark "goose"/],
    ['empty object lists', [egg({ kind: 'topple-all', objectIds: [] })], /no objects/],
    [
      'unknown objects',
      [egg({ kind: 'topple-all', objectIds: ['pin-1', 'pin-11'] })],
      /unknown object "pin-11"/,
    ],
    ['empty regions', [egg({ kind: 'reach', region: { ...REGION, radius: 0 } })], /region/],
  ])('rejects %s', (_, eggs, message) => {
    expect(() => {
      assertValidEggs(eggs, KNOWN);
    }).toThrow(message);
  });
});
