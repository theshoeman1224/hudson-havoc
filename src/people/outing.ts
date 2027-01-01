import type { LookId } from './looks';

interface Spot {
  readonly x: number;
  readonly z: number;
}

/** Somebody in a family, and their place in it, in meters. */
export interface FamilyMember {
  readonly look: LookId;
  /** To the left of the way, seen from its first point. Stays the same on the way back. */
  readonly beside: number;
  /** Behind whoever goes first. */
  readonly behind: number;
}

/** A family who walks to the end of its way and back, over and over. */
export interface Stroll {
  readonly kind: 'stroll';
  /** Unique within the world. */
  readonly id: string;
  readonly way: readonly Spot[];
  /** In m/s. */
  readonly speed: number;
  readonly members: readonly FamilyMember[];
}

/** Kids who run around in a circle of open ground. */
export interface Recess {
  readonly kind: 'recess';
  readonly id: string;
  readonly middle: Spot;
  readonly radius: number;
  readonly looks: readonly LookId[];
}

export type Outing = Stroll | Recess;
