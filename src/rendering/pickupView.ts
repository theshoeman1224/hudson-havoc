import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import '@babylonjs/core/Meshes/instancedMesh';
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import type { PickupKind } from '../pickups/pickup';
import type { LivePickup } from '../pickups/pickups';
import { buildPickup } from './pickupModels';

const FLOAT_HEIGHT = 0.95;
const BOB = 0.14;
/** In radians per second. */
const BOB_RATE = 3;
const TURN_RATE = 2.2;
/** Objects grow into view and shrink when they are taken, this fast. */
const GROW_SECONDS = 0.3;

interface Shown {
  readonly mesh: InstancedMesh;
  readonly y: number;
  size: number;
  isGone: boolean;
}

/** Draws objects to pick up, floating and turning. Equal ones share a mesh and a draw call. */
export class PickupView {
  readonly #scene: Scene;
  readonly #material: StandardMaterial;
  readonly #models = new Map<PickupKind, Mesh>();
  readonly #shown = new Map<string, Shown>();
  #seconds = 0;

  constructor(scene: Scene) {
    this.#scene = scene;
    this.#material = new StandardMaterial('pickups', scene);
    this.#material.specularColor = new Color3(0.2, 0.2, 0.2);
    // Brighter than the world around them, to be seen from afar.
    this.#material.emissiveColor = new Color3(0.35, 0.35, 0.35);
  }

  draw(pickups: readonly LivePickup[], seconds: number): void {
    this.#seconds += seconds;
    const gone = new Set(this.#shown.keys());
    for (const pickup of pickups) {
      gone.delete(pickup.id);
      this.#show(pickup).isGone = false;
    }
    for (const [id, shown] of this.#shown) {
      shown.isGone ||= gone.has(id);
      shown.size = Math.min(shown.size + ((shown.isGone ? -1 : 1) * seconds) / GROW_SECONDS, 1);
      if (shown.size <= 0 && shown.isGone) {
        shown.mesh.dispose();
        this.#shown.delete(id);
        continue;
      }
      const { mesh, y, size } = shown;
      const phase = this.#seconds + mesh.position.x;
      mesh.position.y = y + FLOAT_HEIGHT + Math.sin(phase * BOB_RATE) * BOB;
      mesh.rotation.y = phase * TURN_RATE;
      mesh.scaling.setAll(Math.max(size, 0.01));
    }
  }

  #show({ id, kind, x, y, z }: LivePickup): Shown {
    let shown = this.#shown.get(id);
    if (!shown) {
      let model = this.#models.get(kind);
      if (!model) {
        model = buildPickup(this.#scene, this.#material, kind);
        model.isVisible = false;
        this.#models.set(kind, model);
      }
      const mesh = model.createInstance(id);
      mesh.isPickable = false;
      mesh.position.set(x, y, z);
      shown = { mesh, y, size: 0, isGone: false };
      this.#shown.set(id, shown);
    }
    return shown;
  }
}
