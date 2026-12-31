import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateCapsule } from '@babylonjs/core/Meshes/Builders/capsuleBuilder';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder';
import { CreateTube } from '@babylonjs/core/Meshes/Builders/tubeBuilder';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import type { Material } from '@babylonjs/core/Materials/material';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';

export type Point = readonly [x: number, y: number, z: number];

/** A vertical capsule; `depth` flattens or thickens it front to back. */
export interface Pill {
  readonly x?: number;
  readonly z?: number;
  readonly bottom: number;
  readonly top: number;
  readonly radius: number;
  readonly depth?: number;
}

/** Builds one mesh out of colored primitives, so a whole model costs a single draw call. */
export class Sculptor {
  readonly #scene: Scene;
  readonly #parts: Mesh[] = [];

  constructor(scene: Scene) {
    this.#scene = scene;
  }

  ball(color: string, at: Point, diameter: number, stretch: Point = [1, 1, 1], segments = 8): this {
    const mesh = CreateSphere('part', { diameter, segments }, this.#scene);
    mesh.scaling.set(...stretch);
    return this.#add(mesh, color, at);
  }

  box(color: string, at: Point, [width, height, depth]: Point): this {
    return this.#add(CreateBox('part', { width, height, depth }, this.#scene), color, at);
  }

  /** A disc-shaped wheel that rolls forwards. */
  wheel(color: string, at: Point, diameter: number, width: number): this {
    const mesh = CreateCylinder('part', { diameter, height: width, tessellation: 20 }, this.#scene);
    mesh.rotation.z = Math.PI / 2;
    return this.#add(mesh, color, at);
  }

  /** An upright ring facing forwards. */
  ring(color: string, at: Point, diameter: number, thickness: number): this {
    const mesh = CreateTorus('part', { diameter, thickness, tessellation: 24 }, this.#scene);
    mesh.rotation.x = Math.PI / 2;
    return this.#add(mesh, color, at);
  }

  pill(color: string, { x = 0, z = 0, bottom, top, radius, depth = 1 }: Pill): this {
    const mesh = CreateCapsule(
      'part',
      { radius, height: top - bottom, tessellation: 20, capSubdivisions: 6 },
      this.#scene,
    );
    mesh.scaling.z = depth;
    return this.#add(mesh, color, [x, (bottom + top) / 2, z]);
  }

  /** A tube through all points, with rounded ends. */
  cord(color: string, points: readonly Point[], radius: number, sides = 8): this {
    const path = points.map((point) => new Vector3(...point));
    this.#add(CreateTube('part', { path, radius, tessellation: sides }, this.#scene), color);
    for (const end of [points.at(0), points.at(-1)]) {
      if (end) {
        this.ball(color, end, radius * 2, [1, 1, 1], 4);
      }
    }
    return this;
  }

  /** A closed round body whose thickness varies along a path. */
  loaf(color: string, points: readonly Point[], radii: readonly number[], depth: number): this {
    const path = points.map((point) => new Vector3(...point));
    const mesh = CreateTube(
      'part',
      { path, radiusFunction: (index) => radii[index] ?? 0, tessellation: 24 },
      this.#scene,
    );
    mesh.scaling.z = depth;
    return this.#add(mesh, color);
  }

  /** Merges everything, moved so that `origin` becomes the mesh's own origin. */
  finish(name: string, material: Material, origin: Point = [0, 0, 0]): Mesh {
    const mesh = Mesh.MergeMeshes(this.#parts, true);
    if (!mesh) {
      throw new Error(`Nothing to merge into ${name}`);
    }
    this.#parts.length = 0;
    mesh.name = name;
    mesh.position.set(-origin[0], -origin[1], -origin[2]);
    mesh.bakeCurrentTransformIntoVertices();
    mesh.material = material;
    mesh.isPickable = false;
    return mesh;
  }

  #add(mesh: Mesh, color: string, at: Point = [0, 0, 0]): this {
    mesh.position.set(...at);
    const { r, g, b } = Color3.FromHexString(color);
    const count = mesh.getTotalVertices();
    const colors = new Float32Array(count * 4);
    for (let index = 0; index < count; index += 1) {
      colors.set([r, g, b, 1], index * 4);
    }
    mesh.setVerticesData(VertexBuffer.ColorKind, colors);
    this.#parts.push(mesh);
    return this;
  }
}
