import { SampleWindow, type SampleSummary } from './sampleWindow';

export interface FrameSummary {
  /** Time between displayed frames, in milliseconds. */
  readonly frame: SampleSummary;
  /** Main-thread time spent simulating and submitting one frame, in milliseconds. */
  readonly work: SampleSummary;
  /** Time spent on one fixed step of rider and physics simulation, in milliseconds. */
  readonly step: SampleSummary;
  /** Share of frames slower than 30 FPS, from 0 to 1. */
  readonly slowShare: number;
}

/** Slightly over 1/30 s, so that a steady 30 FPS display does not count as slow. */
const SLOW_FRAME_MS = 35;

/** Collects frame timings over a sliding window. */
export class FrameRecorder {
  readonly #frame: SampleWindow;
  readonly #work: SampleWindow;
  readonly #step: SampleWindow;

  constructor(capacity: number) {
    this.#frame = new SampleWindow(capacity);
    this.#work = new SampleWindow(capacity);
    this.#step = new SampleWindow(capacity);
  }

  recordFrame(milliseconds: number): void {
    this.#frame.record(milliseconds);
  }

  recordWork(milliseconds: number): void {
    this.#work.record(milliseconds);
  }

  recordStep(milliseconds: number): void {
    this.#step.record(milliseconds);
  }

  summarize(): FrameSummary {
    return {
      frame: this.#frame.summarize(),
      work: this.#work.summarize(),
      step: this.#step.summarize(),
      slowShare: this.#frame.shareAbove(SLOW_FRAME_MS),
    };
  }
}
