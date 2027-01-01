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
  readonly #found: string[] = [];
  readonly #toppled = new Set<string>();
  /** Ids of eggs whose region the current flight has passed through. */
  readonly #flownOver = new Set<string>();

  #eggs: readonly EasterEgg[];

  constructor(eggs: readonly EasterEgg[] = []) {
    this.#eggs = eggs;
  }

  /** Ids in the order of discovery. */
  get found(): readonly string[] {
    return this.#found;
  }

  /** Replaces the eggs that are there, after a part of the world came or went. */
  setEggs(eggs: readonly EasterEgg[]): void {
    this.#eggs = eggs;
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
    const hidden = this.#eggs.filter(({ id }) => !this.#found.includes(id));
    const discoveries = hidden.filter(({ id: eggId, trigger }) => {
      switch (trigger.kind) {
        case 'reach':
          return rider.riding && isInside(trigger.region, rider.foot);
        case 'topple-all':
          return trigger.objectIds.every((id) => this.#toppled.has(id));
        case 'trick-over':
          if (rider.riding && !rider.grounded && isInside(trigger.region, rider.foot)) {
            this.#flownOver.add(eggId);
          }
          return flight.hasTricks && this.#flownOver.has(eggId);
      }
    });
    if (flight.hasEnded) {
      this.#flownOver.clear();
    }
    for (const egg of discoveries) {
      this.#found.push(egg.id);
    }
    return discoveries;
  }
}
