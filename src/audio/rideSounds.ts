import type { GameEvent } from '../core/gameEvent';
import type { RiderMode } from '../player/riderSimulation';
import type { Surface } from '../world/testBlock';
import type { SoundName } from './retroSounds';

/** What the sound rules need from an audio player. */
export interface SoundOutput {
  /** `strength` goes from 0 to 1. */
  play(name: SoundName, strength?: number, delaySeconds?: number): void;
  /** Sets the lasting sounds; 0 is silent and 1 is top speed. */
  setRide(motor: number, rolling: number, surface: Surface): void;
  stopRide(): void;
}

export interface RideSoundState {
  readonly mode: RiderMode;
  readonly grounded: boolean;
  /** In m/s; negative while reversing. */
  readonly speed: number;
  readonly surface: Surface;
}

export interface RideSoundConfig {
  readonly maxSpeed: number;
  /** The motor revs up by this share of top speed while the wheels are off the ground. */
  readonly airRev: number;
  /** Time in the air for the loudest landing. */
  readonly loudLandingSeconds: number;
  /** Time in the air from which the foam suit squishes on landing. */
  readonly squishLandingSeconds: number;
  /** Impulse of the loudest bump into a loose object, in N·s. */
  readonly loudBumpImpulse: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** Decides which sound the ride makes when. Knows nothing about browsers or synthesis. */
export class RideSounds {
  readonly #output: SoundOutput;
  readonly #config: RideSoundConfig;
  #mode: RiderMode = 'riding';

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
        if (event.airSeconds >= squishLandingSeconds) {
          this.#output.play('squish', 1, 0.08);
        }
        break;
      case 'bumped':
        if (event.into === 'wall') {
          this.#output.play('squish');
        } else {
          this.#output.play('bump', clamp(event.impulse / loudBumpImpulse, 0.4, 1));
        }
        break;
      case 'crashed':
        this.#output.play('crash');
        break;
      case 'recovered':
        // Already heard when the rider got up; see `update`.
        break;
    }
  }

  /** Call once per drawn frame. */
  update({ mode, grounded, speed, surface }: RideSoundState): void {
    if (mode === 'recovering' && this.#mode === 'crashed') {
      this.#output.play('recovery');
    }
    this.#mode = mode;
    const pace = mode === 'riding' ? Math.min(Math.abs(speed) / this.#config.maxSpeed, 1) : 0;
    const isFlying = mode === 'riding' && !grounded;
    this.#output.setRide(
      isFlying ? Math.min(pace + this.#config.airRev, 1) : pace,
      isFlying ? 0 : pace,
      surface,
    );
  }

  /** Silences the ride while paused. The next `update` starts it again. */
  pause(): void {
    this.#output.stopRide();
  }

  /** Forgets the session, so that the next one starts fresh. */
  end(): void {
    this.#output.stopRide();
    this.#mode = 'riding';
  }
}
