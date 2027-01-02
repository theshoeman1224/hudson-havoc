import type { Vec3 } from '../core/pose';

/** A line to drive along. */
export class Path {
  readonly length: number;
  /** In m/s. */
  readonly speed: number;
  readonly #points: Float32Array;
  readonly #distances: Float32Array;

  /** `points` holds x, y and z of each corner, in meters. */
  constructor(points: Float32Array, speed: number) {
    const count = points.length / 3;
    if (!Number.isInteger(count) || count < 2 || !points.every(Number.isFinite)) {
      throw new RangeError('A path needs at least two complete points');
    }
    if (!Number.isFinite(speed) || speed <= 0) {
      throw new RangeError('A path needs a speed');
    }
    this.#points = points;
    this.#distances = new Float32Array(count);
    for (let index = 1; index < count; index += 1) {
      const at = index * 3;
      const [x = 0, y = 0, z = 0, u = 0, v = 0, w = 0] = points.subarray(at - 3, at + 3);
      this.#distances[index] = (this.#distances[index - 1] ?? 0) + Math.hypot(u - x, v - y, w - z);
    }
    this.length = this.#distances[count - 1] ?? 0;
    if (!Number.isFinite(this.length) || this.length <= 0) {
      throw new RangeError('A path needs a length');
    }
    this.speed = speed;
  }

  /** Copies the point this far along the path. Outside of it, the first or last piece goes on. */
  readPoint(distance: number, out: Vec3): void {
    const distances = this.#distances;
    let low = 0;
    let high = distances.length - 1;
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if ((distances[middle] ?? 0) <= distance) {
        low = middle;
      } else {
        high = middle;
      }
    }
    const start = distances[low] ?? 0;
    const span = (distances[high] ?? 0) - start;
    const share = span > 0 ? (distance - start) / span : 0;
    const blend = (axis: number): number => {
      const from = this.#points[low * 3 + axis] ?? 0;
      return from + ((this.#points[high * 3 + axis] ?? 0) - from) * share;
    };
    out.x = blend(0);
    out.y = blend(1);
    out.z = blend(2);
  }
}

/** One direction of a street, up to the next junction. */
export interface Lane {
  readonly path: Path;
  readonly turns: readonly Turn[];
}

/** The way through a junction, from one lane to another. */
export interface Turn {
  readonly path: Path;
  readonly to: Lane;
  /** Lower goes first. */
  readonly priority: number;
  /** Turns that nobody may be on at the same time. */
  readonly conflicts: ReadonlySet<Turn>;
}

export interface LaneGraph {
  readonly lanes: readonly Lane[];
}

const CENTIMETERS = 0.01;

type Json = Readonly<Record<string, unknown>>;

function fail(problem: string): never {
  throw new Error(`Invalid lanes: ${problem}`);
}

function readList(value: unknown, name: string): readonly Json[] {
  return Array.isArray(value) &&
    value.every((item: unknown) => typeof item === 'object' && item !== null)
    ? (value as readonly Json[])
    : fail(`${name} must be a list`);
}

function readIntegers(value: unknown, name: string): readonly number[] {
  return Array.isArray(value) && value.every(Number.isSafeInteger)
    ? (value as readonly number[])
    : fail(`${name} must be whole numbers`);
}

function readPath({ points, speed }: Json): Path {
  const [centimeters = 0] = readIntegers([speed], 'speed');
  return new Path(
    Float32Array.from(readIntegers(points, 'points'), (value) => value * CENTIMETERS),
    centimeters * CENTIMETERS,
  );
}

function pick<T>(items: readonly T[], index: number): T {
  return items[index] ?? fail(`there is no number ${index}`);
}

/** Reads the lanes made by tools/world-generator, where everything refers to others by number. */
export function parseLaneGraph(value: unknown, version: number): LaneGraph {
  if (typeof value !== 'object' || value === null) {
    return fail('expected an object');
  }
  const data = value as Json;
  if (data.version !== version) {
    return fail(`version ${String(data.version)} is not supported`);
  }
  const laneData = readList(data.lanes, 'lanes');
  const turnData = readList(data.turns, 'turns');
  // Lanes and turns refer to each other, so fill them in after creating all of them.
  const lanes = laneData.map((lane) => ({ path: readPath(lane), turns: [] as Turn[] }));
  const turns = turnData.map((turn) => {
    const [to = -1, priority = 0] = readIntegers([turn.to, turn.priority], 'turn');
    return { path: readPath(turn), to: pick(lanes, to), priority, conflicts: new Set<Turn>() };
  });
  laneData.forEach((lane, index) => {
    for (const turn of readIntegers(lane.turns, 'turns')) {
      pick(lanes, index).turns.push(pick(turns, turn));
    }
  });
  turnData.forEach((turn, index) => {
    const own = pick(turns, index);
    for (const other of readIntegers(turn.conflicts, 'conflicts')) {
      own.conflicts.add(pick(turns, other));
      // Whoever comes second has to notice, so it must hold both ways.
      pick(turns, other).conflicts.add(own);
    }
    if (own.conflicts.has(own)) {
      fail('a turn conflicts with itself');
    }
  });
  return { lanes };
}
