import type { Surface } from '../world/testBlock';
import { playRetroSound, RetroRideLoop, type SoundName } from './retroSounds';
import type { SoundOutput } from './rideSounds';

export interface SoundSettings {
  /** From 0 to 100. */
  readonly volume: number;
  readonly muted: boolean;
}

/** Browsers only allow sound after one of these. A finger counts when it lifts, not before. */
const UNLOCKING_EVENTS = ['pointerup', 'touchend', 'click', 'keydown'] as const;
const LOUDEST_GAIN = 1.2;
/** Makes the slider feel even; hearing is not linear. */
const VOLUME_CURVE = 1.6;

/**
 * Owns the browser's audio. Sounds are dropped, not queued, whenever audio cannot be heard:
 * before the first tap or key press, in the background, and while muted. If audio is not
 * available at all, the game stays silent.
 */
export class SoundPlayer implements SoundOutput {
  #settings: SoundSettings;
  #context: AudioContext | undefined;
  #master: GainNode | undefined;
  /** Carries the effects, so that they can be cut off together. */
  #effects: GainNode | undefined;
  #loop: RetroRideLoop | undefined;
  #isVisible = document.visibilityState !== 'hidden';
  #isBroken = false;

  constructor(settings: SoundSettings) {
    this.#settings = settings;
    for (const type of UNLOCKING_EVENTS) {
      // Repeated on purpose: phones can take audio away again, e.g. for a call.
      window.addEventListener(type, this.#unlock, { capture: true, passive: true });
    }
    document.addEventListener('visibilitychange', () => {
      this.#isVisible = document.visibilityState !== 'hidden';
      void this.#sync();
    });
  }

  /** True when a sound played now would be heard. */
  get isAudible(): boolean {
    return this.#context?.state === 'running' && this.#isWanted;
  }

  changeSettings(settings: SoundSettings): void {
    this.#settings = settings;
    if (this.#context) {
      this.#master?.gain.setTargetAtTime(this.#gain, this.#context.currentTime, 0.02);
    }
    void this.#sync();
  }

  /** Lets the player hear the chosen volume. */
  async preview(): Promise<void> {
    await this.#sync();
    this.play('jump');
  }

  play(name: SoundName, strength = 1, delaySeconds = 0): void {
    if (this.#context && this.#master && this.isAudible) {
      if (!this.#effects) {
        this.#effects = this.#context.createGain();
        this.#effects.connect(this.#master);
      }
      playRetroSound(this.#effects, name, this.#context.currentTime + delaySeconds, strength);
    }
  }

  setRide(motor: number, rolling: number, surface: Surface, motorVolume: number): void {
    if (!this.#master || !this.isAudible) {
      return;
    }
    this.#loop ??= new RetroRideLoop(this.#master);
    this.#loop.update(motor, rolling, surface, motorVolume);
  }

  stopRide(): void {
    this.#loop?.dispose();
    this.#loop = undefined;
  }

  readonly #unlock = (): void => {
    if (!this.#context && !this.#isBroken) {
      try {
        this.#open();
      } catch (error) {
        console.warn('Playing without sound', error);
        this.#isBroken = true;
      }
    }
    void this.#sync();
  };

  #open(): void {
    const context = new AudioContext({ latencyHint: 'interactive' });
    // Keeps several sounds at once from distorting.
    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -8;
    limiter.ratio.value = 8;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.15;
    limiter.connect(context.destination);
    this.#master = context.createGain();
    this.#master.gain.value = this.#gain;
    this.#master.connect(limiter);
    this.#context = context;
  }

  /** Runs the audio hardware only while something can be heard. */
  async #sync(): Promise<void> {
    const context = this.#context;
    if (!context) {
      return;
    }
    try {
      if (!this.#isWanted) {
        // Suspending freezes sounds midway; without this, their rest would play much later.
        this.stopRide();
        this.#effects?.disconnect();
        this.#effects = undefined;
        await context.suspend();
      } else if (context.state !== 'running') {
        await context.resume();
      }
    } catch {
      // The browser refused for now; the next tap or key press tries again.
    }
  }

  get #isWanted(): boolean {
    return this.#isVisible && this.#gain > 0;
  }

  get #gain(): number {
    const { volume, muted } = this.#settings;
    return muted ? 0 : (volume / 100) ** VOLUME_CURVE * LOUDEST_GAIN;
  }
}
