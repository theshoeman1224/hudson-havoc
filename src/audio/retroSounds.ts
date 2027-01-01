import type { Surface } from '../world/testBlock';

export type SoundName =
  | 'jump'
  | 'trick'
  | 'landing'
  | 'success'
  | 'launch'
  | 'discovery'
  | 'crash'
  | 'bump'
  | 'squish'
  | 'horn'
  | 'small-horn'
  | 'big-horn'
  | 'quack-horn'
  | 'jingle-horn'
  | 'chatter'
  | 'boing'
  | 'turbo'
  | 'gulp'
  | 'hiccup'
  | 'munch'
  | 'plop'
  | 'recovery';

/** Loudness per sound, balanced by measurement so that none of them sticks out. */
const LEVELS: Readonly<Record<SoundName | 'motor' | 'rolling', number>> = {
  jump: 1.08,
  trick: 1.4,
  landing: 1.07,
  success: 1.53,
  launch: 0.73,
  discovery: 1.4,
  crash: 0.76,
  bump: 1.52,
  squish: 1.62,
  horn: 1,
  'small-horn': 1.1,
  'big-horn': 0.52,
  'quack-horn': 1,
  'jingle-horn': 1.15,
  chatter: 1.1,
  boing: 1.3,
  turbo: 1,
  gulp: 1,
  hiccup: 1,
  munch: 1,
  plop: 1,
  recovery: 1.47,
  // 10% below the measured balance: a lasting hum tires the ear sooner than an effect.
  motor: 0.441,
  rolling: 0.49,
};

/** Exponential ramps cannot reach zero. */
const SILENCE = 1e-4;
const ATTACK_SECONDS = 0.004;
const NOISE_SECONDS = 2;

function createLowpass(output: AudioNode, frequency: number): BiquadFilterNode {
  const filter = output.context.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = frequency;
  filter.connect(output);
  return filter;
}

function createGain(output: AudioNode, value: number): GainNode {
  const gain = output.context.createGain();
  gain.gain.value = value;
  gain.connect(output);
  return gain;
}

/** A gain that jumps to `peak` and then fades out. */
function createEnvelope(output: AudioNode, at: number, peak: number, seconds: number): GainNode {
  const envelope = createGain(output, 0);
  envelope.gain.setValueAtTime(SILENCE, at);
  envelope.gain.exponentialRampToValueAtTime(peak, at + ATTACK_SECONDS);
  envelope.gain.exponentialRampToValueAtTime(SILENCE, at + seconds);
  return envelope;
}

interface Beep {
  readonly from: number;
  readonly to?: number;
  readonly seconds: number;
  readonly peak: number;
  readonly lowpass?: number;
}

/** A square wave that glides between two frequencies. */
function beep(output: AudioNode, at: number, options: Beep): void {
  const { from, to = from, seconds, peak, lowpass = 5000 } = options;
  const oscillator = output.context.createOscillator();
  oscillator.type = 'square';
  oscillator.frequency.setValueAtTime(from, at);
  oscillator.frequency.exponentialRampToValueAtTime(to, at + seconds);
  oscillator.connect(createEnvelope(createLowpass(output, lowpass), at, peak, seconds));
  oscillator.start(at);
  oscillator.stop(at + seconds + 0.05);
}

function melody(
  output: AudioNode,
  at: number,
  notes: readonly number[],
  spacing: number,
  peak: number,
): void {
  notes.forEach((from, index) => {
    beep(output, at + index * spacing, { from, seconds: spacing * 1.15, peak });
  });
}

const noiseBuffers = new WeakMap<BaseAudioContext, Map<number, AudioBuffer>>();

/** Repeatable noise. Holding each value for several samples makes it coarse, like old consoles. */
function noiseBuffer(context: BaseAudioContext, hold: number): AudioBuffer {
  let buffers = noiseBuffers.get(context);
  if (!buffers) {
    buffers = new Map();
    noiseBuffers.set(context, buffers);
  }
  let buffer = buffers.get(hold);
  if (!buffer) {
    buffer = context.createBuffer(1, context.sampleRate * NOISE_SECONDS, context.sampleRate);
    const samples = buffer.getChannelData(0);
    let seed = 12345;
    let value = 0;
    for (let i = 0; i < samples.length; i += 1) {
      if (i % hold === 0) {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        value = seed / 0x40000000 - 1;
      }
      samples[i] = value;
    }
    buffers.set(hold, buffer);
  }
  return buffer;
}

function createNoise(output: AudioNode, hold: number): AudioBufferSourceNode {
  const source = output.context.createBufferSource();
  source.buffer = noiseBuffer(output.context, hold);
  source.loop = true;
  source.connect(output);
  return source;
}

interface Burst {
  readonly from: number;
  readonly to?: number;
  readonly seconds: number;
  readonly peak: number;
  readonly hold: number;
}

/** Noise through a closing filter. */
function burst(output: AudioNode, at: number, options: Burst): void {
  const { from, to = from, seconds, peak, hold } = options;
  const filter = createLowpass(createEnvelope(output, at, peak, seconds), from);
  filter.frequency.setValueAtTime(from, at);
  filter.frequency.exponentialRampToValueAtTime(to, at + seconds);
  const source = createNoise(filter, hold);
  source.start(at, (at * 0.37) % 1);
  source.stop(at + seconds + 0.05);
}

const RECIPES: Readonly<Record<SoundName, (output: AudioNode, at: number) => void>> = {
  jump: (output, at) => {
    beep(output, at, { from: 190, to: 880, seconds: 0.24, peak: 0.3, lowpass: 6000 });
  },
  trick: (output, at) => {
    beep(output, at, { from: 330, to: 740, seconds: 0.11, peak: 0.26 });
    beep(output, at + 0.09, { from: 440, to: 1100, seconds: 0.16, peak: 0.26 });
  },
  success: (output, at) => {
    melody(output, at, [659, 880, 1319], 0.065, 0.26);
  },
  launch: (output, at) => {
    beep(output, at, { from: 1568, seconds: 0.35, peak: 0.18, lowpass: 7000 });
    beep(output, at + 0.03, { from: 110, to: 1320, seconds: 0.5, peak: 0.28 });
  },
  discovery: (output, at) => {
    melody(output, at, [523, 659, 784, 1047, 784, 1047, 1568], 0.085, 0.26);
  },
  landing: (output, at) => {
    beep(output, at, { from: 220, to: 55, seconds: 0.13, peak: 0.36, lowpass: 3000 });
    burst(output, at, { from: 5000, seconds: 0.09, peak: 0.4, hold: 10 });
  },
  crash: (output, at) => {
    burst(output, at, { from: 7000, to: 500, seconds: 0.85, peak: 0.65, hold: 14 });
    melody(output, at, [440, 370, 311, 262, 220, 185, 156, 131], 0.085, 0.24);
  },
  bump: (output, at) => {
    melody(output, at, [330, 220], 0.05, 0.32);
  },
  squish: (output, at) => {
    melody(output, at, [494, 587, 494, 587, 494], 0.045, 0.22);
  },
  horn: (output, at) => {
    for (const start of [at, at + 0.17]) {
      beep(output, start, { from: 392, seconds: 0.14, peak: 0.2, lowpass: 2600 });
      beep(output, start, { from: 494, seconds: 0.14, peak: 0.2, lowpass: 2600 });
    }
  },
  // Meep meep.
  'small-horn': (output, at) => {
    for (const start of [at, at + 0.13]) {
      beep(output, start, { from: 740, seconds: 0.09, peak: 0.2, lowpass: 3600 });
      beep(output, start, { from: 932, seconds: 0.09, peak: 0.2, lowpass: 3600 });
    }
  },
  // One long, grumpy note.
  'big-horn': (output, at) => {
    for (const from of [196, 247, 294]) {
      beep(output, at, { from, to: from * 0.97, seconds: 0.5, peak: 0.17, lowpass: 1800 });
    }
  },
  // Somebody squeezes a rubber pickle.
  'quack-horn': (output, at) => {
    for (const start of [at, at + 0.16, at + 0.32]) {
      beep(output, start, { from: 523, to: 262, seconds: 0.11, peak: 0.3, lowpass: 1500 });
    }
  },
  // An invented ice cream tune, in a hurry.
  'jingle-horn': (output, at) => {
    melody(output, at, [784, 988, 1175, 988, 1319, 1175], 0.075, 0.2);
  },
  // Somebody small with a lot to say.
  chatter: (output, at) => {
    melody(output, at, [587, 740, 659, 880, 622, 784, 523], 0.07, 0.2);
  },
  // A spring: down with the hit, and then up and up.
  boing: (output, at) => {
    beep(output, at, { from: 330, to: 98, seconds: 0.1, peak: 0.3, lowpass: 4000 });
    [196, 294, 440].forEach((from, index) => {
      const start = at + 0.09 + index * 0.1;
      beep(output, start, { from, to: from * 2.4, seconds: 0.13, peak: 0.26, lowpass: 5000 });
    });
  },
  // Two gulps of fuel, and off.
  turbo: (output, at) => {
    beep(output, at, { from: 165, to: 247, seconds: 0.08, peak: 0.25, lowpass: 2000 });
    beep(output, at + 0.1, { from: 185, to: 277, seconds: 0.08, peak: 0.25, lowpass: 2000 });
    beep(output, at + 0.22, { from: 110, to: 1175, seconds: 0.55, peak: 0.24, lowpass: 4500 });
  },
  // Gulp, gulp, gulp, aah.
  gulp: (output, at) => {
    for (const [index, from] of [196, 220, 247].entries()) {
      const start = at + index * 0.13;
      beep(output, start, { from, to: from * 0.6, seconds: 0.09, peak: 0.3, lowpass: 1400 });
    }
    beep(output, at + 0.42, { from: 440, to: 330, seconds: 0.3, peak: 0.16, lowpass: 1800 });
  },
  hiccup: (output, at) => {
    beep(output, at, { from: 330, to: 880, seconds: 0.07, peak: 0.3, lowpass: 3500 });
    beep(output, at + 0.09, { from: 523, to: 294, seconds: 0.06, peak: 0.22, lowpass: 2500 });
  },
  // Crunch, crunch, crunch.
  munch: (output, at) => {
    for (const start of [at, at + 0.15, at + 0.3]) {
      beep(output, start, { from: 294, to: 131, seconds: 0.05, peak: 0.3, lowpass: 2400 });
      beep(output, start + 0.05, { from: 196, to: 98, seconds: 0.05, peak: 0.24, lowpass: 1600 });
    }
  },
  // A short trombone with bad manners, and then the plop.
  plop: (output, at) => {
    for (let index = 0; index < 9; index += 1) {
      const from = 130 - index * 6 + (index % 2) * 16;
      beep(output, at + index * 0.045, { from, seconds: 0.055, peak: 0.34, lowpass: 900 });
    }
    beep(output, at + 0.5, { from: 523, to: 147, seconds: 0.11, peak: 0.34, lowpass: 2200 });
  },
  recovery: (output, at) => {
    melody(output, at, [262, 330, 392, 523, 659, 784], 0.07, 0.26);
  },
};

/** Schedules one sound effect. Its nodes free themselves when it ends. */
export function playRetroSound(
  output: AudioNode,
  name: SoundName,
  at: number,
  strength: number,
): void {
  RECIPES[name](createGain(output, LEVELS[name] * strength), at);
}

const MOTOR_NOTES = 14;
const MOTOR_LOWEST_HZ = 65.4;
const MOTOR_NOTES_PER_OCTAVE = 8;
/** How far past the midpoint between two notes the speed must go, so that they do not flutter. */
const MOTOR_NOTE_MARGIN = 0.15;
const STANDSTILL = 0.01;

/** The sounds that last as long as the ride: a stepped motor tone and rolling noise. */
export class RetroRideLoop {
  readonly #context: BaseAudioContext;
  readonly #motorVolume: GainNode;
  readonly #motorGain: GainNode;
  readonly #rollingGain: GainNode;
  readonly #rollingFilter: BiquadFilterNode;
  readonly #oscillators: readonly [root: OscillatorNode, fifth: OscillatorNode];
  readonly #noise: AudioBufferSourceNode;
  #note = -1;

  constructor(output: AudioNode) {
    const { context } = output;
    this.#context = context;
    this.#motorVolume = createGain(createGain(output, LEVELS.motor), 1);
    this.#motorGain = createGain(createLowpass(this.#motorVolume, 2600), 0);
    const root = context.createOscillator();
    const fifth = context.createOscillator();
    root.type = 'square';
    fifth.type = 'square';
    root.connect(this.#motorGain);
    fifth.connect(createGain(this.#motorGain, 0.5));
    this.#oscillators = [root, fifth];

    this.#rollingGain = createGain(createGain(output, LEVELS.rolling), 0);
    this.#rollingFilter = context.createBiquadFilter();
    this.#rollingFilter.type = 'bandpass';
    this.#rollingFilter.frequency.value = 500;
    this.#rollingFilter.Q.value = 0.6;
    this.#rollingFilter.connect(this.#rollingGain);
    this.#noise = createNoise(this.#rollingFilter, 24);
    for (const source of [...this.#oscillators, this.#noise]) {
      source.start();
    }
  }

  /** `motor` and `rolling` go from 0 (silent) to 1 (top speed). */
  update(motor: number, rolling: number, surface: Surface, motorVolume: number): void {
    const now = this.#context.currentTime;
    // Slow enough to sound like easing off, not like a switch.
    this.#motorVolume.gain.setTargetAtTime(motorVolume, now, 0.25);
    if (Math.abs(motor * MOTOR_NOTES - this.#note) > 0.5 + MOTOR_NOTE_MARGIN || this.#note < 0) {
      this.#note = Math.round(motor * MOTOR_NOTES);
      const frequency = MOTOR_LOWEST_HZ * 2 ** (this.#note / MOTOR_NOTES_PER_OCTAVE);
      this.#oscillators[0].frequency.setValueAtTime(frequency, now);
      this.#oscillators[1].frequency.setValueAtTime(frequency * 1.5, now);
    }
    this.#motorGain.gain.setTargetAtTime(motor < STANDSTILL ? 0 : 0.1 + 0.04 * motor, now, 0.03);
    // Grass swallows the bright part of the noise.
    const brightness = surface === 'grass' ? 0.4 : 1;
    this.#rollingFilter.frequency.setTargetAtTime((500 + 1100 * rolling) * brightness, now, 0.08);
    this.#rollingGain.gain.setTargetAtTime(0.2 * rolling, now, 0.04);
  }

  /** Fades out quickly and releases every node. */
  dispose(): void {
    const now = this.#context.currentTime;
    for (const { gain } of [this.#motorGain, this.#rollingGain]) {
      gain.cancelScheduledValues(now);
      gain.setTargetAtTime(0, now, 0.03);
    }
    for (const source of [...this.#oscillators, this.#noise]) {
      source.stop(now + 0.3);
    }
  }
}
