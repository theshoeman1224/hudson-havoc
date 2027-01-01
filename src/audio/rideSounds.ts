import type { GameEvent } from '../core/gameEvent';
import type { RiderMode } from '../player/riderSimulation';
import type { Surface } from '../world/testBlock';
import type { PickupKind } from '../pickups/pickup';
import type { VehicleKind } from '../traffic/vehicles';
import type { SoundName } from './retroSounds';

/** What the sound rules need from an audio player. */
export interface SoundOutput {
  /** `strength` goes from 0 to 1. */
  play(name: SoundName, strength?: number, delaySeconds?: number): void;
  /**
   * Sets the lasting sounds; 0 is silent and 1 is top speed. `motorVolume` turns the motor down
   * without changing its pitch; 1 is its usual loudness.
   */
  setRide(motor: number, rolling: number, surface: Surface, motorVolume: number): void;
  stopRide(): void;
}

export interface RideSoundState {
  readonly mode: RiderMode;
  readonly grounded: boolean;
  /** In m/s; negative while reversing. */
  readonly speed: number;
  readonly maxSpeed: number;
  readonly surface: Surface;
}

export interface RideSoundConfig {
  /** The motor revs up by this share of top speed while the wheels are off the ground. */
  readonly airRev: number;
  /** Loudness of the motor once it has reached top speed, as a share of the usual. */
  readonly cruiseVolume: number;
  /** Time in the air for the loudest landing. */
  readonly loudLandingSeconds: number;
  /** Time in the air from which the foam suit squishes on landing. */
  readonly squishLandingSeconds: number;
  /** Impulse of the loudest bump into a loose object, in N·s. */
  readonly loudBumpImpulse: number;
  /** Distance at which a horn is at its quietest, in meters. */
  readonly hornReach: number;
}

const HORNS: Readonly<Record<VehicleKind, SoundName>> = {
  hatchback: 'small-horn',
  wagon: 'horn',
  pickup: 'big-horn',
  'pickle-van': 'quack-horn',
  'cone-truck': 'jingle-horn',
};

const PICKUP_SOUNDS: Readonly<Record<PickupKind, SoundName>> = {
  gas: 'turbo',
  beer: 'gulp',
  kiwi: 'munch',
};

/** From this share of top speed on, the scooter is no longer accelerating. */
const TOP_PACE = 0.98;
/** Gaining this much pace after slowing down counts as accelerating again. */
const PACE_REGAINED = 0.04;

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** Decides which sound the ride makes when. Knows nothing about browsers or synthesis. */
export class RideSounds {
  readonly #output: SoundOutput;
  readonly #config: RideSoundConfig;
  #mode: RiderMode = 'riding';
  /**
   * Lowest pace since top speed was reached, or undefined while the motor works. Coasting down
   * stays quiet, or letting go of the throttle would make the motor louder.
   */
  #cruisePace: number | undefined;
  /** Step of the last remark; those who talk at the same time share one sound. */
  #remarkStep = -1;

  constructor(output: SoundOutput, config: RideSoundConfig) {
    this.#output = output;
    this.#config = config;
  }

  handleEvent(event: GameEvent): void {
    const { loudLandingSeconds, squishLandingSeconds, loudBumpImpulse } = this.#config;
    switch (event.type) {
      case 'jumped':
        this.#output.play('jump');
        break;
      case 'landed':
        this.#output.play('landing', clamp(event.airSeconds / loudLandingSeconds, 0.3, 1));
        if (event.tricks.length > 0) {
          this.#output.play('success', 1, 0.08);
        } else if (event.airSeconds >= squishLandingSeconds) {
          this.#output.play('squish', 1, 0.08);
        }
        break;
      case 'trick':
        this.#output.play('trick');
        break;
      case 'launched':
        this.#output.play('launch');
        break;
      case 'discovered':
        this.#output.play('discovery');
        break;
      case 'bumped':
        if (event.into === 'wall') {
          this.#output.play('squish');
        } else {
          this.#output.play('bump', clamp(event.impulse / loudBumpImpulse, 0.4, 1));
        }
        break;
      case 'collected':
        // Shared with what the rider says about it.
        this.#remarkStep = event.step;
        this.#output.play(PICKUP_SOUNDS[event.pickup]);
        break;
      case 'pooped':
        this.#remarkStep = event.step;
        this.#output.play('plop');
        break;
      case 'hiccuped':
        this.#output.play('hiccup');
        break;
      case 'honked':
        this.#output.play(
          HORNS[event.vehicle],
          clamp(1 - event.distance / this.#config.hornReach, 0.25, 1),
        );
        break;
      case 'bonked':
        // Several at once share one sound, also with what they say.
        if (event.step !== this.#remarkStep) {
          this.#output.play('boing');
          this.#remarkStep = event.step;
        }
        break;
      case 'spoke':
        if (event.step !== this.#remarkStep) {
          this.#output.play(event.wasHit ? 'launch' : 'chatter');
          this.#remarkStep = event.step;
        }
        break;
      case 'crashed':
        this.#output.play('crash');
        break;
      case 'recovered':
        // Already heard when the rider got up; see `update`.
        break;
      case 'toppled':
        // Riding into something is heard as a bump. Whatever falls after it stays silent, or
        // knocking over a whole group would be one long noise.
        break;
    }
  }

  /** Call once per drawn frame. */
  update({ mode, grounded, speed, surface, maxSpeed }: RideSoundState): void {
    if (mode === 'recovering' && this.#mode === 'crashed') {
      this.#output.play('recovery');
    }
    this.#mode = mode;
    const pace = mode === 'riding' ? Math.min(Math.abs(speed) / maxSpeed, 1) : 0;
    const isCruising = this.#cruise(pace);
    const isFlying = mode === 'riding' && !grounded;
    this.#output.setRide(
      isFlying ? Math.min(pace + this.#config.airRev, 1) : pace,
      isFlying ? 0 : pace,
      surface,
      isCruising ? this.#config.cruiseVolume : 1,
    );
  }

  #cruise(pace: number): boolean {
    if (pace >= TOP_PACE) {
      this.#cruisePace = pace;
    } else if (this.#cruisePace !== undefined) {
      this.#cruisePace =
        pace > this.#cruisePace + PACE_REGAINED ? undefined : Math.min(this.#cruisePace, pace);
    }
    return this.#cruisePace !== undefined;
  }

  /** Silences the ride while paused. The next `update` starts it again. */
  pause(): void {
    this.#output.stopRide();
  }

  /** Forgets the session, so that the next one starts fresh. */
  end(): void {
    this.#output.stopRide();
    this.#mode = 'riding';
    this.#remarkStep = -1;
    this.#cruisePace = undefined;
  }
}
