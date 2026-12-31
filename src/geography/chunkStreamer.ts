import { chunkId, type ChunkEntry } from './mapData';

export interface StreamingConfig {
  /** Chunks closer than this are loaded, in meters. */
  readonly loadDistance: number;
  /** Chunks farther than this are dropped. The gap keeps chunks from flickering at the border. */
  readonly unloadDistance: number;
  readonly maxDownloads: number;
  /** Wait after a failed download; doubles with every further failure. */
  readonly retrySeconds: number;
  readonly maxRetrySeconds: number;
}

interface ChunkState<T> {
  readonly entry: ChunkEntry;
  status: 'waiting' | 'loading' | 'loaded' | 'active';
  download?: AbortController | undefined;
  data?: T | undefined;
  release?: (() => void) | undefined;
  failures: number;
  retryAt: number;
}

export interface StreamingCounts {
  readonly active: number;
  readonly loading: number;
  readonly failed: number;
}

/**
 * Keeps the chunks around the player in the world. It decides what to load and when, and leaves
 * downloading and building to its owner. A chunk that cannot be loaded stays inactive and is
 * tried again; the owner must keep the player out of it.
 */
export class ChunkStreamer<T> {
  readonly #size: number;
  readonly #config: StreamingConfig;
  readonly #load: (entry: ChunkEntry, signal: AbortSignal) => Promise<T>;
  readonly #activate: (entry: ChunkEntry, data: T) => () => void;
  readonly #onChange: () => void;
  readonly #chunks: ReadonlyMap<string, ChunkState<T>>;
  #isDisposed = false;

  constructor(options: {
    chunks: readonly ChunkEntry[];
    chunkSize: number;
    config: StreamingConfig;
    load: (entry: ChunkEntry, signal: AbortSignal) => Promise<T>;
    /** Puts a chunk into the world and returns how to take it out again. */
    activate: (entry: ChunkEntry, data: T) => () => void;
    /** Called after chunks were added or removed. */
    onChange: () => void;
  }) {
    const { loadDistance, unloadDistance, maxDownloads } = options.config;
    if (!(loadDistance >= 0 && unloadDistance > loadDistance && maxDownloads >= 1)) {
      throw new RangeError('Chunks must unload farther away than they load');
    }
    this.#size = options.chunkSize;
    this.#config = options.config;
    this.#load = options.load;
    this.#activate = options.activate;
    this.#onChange = options.onChange;
    this.#chunks = new Map(
      options.chunks.map((entry) => [
        entry.id,
        { entry, status: 'waiting', failures: 0, retryAt: 0 },
      ]),
    );
  }

  isActive(column: number, row: number): boolean {
    return this.#chunks.get(chunkId(column, row))?.status === 'active';
  }

  activeChunks(): ChunkEntry[] {
    return [...this.#chunks.values()]
      .filter(({ status }) => status === 'active')
      .map(({ entry }) => entry);
  }

  counts(): StreamingCounts {
    const states = [...this.#chunks.values()];
    return {
      active: states.filter(({ status }) => status === 'active').length,
      loading: states.filter(({ status }) => status === 'loading').length,
      failed: states.filter(({ status, failures }) => status === 'waiting' && failures > 0).length,
    };
  }

  /** Loads everything within `distance` at once. Rejects if the chunk at the position fails. */
  async fill(x: number, z: number, distance: number): Promise<void> {
    const near = [...this.#chunks.values()].filter(
      (chunk) => chunk.status === 'waiting' && this.#distanceTo(chunk.entry, x, z) <= distance,
    );
    const failures = await Promise.all(near.map((chunk) => this.#download(chunk, 0)));
    if (this.#isDisposed) {
      return;
    }
    const isHere = ({ entry }: ChunkState<T>): boolean => this.#distanceTo(entry, x, z) === 0;
    const failure = failures.find((_, index) => near[index] && isHere(near[index]));
    if (failure !== undefined) {
      throw failure instanceof Error ? failure : new Error('The map could not be loaded');
    }
    let hasChanged = false;
    for (const chunk of near) {
      hasChanged = this.#start(chunk) || hasChanged;
    }
    if (hasChanged) {
      this.#onChange();
    }
  }

  /** Call regularly with the player's position. `now` is in seconds and never goes back. */
  update(x: number, z: number, now: number): void {
    if (this.#isDisposed) {
      return;
    }
    const { loadDistance, unloadDistance, maxDownloads } = this.#config;
    const wanted: { chunk: ChunkState<T>; distance: number }[] = [];
    let downloads = 0;
    let hasChanged = false;
    for (const chunk of this.#chunks.values()) {
      const distance = this.#distanceTo(chunk.entry, x, z);
      if (distance > unloadDistance) {
        hasChanged = this.#drop(chunk) || hasChanged;
      } else if (distance <= loadDistance || chunk.status === 'loaded') {
        wanted.push({ chunk, distance });
      }
      downloads += chunk.status === 'loading' ? 1 : 0;
    }
    wanted.sort((a, b) => a.distance - b.distance);
    // Building a chunk takes time, so at most one per call.
    const next = wanted.find(({ chunk }) => chunk.status === 'loaded');
    if (next) {
      hasChanged = this.#start(next.chunk) || hasChanged;
    }
    for (const { chunk } of wanted) {
      if (downloads >= maxDownloads) {
        break;
      }
      if (chunk.status === 'waiting' && now >= chunk.retryAt) {
        void this.#download(chunk, now);
        downloads += 1;
      }
    }
    if (hasChanged) {
      this.#onChange();
    }
  }

  dispose(): void {
    this.#isDisposed = true;
    for (const chunk of this.#chunks.values()) {
      this.#drop(chunk);
    }
  }

  /** Resolves to the error, if any. */
  async #download(chunk: ChunkState<T>, now: number): Promise<unknown> {
    const download = new AbortController();
    chunk.status = 'loading';
    chunk.download = download;
    try {
      const data = await this.#load(chunk.entry, download.signal);
      if (chunk.download === download) {
        chunk.download = undefined;
        chunk.data = data;
        chunk.status = 'loaded';
        chunk.failures = 0;
      }
      return undefined;
    } catch (error) {
      if (chunk.download === download) {
        const { retrySeconds, maxRetrySeconds } = this.#config;
        chunk.download = undefined;
        chunk.status = 'waiting';
        chunk.retryAt = now + Math.min(retrySeconds * 2 ** chunk.failures, maxRetrySeconds);
        chunk.failures += 1;
      }
      return error ?? new Error('Unknown download error');
    }
  }

  #start(chunk: ChunkState<T>): boolean {
    if (chunk.status !== 'loaded' || chunk.data === undefined) {
      return false;
    }
    chunk.release = this.#activate(chunk.entry, chunk.data);
    chunk.data = undefined;
    chunk.status = 'active';
    return true;
  }

  /** Returns whether the chunk was part of the world. */
  #drop(chunk: ChunkState<T>): boolean {
    const wasActive = chunk.status === 'active';
    chunk.download?.abort();
    chunk.release?.();
    chunk.download = undefined;
    chunk.release = undefined;
    chunk.data = undefined;
    chunk.status = 'waiting';
    return wasActive;
  }

  /** Meters from a position to the nearest point of a chunk; 0 inside. */
  #distanceTo({ column, row }: ChunkEntry, x: number, z: number): number {
    const beyond = (value: number, index: number): number =>
      Math.max(index * this.#size - value, value - (index + 1) * this.#size, 0);
    return Math.hypot(beyond(x, column), beyond(z, row));
  }
}
