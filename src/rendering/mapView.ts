import { Material } from '@babylonjs/core/Materials/material';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import type { Triangles } from '../geography/chunkGeometry';
import { buildChunkMesh } from '../geography/chunkMesh';
import type { ChunkData, ChunkEntry, MapManifest } from '../geography/mapData';
import type { Barrier, GroundView } from '../geography/streamedGround';
import { createGroundGrain } from './groundGrain';

const FENCE_HEIGHT = 1.3;
const FENCE_COLORS = [
  [0.95, 0.93, 0.88],
  [0.9, 0.38, 0.28],
] as const;

/** Draws the loaded part of a generated map: one mesh per chunk and one per fence. */
export class MapView implements GroundView {
  readonly #scene: Scene;
  readonly #manifest: MapManifest;
  readonly #ground: StandardMaterial;
  readonly #fence: StandardMaterial;

  constructor(scene: Scene, manifest: MapManifest) {
    this.#scene = scene;
    this.#manifest = manifest;
    this.#ground = new StandardMaterial('map', scene);
    this.#ground.specularColor = Color3.Black();
    this.#ground.diffuseTexture = createGroundGrain(scene);
    this.#ground.sideOrientation = Material.CounterClockWiseSideOrientation;
    this.#fence = new StandardMaterial('fence', scene);
    this.#fence.specularColor = Color3.Black();
    this.#fence.backFaceCulling = false;
  }

  addChunk({ id, column, row }: ChunkEntry, chunk: ChunkData, terrain: Triangles): () => void {
    const { chunkSize, terrainStep } = this.#manifest;
    const data = new VertexData();
    Object.assign(data, buildChunkMesh(chunk, terrain, chunkSize, terrainStep));
    return this.#addMesh(`chunk ${id}`, data, this.#ground, column * chunkSize, row * chunkSize);
  }

  /** A low fence along the ground; the collider behind it is much higher. */
  addBarrier({ id, line }: Barrier): () => void {
    const positions: number[] = [];
    const normals: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];
    line.slice(1).forEach((to, index) => {
      const from = line[index] ?? to;
      const first = positions.length / 3;
      for (const [{ x, y, z }, height] of [
        [from, -0.3],
        [to, -0.3],
        [to, FENCE_HEIGHT],
        [from, FENCE_HEIGHT],
      ] as const) {
        positions.push(x, y + height, z);
        normals.push(0, 1, 0);
        colors.push(...(FENCE_COLORS[index % 2] ?? FENCE_COLORS[0]), 1);
      }
      indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
    });
    const data = new VertexData();
    Object.assign(data, { positions, normals, colors, indices });
    return this.#addMesh(`fence ${id}`, data, this.#fence, 0, 0);
  }

  #addMesh(name: string, data: VertexData, material: Material, x: number, z: number): () => void {
    const mesh = new Mesh(name, this.#scene);
    data.applyToMesh(mesh);
    mesh.material = material;
    mesh.position.set(x, 0, z);
    mesh.isPickable = false;
    mesh.freezeWorldMatrix();
    return () => {
      // The material is shared and stays.
      mesh.dispose();
    };
  }
}
