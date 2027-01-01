export const PICKUP_KINDS = ['gas', 'beer', 'kiwi'] as const;
export type PickupKind = (typeof PICKUP_KINDS)[number];

/** Something that floats above the ground until the rider takes it. */
export interface PickupSpot {
  /** Unique within the world. */
  readonly id: string;
  readonly kind: PickupKind;
  readonly x: number;
  readonly z: number;
}
