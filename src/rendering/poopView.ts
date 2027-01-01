import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { SIMULATION } from '../config/gameConfig';
import type { Vec3 } from '../core/pose';
import { POOP_PARTS } from '../world/neighbors';
import type { WorldView } from './worldView';

/** Larger than what the dog leaves, to be seen in the mirror. */
const SIZE = 1.9;
/** The oldest one goes when there are more. */
const LIMIT = 12;
const SPLAT_SECONDS = 0.45;

interface Poop {
  readonly node: TransformNode;
  readonly fall: number;
  readonly groundY: number;
  seconds: number;
}

/** Draws what the rider left behind after a kiwi. Nothing collides with it. */
export class PoopView {
  readonly #world: WorldView;
  readonly #poops: Poop[] = [];

  constructor(world: WorldView) {
    this.#world = world;
  }

  drop(from: Readonly<Vec3>, groundY: number): void {
    const node =
      this.#poops.length < LIMIT ? this.#world.addModel(POOP_PARTS) : this.#poops.shift()?.node;
    if (!node) {
      return;
    }
    node.position.set(from.x, from.y, from.z);
    this.#poops.push({ node, fall: Math.max(from.y - groundY, 0), groundY, seconds: 0 });
  }

  draw(seconds: number): void {
    for (const poop of this.#poops) {
      poop.seconds += seconds;
      const { node, fall, groundY } = poop;
      const fallen = (-SIMULATION.gravity.y * poop.seconds ** 2) / 2;
      node.position.y = groundY + Math.max(fall - fallen, 0);
      // Flat where it lands, and then wobbling into shape.
      const since = poop.seconds - Math.sqrt((2 * fall) / -SIMULATION.gravity.y);
      const isSettling = since > 0 && since < SPLAT_SECONDS;
      const splat = isSettling
        ? Math.cos((since / SPLAT_SECONDS) * 5 * Math.PI) * 0.5 * (1 - since / SPLAT_SECONDS)
        : 0;
      node.scaling.set(SIZE * (1 + splat * 0.6), SIZE * (1 - splat), SIZE * (1 + splat * 0.6));
    }
  }
}
