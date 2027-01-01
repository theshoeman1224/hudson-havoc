import type { PersonKind } from '../people/person';

/**
 * Friendly characters who talk when the rider comes near, and take off when the rider hits them.
 * They are made of rubber: they somersault, land on their feet and complain.
 */
export interface Encounter {
  /** Unique within the world. */
  readonly id: string;
  /** They notice a rider this close to any of them, in meters. */
  readonly nearDistance: number;
  /** Riding this close to the middle of any of them is a hit, in meters. */
  readonly hitDistance: number;
  /** They talk, and fly, together. */
  readonly cast: readonly Speaker[];
}

export interface Speaker {
  /** The landmark of the same area that shows this character. Give it no collider. */
  readonly landmarkId: string;
  /** Set for people, who earn points when they are hit. Animals do not. */
  readonly person?: PersonKind;
  /** Read out before the text by screen readers. */
  readonly name: string;
  /** Said in this order, then again from the start. Empty lists keep the character silent. */
  readonly near: readonly string[];
  readonly hit: readonly string[];
}
