import type { Vec3 } from '../core/pose';

export interface RidePose {
  /** Point on the ground under the rider. */
  readonly foot: Readonly<Vec3>;
  readonly heading: number;
}

/** Remembers recent places where the rider was safely on level ground. */
export class SafePoseHistory {
  readonly #capacity: number;
  readonly #poses: RidePose[] = [];

  constructor(capacity: number) {
    this.#capacity = capacity;
  }

  record(foot: Readonly<Vec3>, heading: number): void {
    this.#poses.unshift({ foot: { ...foot }, heading });
    this.#poses.length = Math.min(this.#poses.length, this.#capacity);
  }

  /** Newest first, with poses at least `clearance` from the crash ahead of closer ones. */
  candidates(crash: Readonly<Vec3>, clearance: number): RidePose[] {
    const isFar = ({ foot }: RidePose): boolean =>
      Math.hypot(foot.x - crash.x, foot.y - crash.y, foot.z - crash.z) >= clearance;
    return [...this.#poses.filter(isFar), ...this.#poses.filter((pose) => !isFar(pose))];
  }
}
