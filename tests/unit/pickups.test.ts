import { describe, expect, it } from 'vitest';
import { PICKUPS, SIMULATION } from '../../src/config/gameConfig';
import type { PickupSpot } from '../../src/pickups/pickup';
import { Pickups, type PickupGround } from '../../src/pickups/pickups';

const CAN: PickupSpot = { id: 'can', kind: 'gas', x: 10, z: 0 };
const create = (spots: readonly PickupSpot[] = [CAN], ground?: PickupGround): Pickups =>
  new Pickups({ spots, config: PICKUPS, stepSeconds: SIMULATION.stepSeconds, ground });
const at = (x: number, y = 0, canTake = true): Parameters<Pickups['step']>[0] => ({
  foot: { x, y, z: 0 },
  canTake,
});
const ids = (pickups: readonly { id: string }[]): string[] => pickups.map(({ id }) => id);

describe('Pickups', () => {
  it('gives an object to a rider who touches it, once, and brings it back later', () => {
    const pickups = create();
    expect(pickups.step(at(10 - PICKUPS.reach - 0.1))).toEqual([]);
    expect(ids(pickups.live)).toEqual(['can']);
    expect(ids(pickups.step(at(10 - PICKUPS.reach + 0.1)))).toEqual(['can']);
    expect(pickups.live).toEqual([]);
    const steps = PICKUPS.returnSeconds * 60;
    for (let step = 0; step < steps - 1; step += 1) expect(pickups.step(at(10))).toEqual([]);
    let back = 0;
    for (let step = 0; step < 20; step += 1) back += pickups.step(at(10)).length;
    expect(back).toBe(1);
  });

  it('gives nothing to somebody who tumbles or flies high above', () => {
    const pickups = create();
    expect(pickups.step(at(10, 0, false))).toEqual([]);
    expect(pickups.step(at(10, PICKUPS.height + 0.1))).toEqual([]);
    expect(ids(pickups.step(at(10, PICKUPS.height - 0.1)))).toEqual(['can']);
  });

  it('shows only what is near and on ground that is there, at its height', () => {
    let isLoaded = false;
    const ground: PickupGround = {
      isLoaded: () => isLoaded,
      heightAt: (x) => {
        if (!isLoaded) throw new Error('Not loaded');
        return x / 2;
      },
    };
    const pickups = create([CAN, { ...CAN, id: 'far', x: PICKUPS.sight + 20 }], ground);
    for (let step = 0; step < 15; step += 1) pickups.step(at(0));
    expect(pickups.live).toEqual([]);
    isLoaded = true;
    for (let step = 0; step < 15; step += 1) pickups.step(at(0));
    expect(pickups.live).toEqual([{ ...CAN, y: 5 }]);
  });

  it('refuses two objects with the same id', () => {
    expect(() => create([CAN, CAN])).toThrow('same id');
  });
});
