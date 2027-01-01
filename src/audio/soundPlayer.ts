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
/**
 * Audio that does not get going within this time after an input is given up and replaced. Slow
 * devices need more than a second to start, and starting over too early would never end.
 */
const PATIENCE_MS = 3000;
const LOUDEST_GAIN = 1.2;
/** Makes the slider feel even; hearing is not linear. */
const VOLUME_CURVE = 1.6;

/** Safari's Audio Session API. Other browsers do without. */
interface WithAudioSession {
  readonly audioSession?: { type: string };
}

/**
 * Tells an iPhone what the sound is for. By default, its silent switch mutes games on web pages
 * without a word. The price of "playback" is that it stops music from other apps, so a muted game
 * gives it back.
 */
function claimAudioSession(isWanted: boolean): void {
  const { audioSession } = navigator as WithAudioSession;
  if (audioSession) {
    audioSession.type = isWanted ? 'playback' : 'auto';
  }
}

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
  /**
   * The page was in the background, or a call came in. Safari may then claim that audio is running
   * although nothing is heard, so the next input starts over with a new context.
   */
  #isSuspect = false;
  /** When an input first asked for audio that is still not running. */
  #askedAt: number | undefined;
  /** When the audio clock was last seen to move on, and its time then. */
  #clock: { readonly at: number; readonly audio: number } | undefined;

  constructor(settings: SoundSettings) {
    this.#settings = settings;
    for (const type of UNLOCKING_EVENTS) {
      // Repeated on purpose: phones can take audio away again, e.g. for a call.
      window.addEventListener(type, this.#unlock, { capture: true, passive: true });
    }
    document.addEventListener('visibilitychange', () => {
      this.#isVisible = document.visibilityState !== 'hidden';
      this.#isSuspect ||= !this.#isVisible;
      void this.#sync();
    });
  }

  /** True when sound is turned on but the browser still waits for a tap. */
  get needsTap(): boolean {
    return this.#isWanted && !this.#isBroken && this.#context?.state !== 'running';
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
    const now = performance.now();
    if (this.#context && this.#isWanted && this.#isStuck(this.#context, now)) {
      this.#close(this.#context);
    }
    if (!this.#context && !this.#isBroken) {
      try {
        this.#open();
      } catch (error) {
        console.warn('Playing without sound', error);
        this.#isBroken = true;
      }
    }
    void this.#sync();
    if (this.#isWanted && this.#context?.state !== 'running') {
      this.#askedAt ??= now;
    }
  };

  /** Whether earlier inputs could not get this audio going again. */
  #isStuck({ state, currentTime }: AudioContext, now: number): boolean {
    if (this.#isSuspect) {
      return true;
    }
    if (state !== 'running') {
      this.#clock = undefined;
      return this.#askedAt !== undefined && now - this.#askedAt > PATIENCE_MS;
    }
    if (this.#clock?.audio !== currentTime) {
      this.#clock = { at: now, audio: currentTime };
    }
    return now - this.#clock.at > PATIENCE_MS;
  }

  #close(context: AudioContext): void {
    this.stopRide();
    this.#effects = undefined;
    this.#master = undefined;
    this.#context = undefined;
    this.#isSuspect = false;
    this.#askedAt = undefined;
    this.#clock = undefined;
    context.close().catch(() => {
      // It is out of use either way.
    });
  }

  #open(): void {
    // Before the context exists, or Safari may keep the old kind for it.
    claimAudioSession(this.#isWanted);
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
    this.#isSuspect = false;
    context.addEventListener('statechange', () => {
      if (context !== this.#context) {
        return;
      }
      if (context.state === 'running') {
        this.#askedAt = undefined;
      } else if ((context.state as string) === 'interrupted') {
        // Only Safari has this state, e.g. during a call.
        this.#isSuspect = true;
      }
    });
  }

  /** Runs the audio hardware only while something can be heard. */
  async #sync(): Promise<void> {
    const context = this.#context;
    if (!context) {
      return;
    }
    claimAudioSession(this.#isWanted);
    try {
      if (!this.#isWanted) {
        this.#askedAt = undefined;
        this.#clock = undefined;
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
