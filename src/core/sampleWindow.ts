export interface SampleSummary {
  readonly count: number;
  readonly mean: number;
  readonly p95: number;
  readonly max: number;
}

/** Fixed-capacity ring of recent measurements; recording never allocates. */
export class SampleWindow {
  readonly #samples: Float64Array;
  #next = 0;
  #count = 0;

  constructor(capacity: number) {
    if (!Number.isInteger(capacity) || capacity < 1) {
      throw new RangeError('capacity must be a positive integer');
    }
    this.#samples = new Float64Array(capacity);
  }

  record(value: number): void {
    this.#samples[this.#next] = value;
    this.#next = (this.#next + 1) % this.#samples.length;
    this.#count = Math.min(this.#count + 1, this.#samples.length);
  }

  /** Fraction of samples greater than `limit`, or 0 when empty. */
  shareAbove(limit: number): number {
    if (this.#count === 0) {
      return 0;
    }
    return (
      this.#samples.slice(0, this.#count).filter((value) => value > limit).length / this.#count
    );
  }

  /** Nearest-rank percentile summary. Returns zeros when nothing has been recorded. */
  summarize(): SampleSummary {
    if (this.#count === 0) {
      return { count: 0, mean: 0, p95: 0, max: 0 };
    }
    const sorted = this.#samples.slice(0, this.#count).sort();
    const at = (index: number): number => sorted[index] ?? 0;
    return {
      count: this.#count,
      mean: sorted.reduce((sum, value) => sum + value, 0) / this.#count,
      p95: at(Math.ceil(this.#count * 0.95) - 1),
      max: at(this.#count - 1),
    };
  }
}
