import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ENCOUNTERS, SIMULATION } from '../../src/config/gameConfig';
import { PlaygroundView, type DrawnArea } from '../../src/rendering/playgroundView';
import { WorldView, type ViewPoint } from '../../src/rendering/worldView';
import { HUDSON_AREAS } from '../../src/world/hudson';
import { DOG_ID, LADY_ID } from '../../src/world/neighbors';

let engine: NullEngine;
let scene: Scene;
let world: WorldView;

beforeEach(() => {
  engine = new NullEngine();
  scene = new Scene(engine);
  world = new WorldView(scene);
});

afterEach(() => {
  scene.dispose();
  engine.dispose();
});

describe('where a position is in the image', () => {
  function seen(x: number, y: number, z: number): ViewPoint {
    world.lookFrom({ x: 0, y: 2, z: 0 }, { x: 0, y: 2, z: 10 }, 0.9);
    scene.render();
    return world.toView({ x, y, z });
  }

  it('is in the middle straight ahead, and right and down as on the screen', () => {
    expect(seen(0, 2, 10).x).toBeCloseTo(0.5);
    expect(seen(0, 2, 10).y).toBeCloseTo(0.5);
    expect(seen(2, 2, 10).x).toBeGreaterThan(0.5);
    expect(seen(0, 1, 10).y).toBeGreaterThan(0.5);
  });

  it('is beyond the edge on the same side for what is behind the camera', () => {
    expect(seen(2, 1, -5).x).toBeGreaterThan(1);
    expect(seen(-2, 1, -5).x).toBeLessThan(0);
    expect(seen(2, 1, -5).y).toBeGreaterThan(1);
  });
});

describe('the head of a speaker', () => {
  it('is in front of the feet of the lady, rises with her, and comes back down', () => {
    const home = HUDSON_AREAS.find(({ id }) => id === 'home');
    if (!home) throw new Error('No home');
    const area: DrawnArea = { ...home, props: [] };
    const view = new PlaygroundView(world);
    expect(view.headOf(LADY_ID)).toBeUndefined();
    view.draw([area], 0, 0);
    const feet = home.landmarks.find(({ id }) => id === LADY_ID);
    const head = view.headOf(LADY_ID);
    if (!feet || !head) throw new Error('No lady');
    expect(head.y - feet.at.y).toBeGreaterThan(1.3);
    expect(head.y - feet.at.y).toBeLessThan(1.6);
    const heading = feet.heading ?? 0;
    const forwards =
      (head.x - feet.at.x) * Math.sin(heading) + (head.z - feet.at.z) * Math.cos(heading);
    expect(forwards).toBeGreaterThan(0.1);
    expect(view.headOf(DOG_ID)).toBeDefined();

    const flight = ENCOUNTERS.flightSteps * SIMULATION.stepSeconds;
    view.fling(LADY_ID);
    view.draw([area], 0, flight / 2);
    expect(view.headOf(LADY_ID)?.y).toBeGreaterThan(head.y + 3);
    view.draw([area], 0, flight);
    expect(view.headOf(LADY_ID)?.y).toBeCloseTo(head.y);
    view.draw([], 0, 0);
    expect(view.headOf(LADY_ID)).toBeUndefined();
  });
});
