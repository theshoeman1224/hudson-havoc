/** Proposed tuning values for the M1 test block. They are playtest inputs, not requirements. */
import type { HandlingConfig } from '../scooter/handling';
import type { ChaseCameraConfig } from '../camera/chaseCamera';
import type { RiderConfig } from '../player/riderSimulation';

export const SIMULATION = {
  stepSeconds: 1 / 60,
  /** Below 12 FPS the simulation slows down instead of spiralling into more catch-up work. */
  maxStepsPerFrame: 5,
  /** Stronger than real gravity so that exaggerated jumps still land quickly. */
  gravity: { x: 0, y: -18, z: 0 },
} as const;

/** Speeds in m/s, accelerations in m/s², turn rates in rad/s. */
export const HANDLING: HandlingConfig = {
  maxSpeed: 14,
  maxReverseSpeed: 4,
  acceleration: 9,
  brakeDeceleration: 18,
  coastDeceleration: 2.5,
  turnRateSlow: 2.6,
  turnRateFast: 1.5,
  pivotAuthority: 0.35,
  sidewaysGrip: 10,
  airTurnRate: 1.6,
  airSteerInfluence: 0.5,
  jumpSpeed: 9,
};

export const RIDER: RiderConfig = {
  capsule: { kind: 'capsule', radius: 0.35, height: 1.7 },
  mass: 80,
  groundTolerance: 0.2,
  minGroundNormalY: 0.64,
  jumpBufferSeconds: 0.12,
  coyoteSeconds: 0.1,
  jumpLockoutSeconds: 0.15,
  minLandingAirSeconds: 0.2,
  crashImpactSpeed: 5,
  crashSeconds: 1.6,
  recoverSeconds: 0.5,
  stuckSeconds: 1,
  fallLimitY: -10,
  recoveryClearance: 2.5,
};

export const CHASE_CAMERA: ChaseCameraConfig = {
  distance: 6.5,
  height: 2.8,
  targetHeight: 1.2,
  followRate: 12,
  turnRate: 5,
  minDistance: 1.2,
};

export interface GameSettings {
  /** Number of loose physics props; high values are a performance stress test. */
  readonly props: number;
  /** Cap on rendered pixels per CSS pixel; high-density phones are fill-rate bound. */
  readonly maxPixelRatio: number;
}

export const DEFAULT_SETTINGS: GameSettings = { props: 24, maxPixelRatio: 1.5 };

function readNumber(raw: string | null, fallback: number, min: number, max: number): number {
  if (raw === null || raw.trim() === '') {
    return fallback;
  }
  const value = Number(raw);
  return Number.isFinite(value) ? Math.min(Math.max(value, min), max) : fallback;
}

/** Reads `?props=` and `?dpr=` overrides so one build can run every benchmark scenario. */
export function parseSettings(search: string): GameSettings {
  const params = new URLSearchParams(search);
  const defaults = DEFAULT_SETTINGS;
  return {
    props: Math.round(readNumber(params.get('props'), defaults.props, 0, 500)),
    maxPixelRatio: readNumber(params.get('dpr'), defaults.maxPixelRatio, 0.5, 3),
  };
}
