import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import '@babylonjs/core/Meshes/instancedMesh';
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import type { Vehicle } from '../traffic/trafficSimulation';
import { buildVehicle } from './vehicleModels';
import { applyPose } from './worldView';

/** A honking vehicle jumps up and down in anger for this long. */
const HONK_SECONDS = 0.45;
const HONK_HEIGHT = 0.22;

/** Draws the vehicles that exist right now. Equal ones share a mesh and a draw call. */
export class TrafficView {
  readonly #scene: Scene;
  readonly #material: StandardMaterial;
  readonly #models = new Map<string, Mesh>();
  readonly #drawn = new Map<number, InstancedMesh>();
  /** Time since the latest honk, by vehicle. */
  readonly #honks = new Map<number, number>();

  constructor(scene: Scene) {
    this.#scene = scene;
    this.#material = new StandardMaterial('vehicles', scene);
    this.#material.specularColor = Color3.Black();
  }

  /** Shows who honks. */
  honk(id: number): void {
    this.#honks.set(id, 0);
  }

  draw(vehicles: readonly Vehicle[], alpha: number, frameSeconds: number): void {
    const gone = new Set(this.#drawn.keys());
    for (const vehicle of vehicles) {
      gone.delete(vehicle.id);
      const mesh = this.#meshOf(vehicle);
      applyPose(mesh, vehicle.track.interpolate(alpha));
      mesh.position.y += this.#hop(vehicle.id, frameSeconds);
    }
    for (const id of gone) {
      this.#drawn.get(id)?.dispose();
      this.#drawn.delete(id);
      this.#honks.delete(id);
    }
  }

  #hop(id: number, frameSeconds: number): number {
    const before = this.#honks.get(id);
    if (before === undefined) {
      return 0;
    }
    const seconds = before + frameSeconds;
    if (seconds >= HONK_SECONDS) {
      this.#honks.delete(id);
      return 0;
    }
    this.#honks.set(id, seconds);
    // Two hops, like the two notes of a horn.
    return Math.abs(Math.sin((seconds / HONK_SECONDS) * 2 * Math.PI)) * HONK_HEIGHT;
  }

  #meshOf({ id, kind, paint }: Vehicle): InstancedMesh {
    let mesh = this.#drawn.get(id);
    if (!mesh) {
      const name = `${kind} ${paint}`;
      let model = this.#models.get(name);
      if (!model) {
        model = buildVehicle(this.#scene, this.#material, kind, paint);
        model.isVisible = false;
        this.#models.set(name, model);
      }
      mesh = model.createInstance(name);
      mesh.isPickable = false;
      this.#drawn.set(id, mesh);
    }
    return mesh;
  }
}
