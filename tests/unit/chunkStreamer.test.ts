import { beforeEach, describe, expect, it } from 'vitest';
import { ChunkStreamer, type StreamingConfig } from '../../src/geography/chunkStreamer';
import type { ChunkEntry } from '../../src/geography/mapData';

const SIZE = 100;
const CONFIG: StreamingConfig = {
  loadDistance: 50,
  unloadDistance: 80,
  maxDownloads: 2,
  retrySeconds: 2,
  maxRetrySeconds: 10,
};
/** A row of ten chunks along the x axis. */
const CHUNKS = Array.from({ length: 10 }, (_, column): ChunkEntry => ({
  id: `${column}_0`,
  column,
  row: 0,
  file: `${column}.json`,
}));

interface Download {
  readonly id: string;
  readonly signal: AbortSignal;
  readonly succeed: () => void;
  readonly fail: () => void;
}

let downloads: Download[];
let world: Set<string>;
let log: string[];
let streamer: ChunkStreamer<string>;

beforeEach(() => {
  downloads = [];
  world = new Set();
  log = [];
  streamer = new ChunkStreamer<string>({
    chunks: CHUNKS,
    chunkSize: SIZE,
    config: CONFIG,
    load: ({ id }, signal) =>
      new Promise((resolve, reject) => {
        downloads.push({
          id,
          signal,
          succeed: () => {
            resolve(`data ${id}`);
          },
          fail: () => {
            reject(new Error(`no ${id}`));
          },
        });
      }),
    activate: ({ id }, data) => {
      expect(data).toBe(`data ${id}`);
      expect(world.has(id)).toBe(false);
      world.add(id);
      log.push(`+${id}`);
      return () => {
        world.delete(id);
        log.push(`-${id}`);
      };
    },
    onChange: () => {
      log.push('change');
    },
  });
});

const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));
const idsOf = (list: readonly Download[]): string[] => list.map(({ id }) => id);

/** Answers every open download until nothing more happens. */
async function stayAt(x: number, now = 0): Promise<void> {
  for (let round = 0; round < 12; round += 1) {
    streamer.update(x, 50, now);
    for (const { succeed } of downloads.splice(0)) succeed();
    await settle();
  }
}

describe('ChunkStreamer', () => {
  it('loads nearby chunks, nearest first, a few at a time', async () => {
    streamer.update(355, 50, 0);
    // 255 to 405 is in reach: chunk 3, then 4 (45 m away); chunk 2 is 55 m away.
    expect(idsOf(downloads)).toEqual(['3_0', '4_0']);
    await stayAt(355);
    expect([...world].sort()).toEqual(['3_0', '4_0']);
    expect(streamer.counts()).toEqual({ active: 2, loading: 0, failed: 0 });
  });

  it('adds at most one chunk per update', async () => {
    streamer.update(350, 50, 0);
    for (const { succeed } of downloads) succeed();
    await settle();
    expect(world.size).toBe(0);
    streamer.update(350, 50, 0);
    expect(world.size).toBe(1);
  });

  it('keeps chunks a little longer than it would load them', async () => {
    await stayAt(355);
    await stayAt(325);
    expect(world.has('4_0')).toBe(true);
    await stayAt(315);
    expect(world.has('4_0')).toBe(false);
    log = [];
    // Moving back and forth inside the gap changes nothing.
    await stayAt(340);
    await stayAt(325);
    expect(log).toEqual([]);
  });

  it('holds a limited number of chunks on a long ride and removes each one it added', async () => {
    for (let x = 0; x <= 1000; x += 20) {
      await stayAt(x);
      expect(world.size).toBeLessThanOrEqual(3);
      expect(world.has(`${Math.min(Math.floor(x / SIZE), 9)}_0`)).toBe(true);
    }
    streamer.dispose();
    expect(world.size).toBe(0);
    const added = log.filter((line) => line.startsWith('+')).length;
    expect(log.filter((line) => line.startsWith('-'))).toHaveLength(added);
  });

  it('cancels a download that is no longer needed and ignores its late result', async () => {
    streamer.update(50, 50, 0);
    const [first] = downloads;
    streamer.update(950, 50, 0);
    expect(first?.signal.aborted).toBe(true);
    first?.succeed();
    await settle();
    streamer.update(950, 50, 0);
    expect(world.has('0_0')).toBe(false);
    // Coming back asks again.
    streamer.update(50, 50, 0);
    expect(idsOf(downloads).filter((id) => id === '0_0')).toHaveLength(2);
  });

  it('tries a failed chunk again after growing pauses', async () => {
    const attempts: number[] = [];
    for (let now = 0; now <= 40; now += 1) {
      streamer.update(40, 50, now);
      for (const download of downloads.splice(0)) {
        attempts.push(now);
        download.fail();
      }
      await settle();
      expect(streamer.isActive(0, 0)).toBe(false);
    }
    expect(attempts).toEqual([0, 2, 6, 14, 24, 34]);
    expect(streamer.counts().failed).toBe(1);
    await stayAt(40, 60);
    expect(world.has('0_0')).toBe(true);
    expect(streamer.counts().failed).toBe(0);
  });

  it('fills the surroundings at once, reporting a single change', async () => {
    const filled = streamer.fill(150, 50, 60);
    expect(idsOf(downloads)).toEqual(['0_0', '1_0', '2_0']);
    downloads[0]?.fail();
    downloads[1]?.succeed();
    downloads[2]?.succeed();
    await filled;
    expect(log).toEqual(['+1_0', '+2_0', 'change']);
  });

  it('cannot start where the ground is missing', async () => {
    const filled = streamer.fill(150, 50, 60);
    downloads[0]?.succeed();
    downloads[1]?.fail();
    downloads[2]?.succeed();
    await expect(filled).rejects.toThrow('no 1_0');
  });

  it('does nothing after disposal, even when downloads finish later', async () => {
    streamer.update(50, 50, 0);
    streamer.dispose();
    expect(downloads.every(({ signal }) => signal.aborted)).toBe(true);
    for (const { succeed } of downloads) succeed();
    await settle();
    streamer.update(50, 50, 1);
    expect(log).toEqual([]);
  });

  it('rejects distances that would make chunks flicker', () => {
    const create = (): unknown =>
      new ChunkStreamer<string>({
        chunks: CHUNKS,
        chunkSize: SIZE,
        config: { ...CONFIG, unloadDistance: 50 },
        load: () => Promise.resolve(''),
        activate: () => () => undefined,
        onChange: () => undefined,
      });
    expect(create).toThrow(RangeError);
  });
});
