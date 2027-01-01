export const VEHICLE_KINDS = ['hatchback', 'wagon', 'pickup', 'pickle-van', 'cone-truck'] as const;
export type VehicleKind = (typeof VEHICLE_KINDS)[number];

/** Measures in meters, shared by the collider and the model. */
export interface VehicleShape {
  readonly length: number;
  readonly width: number;
  readonly height: number;
  /** From the front bumper to the front axle, and from there to the rear axle. */
  readonly overhang: number;
  readonly wheelbase: number;
  /** How often it appears, compared with the others. */
  readonly share: number;
  /** Number of colors to choose from. */
  readonly paints: number;
}

export const VEHICLES: Readonly<Record<VehicleKind, VehicleShape>> = {
  hatchback: {
    length: 3.8,
    width: 1.75,
    height: 1.5,
    overhang: 0.75,
    wheelbase: 2.4,
    share: 4,
    paints: 4,
  },
  wagon: {
    length: 4.6,
    width: 1.85,
    height: 1.5,
    overhang: 0.9,
    wheelbase: 2.75,
    share: 4,
    paints: 4,
  },
  pickup: {
    length: 5.2,
    width: 1.95,
    height: 1.8,
    overhang: 0.95,
    wheelbase: 3.2,
    share: 3,
    paints: 3,
  },
  'pickle-van': {
    length: 5.4,
    width: 2,
    height: 2.4,
    overhang: 0.9,
    wheelbase: 3.3,
    share: 1,
    paints: 1,
  },
  'cone-truck': {
    length: 5.8,
    width: 2.05,
    height: 2.6,
    overhang: 0.95,
    wheelbase: 3.5,
    share: 1,
    paints: 1,
  },
};
