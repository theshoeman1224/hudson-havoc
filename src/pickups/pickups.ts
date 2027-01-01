import type { Vec3 } from '../core/pose';
import type { PickupSpot } from './pickup';

export interface PickupConfig {
  /** Passing this close to the middle of an object takes it, in meters. */
  readonly reach: number;
  /** It can still be taken by wheels this high above the ground, in meters. */
  readonly height: number;
  /** Time until another one is there. */
  readonly returnSeconds: number;
  /** Farther away, objects are neither there nor drawn, in meters. */
  readonly sight: number;
}

/** The ground of a generated map, of which only a part is there at any time. */
export interface PickupGround {
  isLoaded(x: number, z: number): boolean;
  heightAt(x: number, z: number): number;
}

/** An object that is there right now. */
export interface LivePickup extends PickupSpot {
  /** Height of the ground below it. */
  readonly y: number;
}

/** Steps between looks at which objects are near. */
const LOOK_EVERY = 15;

/** Decides which objects lie around and when the rider takes one. Draws nothing. */
export class Pickups {
  readonly #spots: readonly PickupSpot[];
  readonly #config: PickupConfig;
  readonly #ground: PickupGround | undefined;
  readonly #returnSteps: number;
  /** When taken objects come back, by id. */
  readonly #takenUntil = new Map<string, number>();
  #live: readonly LivePickup[] = [];
  #step = 0;

  constructor(options: {
    spots: readonly PickupSpot[];
    config: PickupConfig;
    stepSeconds: number;
    /** Leave out on flat ground at height 0. */
    ground?: PickupGround | undefined;
  }) {
    this.#spots = options.spots;
    this.#config = options.config;
    this.#ground = options.ground;
    this.#returnSteps = Math.round(options.config.returnSeconds / options.stepSeconds);
    if (new Set(this.#spots.map(({ id }) => id)).size < this.#spots.length) {
      throw new Error('Two pickups have the same id');
    }
  }

  get live(): readonly LivePickup[] {
    return this.#live;
  }

  /** Call once per step. Returns what the rider takes now. */
  step({
    foot,
    canTake,
  }: {
    readonly foot: Readonly<Vec3>;
    readonly canTake: boolean;
  }): readonly LivePickup[] {
    if (this.#step % LOOK_EVERY === 0) {
      this.#look(foot);
    }
    this.#step += 1;
    if (!canTake) {
      return [];
    }
    const { reach, height } = this.#config;
    const taken = this.#live.filter(
      ({ x, y, z }) =>
        Math.hypot(x - foot.x, z - foot.z) <= reach && foot.y - y <= height && foot.y - y > -reach,
    );
    if (taken.length > 0) {
      for (const { id } of taken) {
        this.#takenUntil.set(id, this.#step + this.#returnSteps);
      }
      this.#live = this.#live.filter((pickup) => !taken.includes(pickup));
    }
    return taken;
  }

  #look(foot: Readonly<Vec3>): void {
    const ground = this.#ground;
    this.#live = this.#spots
      .filter(
        ({ id, x, z }) =>
          Math.hypot(x - foot.x, z - foot.z) <= this.#config.sight &&
          (this.#takenUntil.get(id) ?? 0) <= this.#step &&
          (!ground || ground.isLoaded(x, z)),
      )
      .map((spot) => ({ ...spot, y: ground?.heightAt(spot.x, spot.z) ?? 0 }));
  }
}
