/** Proposed tuning values for the M1 test block. They are playtest inputs, not requirements. */
import type { RideSoundConfig } from '../audio/rideSounds';
import type { HandlingConfig } from '../scooter/handling';
import type { ChaseCameraConfig } from '../camera/chaseCamera';
import type { StreamingConfig } from '../geography/chunkStreamer';
import type { EncounterConfig } from '../game/encounters';
import type { StickConfig } from '../input/thumbStick';
import type { Quality, TrafficLevel } from '../platform/localSettings';
import type { CrowdConfig } from '../people/crowd';
import type { RiderConfig } from '../player/riderSimulation';
import type { PickupConfig } from '../pickups/pickups';
import type { BoostConfig } from '../scooter/boost';
import type { HiccupConfig } from '../scooter/hiccups';
import type { ScoreConfig } from '../scoring/sessionScore';
import type { TrafficConfig } from '../traffic/trafficSimulation';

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

/** The duration was set by the user, the rest is proposed. */
export const BOOST: BoostConfig = {
  seconds: 5,
  fadeSeconds: 5,
  extraShare: 0.6,
  mostExtra: 12,
  acceleration: 20,
};

export const RIDER: RiderConfig = {
  capsule: { kind: 'capsule', radius: 0.35, height: 1.7 },
  mass: 80,
  gravity: -SIMULATION.gravity.y,
  // A plain Classic jump lasts about one second: enough for any one trick, but not for two.
  boost: BOOST,
  tricks: {
    seconds: { tailwhip: 0.5, spin: 0.6, backflip: 0.7, frontflip: 0.7 },
    cleanShare: 0.8,
    minAirSeconds: 0.3,
    spinSteer: 0.35,
  },
  groundTolerance: 0.2,
  minGroundNormalY: 0.64,
  jumpBufferSeconds: 0.12,
  coyoteSeconds: 0.1,
  jumpLockoutSeconds: 0.15,
  minLandingAirSeconds: 0.2,
  crashImpactSpeed: 5,
  minPropImpulse: 3,
  minWallImpulse: 120,
  bumpGapSeconds: 0.1,
  crashSeconds: 1.6,
  recoverSeconds: 0.5,
  stuckSeconds: 1,
  fallLimitY: -10,
  recoveryClearance: 2.5,
  // Sized for the foam suit; the same for every costume.
  riderWreck: { size: { x: 0.7, y: 1.7, z: 0.45 }, centerY: 1.35 },
  scooterWreck: { size: { x: 0.25, y: 0.2, z: 1.2 }, centerY: 0.2 },
};

/** Proposed values. The flight is also how long the somersault is drawn. */
export const ENCOUNTERS: EncounterConfig = {
  talkSteps: Math.round(6 / SIMULATION.stepSeconds),
  flightSteps: Math.round(1.8 / SIMULATION.stepSeconds),
  minHitSpeed: 1.5,
  clearHeight: 1.5,
};

/** Proposed values. Nobody is drawn where the haze hides everything; see MAP_HAZE. */
export const CROWD: CrowdConfig = {
  reach: 160,
  turnSeconds: 2.5,
  runSpeeds: [2.4, 4.4],
  breakSeconds: [0.4, 3],
  minHitSpeed: 1.5,
  hitDistance: 0.85,
  airSeconds: 2.6,
  dizzySeconds: 1.3,
  // Far enough to stay in front of the rider for a good second.
  pushPerSpeed: 1.3,
  longestPush: 26,
};

/** Proposed values. Discoveries set their own points. */
export const SCORE: ScoreConfig = {
  trickPoints: 100,
  topplePoints: 10,
  gadgetPoints: 10,
  // Set by the user.
  personPoints: { adult: 250, kid: 1000 },
  comboSteps: Math.round(4 / SIMULATION.stepSeconds),
  maxMultiplier: 5,
};

/** Proposed values. A plain jump lasts about one second. */
export const RIDE_SOUNDS: RideSoundConfig = {
  airRev: 0.12,
  cruiseVolume: 0.75,
  loudLandingSeconds: 1.3,
  squishLandingSeconds: 1.15,
  loudBumpImpulse: 40,
  hornReach: 45,
};

/** Privacy, credits and licenses; the apps open the copy on the web in the phone's browser. */
export const ABOUT_PAGE = {
  web: './about.html',
  app: 'https://hudson-havoc.pages.dev/about',
};

/** The generated map in public/world that the game opens with. */
export const TOWN_MAP = 'hudson';

/** Proposed values for 128 m chunks. At Classic top speed, 170 m are twelve seconds. */
export const MAP_STREAMING: StreamingConfig = {
  loadDistance: 170,
  unloadDistance: 215,
  maxDownloads: 4,
  retrySeconds: 2,
  maxRetrySeconds: 8,
};
/** Hides the edge of the loaded area; ends before chunks appear. */
export const MAP_HAZE = { start: 80, end: 165 } as const;

/** Proposed values. New vehicles appear where the haze hides nearly everything. */
export const TRAFFIC: TrafficConfig = {
  appearFrom: 148,
  appearTo: 170,
  vanishBeyond: 180,
  startClear: 45,
  appearClear: 14,
  acceleration: 2.2,
  braking: 3,
  hardestBraking: 10,
  gapSeconds: 1.1,
  gapMeters: 2,
  sideRoom: 0.7,
  yieldSeconds: 3.5,
  patienceSeconds: 9,
  stuckSeconds: 25,
  hornBraking: 1.5,
  hornSeconds: 0.8,
  hornPace: 0.6,
  hornGapSeconds: 3,
};

/** Proposed values. */
export const PICKUPS: PickupConfig = { reach: 2, height: 2.2, returnSeconds: 20, sight: 150 };

/** Proposed time between a kiwi and its consequences. */
export const DIGESTION_SECONDS = 3;

/** Proposed values: funny for a moment, and easy to steer against. */
export const HICCUPS: HiccupConfig = {
  seconds: 10,
  gapSeconds: [0.9, 1.7],
  upSpeed: 2.8,
  sway: 0.3,
  swaysPerSecond: 0.55,
  minSwaySpeed: 1,
};

/** Largest number of vehicles at a time, by the setting in the pause menu. */
export const TRAFFIC_LIMITS: Readonly<Record<TrafficLevel, number>> = {
  off: 0,
  light: 8,
  normal: 16,
  busy: 28,
};

export const CHASE_CAMERA: ChaseCameraConfig = {
  distance: 6.5,
  height: 2.8,
  targetHeight: 1.2,
  followRate: 12,
  turnRate: 5,
  minDistance: 1.2,
  minElevation: 0.05,
  maxElevation: 1.2,
  recenterDelay: 0.8,
  recenterRate: 3,
  // Babylon's usual angle at rest.
  fov: 0.8,
  fastFov: 1.08,
  fastReach: 0.76,
  paceRate: 2.5,
};

/** Proposed values, taken from the layout mock-up; tune them with real thumbs. */
export const TOUCH_STICK: StickConfig = {
  radius: 56,
  deadZone: 0.12,
  curve: 1.4,
  throttle: { press: 14, release: 6 },
  brake: { press: 22, release: 12 },
};
export const CAMERA_RADIANS_PER_PIXEL = 0.006;

/** Cap on rendered pixels per CSS pixel; high-density phones are fill-rate bound. */
export const QUALITY_PIXEL_RATIO: Readonly<Record<Quality, number>> = {
  low: 1,
  medium: 1.5,
  high: 2.5,
};

export const PERFORMANCE_TEST = { seconds: 30, props: 100 } as const;

/** Developer overrides from the page address. */
export interface UrlOptions {
  /** Number of loose physics props; high values are a stress test. */
  readonly props: number;
  /** Replaces the pixel ratio of the chosen quality level. */
  readonly pixelRatio: number | undefined;
  /** Starts a performance test of this many seconds straight away. */
  readonly testSeconds: number | undefined;
  /** The generated map to start on; undefined means the test block. */
  readonly mapId: string | undefined;
  /** Replaces the number of vehicles of the chosen traffic level. */
  readonly traffic: number | undefined;
}

const DEFAULT_PROPS = 24;
const TEST_BLOCK = 'test-block';

function readNumber(raw: string | null, min: number, max: number): number | undefined {
  if (raw === null || raw.trim() === '') {
    return undefined;
  }
  const value = Number(raw);
  return Number.isFinite(value) ? Math.min(Math.max(value, min), max) : undefined;
}

/** Reads `?props=`, `?dpr=`, `?test=`, `?traffic=` and `?map=`. Malformed values are ignored. */
export function parseUrlOptions(search: string): UrlOptions {
  const params = new URLSearchParams(search);
  // Becomes part of an address, so nothing but plain names.
  const map = /^[a-z0-9-]{1,40}$/.exec(params.get('map') ?? '')?.[0] ?? TOWN_MAP;
  return {
    props: Math.round(readNumber(params.get('props'), 0, 500) ?? DEFAULT_PROPS),
    pixelRatio: readNumber(params.get('dpr'), 0.5, 3),
    testSeconds: readNumber(params.get('test'), 1, 900),
    traffic: readNumber(params.get('traffic'), 0, 60),
    mapId: map === TEST_BLOCK ? undefined : map,
  };
}
