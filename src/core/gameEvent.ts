export type CrashCause = 'impact' | 'fell' | 'stuck';
/** A loose object, or something that does not move. */
export type BumpTarget = 'prop' | 'wall';

type GameEventData =
  | { readonly type: 'jumped' }
  | { readonly type: 'landed'; readonly airSeconds: number }
  /** Hit something without crashing. `impulse` is the force of the hit, in N·s. */
  | { readonly type: 'bumped'; readonly into: BumpTarget; readonly impulse: number }
  | { readonly type: 'crashed'; readonly cause: CrashCause; readonly impactSpeed: number }
  | { readonly type: 'recovered' };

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
