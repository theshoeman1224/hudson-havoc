import type { GameEvent, TrickId } from '../core/gameEvent';
import type { PersonKind } from '../people/person';

export interface ScoreConfig {
  /** For each trick in a landing. A jump without tricks earns nothing. */
  readonly trickPoints: number;
  /** For each loose object, once per session. */
  readonly topplePoints: number;
  /** For each gadget, once per session. */
  readonly gadgetPoints: number;
  /** For each hit that sends somebody flying. */
  readonly personPoints: Readonly<Record<PersonKind, number>>;
  /** A combo ends this long after its latest action. */
  readonly comboSteps: number;
  readonly maxMultiplier: number;
}

/** Different kinds of actions; a combo grows with each new kind. */
export type ActionKind = TrickId | 'topple' | 'gadget' | 'person' | 'discovery';

export interface Award {
  readonly kinds: readonly ActionKind[];
  /** Set for discoveries. */
  readonly eggId?: string;
  /** Set for somebody who was sent flying. */
  readonly person?: PersonKind;
  readonly multiplier: number;
  /** Points actually added, with the multiplier applied. */
  readonly points: number;
}

export interface Combo {
  /** 1 without a combo. */
  readonly multiplier: number;
  /** Remaining share of the combo time, from 1 down to 0. */
  readonly left: number;
}

interface Earning {
  readonly kinds: readonly ActionKind[];
  readonly basePoints: number;
  readonly eggId?: string;
  readonly person?: PersonKind;
}

const NO_COMBO: Combo = { multiplier: 1, left: 0 };

/**
 * Score of one session, computed from game events alone. It only ever grows, lives in memory, and
 * a new session starts with a new instance.
 */
export class SessionScore {
  readonly #config: ScoreConfig;
  /** Objects and discoveries that have paid out already. */
  readonly #claimed = new Set<string>();
  readonly #comboKinds = new Set<ActionKind>();
  #lastEventId = 0;
  #lastActionStep = 0;
  #points = 0;
  #bestMultiplier = 1;
  #tricksLanded = 0;

  constructor(config: ScoreConfig) {
    this.#config = config;
  }

  get points(): number {
    return this.#points;
  }
  get bestMultiplier(): number {
    return this.#bestMultiplier;
  }
  get tricksLanded(): number {
    return this.#tricksLanded;
  }

  combo(step: number): Combo {
    if (this.#comboKinds.size === 0 || this.#isOver(step)) {
      return NO_COMBO;
    }
    return {
      multiplier: this.#multiplier,
      left: 1 - (step - this.#lastActionStep) / this.#config.comboSteps,
    };
  }

  /** Expects events in order. An event that was handled before is ignored. */
  handle(event: GameEvent): Award | undefined {
    if (event.id <= this.#lastEventId) {
      return undefined;
    }
    this.#lastEventId = event.id;
    if (event.type === 'crashed' || this.#isOver(event.step)) {
      this.#comboKinds.clear();
    }
    const earning = this.#earningFor(event);
    if (!earning) {
      return undefined;
    }
    const { basePoints, ...rest } = earning;
    for (const kind of rest.kinds) {
      this.#comboKinds.add(kind);
    }
    this.#lastActionStep = event.step;
    const multiplier = this.#multiplier;
    const points = basePoints * multiplier;
    this.#points += points;
    this.#bestMultiplier = Math.max(this.#bestMultiplier, multiplier);
    return { ...rest, multiplier, points };
  }

  #earningFor(event: GameEvent): Earning | undefined {
    const { trickPoints, topplePoints, gadgetPoints, personPoints } = this.#config;
    switch (event.type) {
      case 'landed': {
        const { tricks } = event;
        if (tricks.length === 0) {
          return undefined;
        }
        this.#tricksLanded += tricks.length;
        return { kinds: tricks, basePoints: trickPoints * tricks.length };
      }
      case 'toppled':
        return this.#claim(`object:${event.objectId}`)
          ? { kinds: ['topple'], basePoints: topplePoints }
          : undefined;
      case 'launched':
        return this.#claim(`object:${event.objectId}`)
          ? { kinds: ['gadget'], basePoints: gadgetPoints }
          : undefined;
      case 'bonked':
        // Nobody can be hit again before they have landed, so every hit counts.
        return {
          kinds: ['person'],
          basePoints: personPoints[event.person],
          person: event.person,
        };
      case 'discovered':
        return this.#claim(`egg:${event.eggId}`)
          ? { kinds: ['discovery'], basePoints: event.points, eggId: event.eggId }
          : undefined;
      default:
        return undefined;
    }
  }

  /** True the first time only. */
  #claim(key: string): boolean {
    const isNew = !this.#claimed.has(key);
    this.#claimed.add(key);
    return isNew;
  }

  #isOver(step: number): boolean {
    return step - this.#lastActionStep > this.#config.comboSteps;
  }

  get #multiplier(): number {
    return Math.min(Math.max(this.#comboKinds.size, 1), this.#config.maxMultiplier);
  }
}
