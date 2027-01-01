import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CROWD, SIMULATION } from '../../src/config/gameConfig';
import { createRandom } from '../../src/core/random';
import { Crowd } from '../../src/people/crowd';
import { LOOKS, type LookId } from '../../src/people/looks';
import { BUILDS } from '../../src/people/person';
import { buildPerson } from '../../src/rendering/personModels';
import { PeopleView } from '../../src/rendering/peopleView';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';

let engine: NullEngine;
let scene: Scene;
beforeEach(() => {
  engine = new NullEngine();
  scene = new Scene(engine);
});
afterEach(() => {
  scene.dispose();
  engine.dispose();
});

const IDS = Object.keys(LOOKS) as LookId[];

describe('the looks of people', () => {
  it.each(IDS)('%s stands on the ground at the size of its kind', (id) => {
    const { body, leg } = buildPerson(scene, new StandardMaterial('test', scene), id);
    const { hip, top } = BUILDS[LOOKS[id].kind];
    const feet = leg.getBoundingInfo().boundingBox.minimum.y + hip;
    expect(feet).toBeGreaterThan(-0.05);
    expect(feet).toBeLessThan(0.05);
    const height = body.getBoundingInfo().boundingBox.maximum.y;
    expect(height).toBeGreaterThan(top - 0.1);
    expect(height).toBeLessThan(top + 0.3);
  });
});

describe('PeopleView', () => {
  it('draws whoever is there, and leaves nothing behind when they go', () => {
    const crowd = new Crowd({
      outings: [{ kind: 'recess', id: 'kid', middle: { x: 0, z: 0 }, radius: 9, looks: IDS }],
      config: CROWD,
      random: createRandom(1),
      stepSeconds: SIMULATION.stepSeconds,
    });
    const view = new PeopleView(scene);
    const count = (): number[] => [scene.meshes.length, scene.transformNodes.length];
    const rounds = [0, 1, 2].map(() => {
      crowd.step({ foot: { x: 0, y: 0, z: 0 }, speed: 0, heading: 0 });
      view.draw(crowd.people, 0.5, 0.1);
      const full = count();
      crowd.step({ foot: { x: 9999, y: 0, z: 0 }, speed: 0, heading: 0 });
      view.draw(crowd.people, 0.5, 0.1);
      return { full, empty: count() };
    });
    expect(rounds[2]).toEqual(rounds[0]);
    // Body, arms, legs, shadow and stars.
    expect((rounds[0]?.full[0] ?? 0) - (rounds[0]?.empty[0] ?? 0)).toBe(IDS.length * 7);
    expect(rounds[0]?.empty[1]).toBe(0);
  });
  it('lifts the speech of somebody who was hit along with them, away from the rider', () => {
    const crowd = new Crowd({
      outings: [
        { kind: 'recess', id: 'kid', middle: { x: 0, z: 0 }, radius: 9, looks: ['kid-cap'] },
      ],
      config: CROWD,
      random: createRandom(1),
      stepSeconds: SIMULATION.stepSeconds,
    });
    const view = new PeopleView(scene);
    const draw = (speed: number): void => {
      const foot = { ...(crowd.people[0]?.track.current.position ?? { x: 0, y: 0, z: 0 }) };
      crowd.step({ foot, speed, heading: 0 });
      view.draw(crowd.people, 1, 1 / 60);
    };
    draw(0);
    const standing = view.headOf('kid-1');
    expect(standing?.y).toBeGreaterThan(1.2);
    expect(standing?.y).toBeLessThan(1.7);
    draw(10);
    for (let step = 0; step < CROWD.airSeconds * 30; step += 1) draw(0);
    const flying = view.headOf('kid-1');
    expect(flying?.y).toBeGreaterThan(6);
    // The ride went north.
    expect((flying?.z ?? 0) - (standing?.z ?? 0)).toBeGreaterThan(8);
    expect(view.headOf('nobody')).toBeUndefined();
  });
});
