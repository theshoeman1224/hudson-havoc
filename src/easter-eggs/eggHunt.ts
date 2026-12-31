import type { GameEvent } from '../core/gameEvent';
import type { Vec3 } from '../core/pose';
import { isInside } from '../core/region';
import type { EasterEgg } from './easterEgg';

export interface HunterState {
  readonly foot: Readonly<Vec3>;
  /** False while crashed or recovering. */
  readonly riding: boolean;
  readonly grounded: boolean;
}

/** Watches one session for discoveries. A new session starts with a new instance. */
export class EggHunt {
  readonly #hidden: Set<EasterEgg>;
  readonly #found: string[] = [];
  readonly #toppled = new Set<string>();
  /** Eggs whose region the current flight has passed through. */
  readonly #flownOver = new Set<EasterEgg>();

  constructor(eggs: readonly EasterEgg[]) {
    this.#hidden = new Set(eggs);
  }

  /** Ids in the order of discovery. */
  get found(): readonly string[] {
    return this.#found;
  }

  /** Call once per step with the events of that step. Returns new discoveries. */
  step(rider: HunterState, events: readonly GameEvent[]): readonly EasterEgg[] {
    const flight = { hasEnded: false, hasTricks: false };
    for (const event of events) {
      if (event.type === 'toppled') {
        this.#toppled.add(event.objectId);
      } else if (event.type === 'landed') {
        flight.hasEnded = true;
        flight.hasTricks ||= event.tricks.length > 0;
      } else if (event.type === 'crashed') {
        flight.hasEnded = true;
      }
    }
    const discoveries = [...this.#hidden].filter((egg) => {
      const { trigger } = egg;
      switch (trigger.kind) {
        case 'reach':
          return rider.riding && isInside(trigger.region, rider.foot);
        case 'topple-all':
          return trigger.objectIds.every((id) => this.#toppled.has(id));
        case 'trick-over':
          if (rider.riding && !rider.grounded && isInside(trigger.region, rider.foot)) {
            this.#flownOver.add(egg);
          }
          return flight.hasTricks && this.#flownOver.has(egg);
      }
    });
    if (flight.hasEnded) {
      this.#flownOver.clear();
    }
    for (const egg of discoveries) {
      this.#hidden.delete(egg);
      this.#found.push(egg.id);
    }
    return discoveries;
  }
}
