import type { Vec3 } from '../core/pose';
import type { PhysicsBodyHandle, PhysicsWorld } from '../physics/physicsWorld';
import type { Surface } from '../world/testBlock';
import {
  groundHeight,
  isPaved,
  obstacleTriangles,
  terrainTriangles,
  type Triangles,
} from './chunkGeometry';
import { ChunkStreamer, type StreamingConfig, type StreamingCounts } from './chunkStreamer';
import { chunkId, type ChunkData, type ChunkEntry, type MapManifest } from './mapData';

const BARRIER_THICKNESS = 1;
/** Above the highest and below the lowest ground, so that no jump clears a barrier. */
const BARRIER_MARGIN = 60;

/** Where the ridden world ends for now: next to missing chunks and at the edge of the map. */
export interface Barrier {
  readonly id: string;
  readonly center: Readonly<Vec3>;
  readonly size: Readonly<Vec3>;
  /** Points on the ground along the barrier. */
  readonly line: readonly Readonly<Vec3>[];
}

/** Draws what the ground manager puts into the world. Each call returns how to undo it. */
export interface GroundView {
  addChunk(entry: ChunkEntry, data: ChunkData, terrain: Triangles): () => void;
  addBarrier(barrier: Barrier): () => void;
}

const SIDES = [
  { name: 'east', column: 1, row: 0 },
  { name: 'west', column: -1, row: 0 },
  { name: 'north', column: 0, row: 1 },
  { name: 'south', column: 0, row: -1 },
] as const;

/** Grid position of a point on one side of a chunk, along one axis. */
function alongEdge(direction: number, index: number, cells: number): number {
  if (direction === 0) {
    return index;
  }
  return direction > 0 ? cells : 0;
}

/**
 * The solid ground around the player: colliders for loaded chunks, and barriers wherever the next
 * chunk is missing. Nobody can ride or fall into a part of the map that is not there.
 */
export class StreamedGround {
  readonly #physics: PhysicsWorld;
  readonly #manifest: MapManifest;
  readonly #view: GroundView;
  readonly #streamer: ChunkStreamer<ChunkData>;
  readonly #active = new Map<string, ChunkData>();
  readonly #barriers = new Map<string, () => void>();

  constructor(options: {
    physics: PhysicsWorld;
    manifest: MapManifest;
    config: StreamingConfig;
    view: GroundView;
    load: (entry: ChunkEntry, signal: AbortSignal) => Promise<ChunkData>;
  }) {
    this.#physics = options.physics;
    this.#manifest = options.manifest;
    this.#view = options.view;
    this.#streamer = new ChunkStreamer({
      chunks: options.manifest.chunks,
      chunkSize: options.manifest.chunkSize,
      config: options.config,
      load: options.load,
      activate: (entry, data) => this.#addChunk(entry, data),
      onChange: () => {
        this.#updateBarriers();
      },
    });
  }

  get barriers(): number {
    return this.#barriers.size;
  }

  counts(): StreamingCounts {
    return this.#streamer.counts();
  }

  /** Loads the surroundings before the ride starts. Rejects if the chunk at the position fails. */
  fill(x: number, z: number, distance: number): Promise<void> {
    return this.#streamer.fill(x, z, distance);
  }

  update(x: number, z: number, now: number): void {
    this.#streamer.update(x, z, now);
  }

  surfaceAt({ x, z }: Readonly<Vec3>): Surface {
    const { chunkSize } = this.#manifest;
    const column = Math.floor(x / chunkSize);
    const row = Math.floor(z / chunkSize);
    const data = this.#active.get(chunkId(column, row));
    return data && isPaved(data, chunkSize, x - column * chunkSize, z - row * chunkSize)
      ? 'road'
      : 'grass';
  }

  isLoaded(x: number, z: number): boolean {
    const { chunkSize } = this.#manifest;
    return this.#active.has(chunkId(Math.floor(x / chunkSize), Math.floor(z / chunkSize)));
  }

  /** Height of the bare ground. Only where it is loaded. */
  heightAt(x: number, z: number): number {
    const { chunkSize, terrainStep } = this.#manifest;
    const [column, row] = [Math.floor(x / chunkSize), Math.floor(z / chunkSize)];
    const data = this.#active.get(chunkId(column, row));
    if (!data) {
      throw new Error(`The ground at ${x}, ${z} is not loaded`);
    }
    return groundHeight(data, chunkSize, terrainStep, x - column * chunkSize, z - row * chunkSize);
  }

  dispose(): void {
    this.#streamer.dispose();
    for (const remove of this.#barriers.values()) {
      remove();
    }
    this.#barriers.clear();
  }

  #addChunk(entry: ChunkEntry, data: ChunkData): () => void {
    const { chunkSize, terrainStep } = this.#manifest;
    const position = { x: entry.column * chunkSize, y: 0, z: entry.row * chunkSize };
    const terrain = terrainTriangles(data, chunkSize, terrainStep);
    const bodies: PhysicsBodyHandle[] = [terrain, obstacleTriangles(data)]
      .filter((triangles) => triangles !== undefined)
      .map((triangles) =>
        this.#physics.createBody({ shape: { kind: 'mesh', ...triangles }, mass: null, position }),
      );
    const removeView = this.#view.addChunk(entry, data, terrain);
    this.#active.set(entry.id, data);
    return () => {
      this.#active.delete(entry.id);
      removeView();
      for (const body of bodies) {
        body.dispose();
      }
    };
  }

  #updateBarriers(): void {
    const wanted = new Map<string, Barrier>();
    for (const { id, column, row } of this.#streamer.activeChunks()) {
      for (const side of SIDES) {
        if (!this.#streamer.isActive(column + side.column, row + side.row)) {
          const barrier = this.#barrierAt(`${id}:${side.name}`, column, row, side);
          wanted.set(barrier.id, barrier);
        }
      }
    }
    for (const [id, remove] of this.#barriers) {
      if (!wanted.has(id)) {
        remove();
        this.#barriers.delete(id);
      }
    }
    for (const [id, barrier] of wanted) {
      if (!this.#barriers.has(id)) {
        this.#barriers.set(id, this.#addBarrier(barrier));
      }
    }
  }

  #barrierAt(
    id: string,
    column: number,
    row: number,
    side: { readonly column: number; readonly row: number },
  ): Barrier {
    const { chunkSize, lowest, highest } = this.#manifest;
    // Inside the loaded chunk, so that it stands on solid ground.
    const reach = (chunkSize - BARRIER_THICKNESS) / 2;
    return {
      id,
      center: {
        x: (column + 0.5) * chunkSize + side.column * reach,
        y: (lowest + highest) / 2,
        z: (row + 0.5) * chunkSize + side.row * reach,
      },
      line: this.#edgeLine(id, column, row, side),
      size: {
        x: side.column === 0 ? chunkSize : BARRIER_THICKNESS,
        y: highest - lowest + 2 * BARRIER_MARGIN,
        z: side.row === 0 ? chunkSize : BARRIER_THICKNESS,
      },
    };
  }

  #edgeLine(
    id: string,
    column: number,
    row: number,
    side: { readonly column: number; readonly row: number },
  ): Vec3[] {
    const { chunkSize, terrainStep } = this.#manifest;
    const { heights = [] } = this.#active.get(chunkId(column, row)) ?? {};
    const cells = chunkSize / terrainStep;
    return Array.from({ length: cells + 1 }, (_, index) => {
      const c = alongEdge(side.column, index, cells);
      const r = alongEdge(side.row, index, cells);
      const height = heights[r * (cells + 1) + c];
      if (height === undefined) {
        throw new Error(`No ground below barrier ${id}`);
      }
      return {
        x: column * chunkSize + c * terrainStep - side.column * BARRIER_THICKNESS,
        y: height / 100,
        z: row * chunkSize + r * terrainStep - side.row * BARRIER_THICKNESS,
      };
    });
  }

  #addBarrier(barrier: Barrier): () => void {
    const body = this.#physics.createBody({
      shape: { kind: 'box', size: barrier.size },
      mass: null,
      position: barrier.center,
    });
    const removeView = this.#view.addBarrier(barrier);
    return () => {
      removeView();
      body.dispose();
    };
  }
}
