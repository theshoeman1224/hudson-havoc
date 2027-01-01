import type { Vec3 } from '../core/pose';
import type { PersonKind } from '../people/person';
import type { Encounter } from '../world/encounter';
import type { PlayArea } from '../world/playArea';

export interface EncounterConfig {
  /** Steps of quiet between two remarks to a rider who stays near. */
  readonly talkSteps: number;
  /** Steps in the air after a hit, during which they cannot be hit again. */
  readonly flightSteps: number;
  /** Slowest ride that counts as a hit, in m/s. */
  readonly minHitSpeed: number;
  /** Jumping over them clears them when the wheels are this high above their feet, in meters. */
  readonly clearHeight: number;
}

export interface Remark {
  readonly speakerId: string;
  readonly name: string;
  readonly text: string;
  readonly wasHit: boolean;
  /** Set for people, but not for animals. */
  readonly person: PersonKind | undefined;
}

interface Memory {
  quietUntil: number;
  flyingUntil: number;
  near: number;
  hit: number;
}

/** Lets characters talk to a rider nearby, and notices when they are hit. */
export class Encounters {
  readonly #config: EncounterConfig;
  /** Kept when an area comes back, so that they go on with new texts. */
  readonly #memories = new Map<string, Memory>();
  #step = 0;

  constructor(config: EncounterConfig) {
    this.#config = config;
  }

  /** Call once per step. `speed` is the pace of a rider who is not crashed, and otherwise 0. */
  step(
    rider: { readonly foot: Readonly<Vec3>; readonly speed: number },
    areas: readonly Pick<PlayArea, 'landmarks' | 'encounters'>[],
  ): Remark[] {
    this.#step += 1;
    return areas.flatMap(({ landmarks, encounters = [] }) =>
      encounters.flatMap((encounter) => {
        const spots = landmarks
          .filter(({ id }) => encounter.cast.some(({ landmarkId }) => landmarkId === id))
          .map(({ at }) => at);
        return this.#meet(encounter, spots, rider.foot, Math.abs(rider.speed));
      }),
    );
  }

  #meet(
    { id, cast, nearDistance, hitDistance }: Encounter,
    spots: readonly Readonly<Vec3>[],
    foot: Readonly<Vec3>,
    speed: number,
  ): Remark[] {
    const { talkSteps, flightSteps, minHitSpeed, clearHeight } = this.#config;
    const memory = this.#memories.get(id) ?? {
      quietUntil: 0,
      flyingUntil: 0,
      near: 0,
      hit: 0,
    };
    this.#memories.set(id, memory);
    const isWithin = (distance: number): boolean =>
      spots.some(({ x, z }) => Math.hypot(x - foot.x, z - foot.z) <= distance);
    const isLow = spots.some(({ y }) => Math.abs(foot.y - y) < clearHeight);

    if (!isWithin(nearDistance) || this.#step < memory.flyingUntil) {
      return [];
    }
    const wasHit = speed >= minHitSpeed && isLow && isWithin(hitDistance);
    if (!wasHit && this.#step < memory.quietUntil) {
      return [];
    }
    const kind = wasHit ? 'hit' : 'near';
    const round = memory[kind];
    memory[kind] += 1;
    memory.quietUntil = this.#step + talkSteps;
    if (wasHit) {
      memory.flyingUntil = this.#step + flightSteps;
    }
    return cast.flatMap(({ landmarkId, name, person, [kind]: texts }) => {
      const text = texts[round % Math.max(texts.length, 1)];
      return text === undefined ? [] : [{ speakerId: landmarkId, name, text, wasHit, person }];
    });
  }
}
