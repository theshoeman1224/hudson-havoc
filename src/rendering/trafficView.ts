import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import type { Vehicle } from '../traffic/trafficSimulation';
import { buildVehicle } from './vehicleModels';
import { applyPose } from './worldView';

/** Draws the vehicles that exist right now. Equal ones share a mesh and a draw call. */
export class TrafficView {
  readonly #scene: Scene;
  readonly #material: StandardMaterial;
  readonly #models = new Map<string, Mesh>();
  readonly #drawn = new Map<number, InstancedMesh>();

  constructor(scene: Scene) {
    this.#scene = scene;
    this.#material = new StandardMaterial('vehicles', scene);
    this.#material.specularColor = Color3.Black();
  }

  draw(vehicles: readonly Vehicle[], alpha: number): void {
    const gone = new Set(this.#drawn.keys());
    for (const vehicle of vehicles) {
      gone.delete(vehicle.id);
      applyPose(this.#meshOf(vehicle), vehicle.track.interpolate(alpha));
    }
    for (const id of gone) {
      this.#drawn.get(id)?.dispose();
      this.#drawn.delete(id);
    }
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
