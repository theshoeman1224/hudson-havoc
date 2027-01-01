import type { PoseTrack } from '../core/poseTrack';
import type { Flight } from './flight';
import type { LookId } from './looks';

export type PersonKind = 'adult' | 'kid';

/** Somebody in town, as far as drawing is concerned. */
export interface Person {
  /** Unique within the world. */
  readonly id: string;
  readonly kind: PersonKind;
  readonly look: LookId;
  /** The ground between the feet, and where they face. */
  readonly track: PoseTrack;
  /** Meters walked so far, at the previous and at the current step. */
  readonly stride: { readonly previous: number; readonly current: number };
  /** In m/s. */
  readonly pace: number;
  /** Jumps up and down with both arms in the air. */
  readonly isCheering: boolean;
  /** Set from a hit until they are back on their feet. They face whoever hit them meanwhile. */
  readonly flight: Readonly<Flight> | undefined;
}

/** Height from the ground to the hips, the shoulders and the top of the head, in meters. */
export interface Build {
  readonly hip: number;
  readonly shoulder: number;
  readonly top: number;
}

/** Kids are mostly head. */
export const BUILDS: Readonly<Record<PersonKind, Build>> = {
  adult: { hip: 0.8, shoulder: 1.32, top: 1.78 },
  kid: { hip: 0.4, shoulder: 0.74, top: 1.2 },
};
