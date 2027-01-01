import type { Vec3 } from './pose';
import type { PickupKind } from '../pickups/pickup';
import type { PersonKind } from '../people/person';
import type { VehicleKind } from '../traffic/vehicles';

/** `bailed` means the wheels touched down in the middle of a trick. */
export type CrashCause = 'impact' | 'fell' | 'stuck' | 'bailed';
/** A loose object, or something that does not move. */
export type BumpTarget = 'prop' | 'wall';

export const TRICK_IDS = ['tailwhip', 'spin', 'backflip', 'frontflip'] as const;
export type TrickId = (typeof TRICK_IDS)[number];

type GameEventData =
  | { readonly type: 'jumped' }
  /** Began a trick. It only counts once it is part of a landing. */
  | { readonly type: 'trick'; readonly trick: TrickId }
  /** Touched down safely. `tricks` lists the ones finished during the flight, in order. */
  | { readonly type: 'landed'; readonly airSeconds: number; readonly tricks: readonly TrickId[] }
  /** Hit something without crashing. `impulse` is the force of the hit, in N·s. */
  | { readonly type: 'bumped'; readonly into: BumpTarget; readonly impulse: number }
  | { readonly type: 'crashed'; readonly cause: CrashCause; readonly impactSpeed: number }
  | { readonly type: 'recovered' }
  /** A loose object was knocked away from its place, by the rider or by another object. */
  | { readonly type: 'toppled'; readonly objectId: string }
  /** A gadget threw the rider into the air. */
  | { readonly type: 'launched'; readonly objectId: string }
  /** Somebody on foot was hit, and is now in the air. */
  | { readonly type: 'bonked'; readonly personId: string; readonly person: PersonKind }
  /** The rider took an object. */
  | { readonly type: 'collected'; readonly pickupId: string; readonly pickup: PickupKind }
  /** The scooter hopped by itself, after a beer. */
  | { readonly type: 'hiccuped' }
  /** What was left of a kiwi came out, and falls onto the ground at the height `groundY`. */
  | { readonly type: 'pooped'; readonly from: Readonly<Vec3>; readonly groundY: number }
  /** A driver complained about the rider, this many meters away. */
  | {
      readonly type: 'honked';
      readonly vehicleId: number;
      readonly vehicle: VehicleKind;
      readonly distance: number;
    }
  /** A character said something, because the rider came near or hit them. */
  | {
      readonly type: 'spoke';
      readonly speakerId: string;
      readonly name: string;
      readonly text: string;
      readonly wasHit: boolean;
    }
  | { readonly type: 'discovered'; readonly eggId: string; readonly points: number };

export type GameEventType = GameEventData['type'];

/** A gameplay fact. `id` is unique within a session; `step` is the fixed-step timestamp. */
export type GameEvent = GameEventData & { readonly id: number; readonly step: number };

/** Stamps events with sequential ids and the current step. */
export class GameEventLog {
  #nextId = 1;
  #pending: GameEvent[] = [];

  add(step: number, data: GameEventData): void {
    this.#pending.push({ ...data, id: this.#nextId, step });
    this.#nextId += 1;
  }

  /** Returns events added since the last call. */
  drain(): readonly GameEvent[] {
    const events = this.#pending;
    this.#pending = [];
    return events;
  }
}
