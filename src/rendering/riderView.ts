import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { CreateDisc } from '@babylonjs/core/Meshes/Builders/discBuilder';
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import type { Pose, Vec3 } from '../core/pose';
import type { Rgb, SolidShape } from '../world/testBlock';
import { applyPose, type WorldView } from './worldView';

const SKIN: Rgb = [0.96, 0.78, 0.62];
const SHIRT: Rgb = [0.93, 0.33, 0.36];
const TROUSERS: Rgb = [0.24, 0.3, 0.48];
const HELMET: Rgb = [0.98, 0.82, 0.2];
const METAL: Rgb = [0.2, 0.75, 0.72];
const RUBBER: Rgb = [0.12, 0.13, 0.15];

/** Height of each model's origin above the feet; matches the tumbling bodies. */
const RIDER_ORIGIN_Y = 1.15;
const SCOOTER_ORIGIN_Y = 0.2;
const TILT_RATE = 10;
const MAX_LEAN = 0.45;
const LEAN_PER_TURN = 0.022;
const SHADOW_HEIGHT = 0.04;
const SHADOW_FADE_HEIGHT = 12;

export interface RidingPresentation {
  readonly foot: Readonly<Vec3>;
  readonly heading: number;
  readonly speed: number;
  /** Radians per second, positive to the right. */
  readonly turnRate: number;
  readonly groundNormal: Readonly<Vec3>;
}

/** Primitive placeholder rider and scooter. Art and rigging arrive in M3. */
export class RiderView {
  readonly #root: TransformNode;
  readonly #rider: TransformNode;
  readonly #scooter: TransformNode;
  readonly #arms: readonly InstancedMesh[];
  readonly #shadow: Mesh;
  readonly #shadowMaterial: StandardMaterial;
  #lean = 0;
  #pitch = 0;

  constructor(scene: Scene, world: WorldView) {
    this.#root = new TransformNode('rider-root', scene);
    this.#rider = new TransformNode('rider', scene);
    this.#scooter = new TransformNode('scooter', scene);
    const part = (
      parent: TransformNode,
      kind: SolidShape['kind'],
      size: readonly [number, number, number],
      at: readonly [number, number, number],
      color: Rgb,
    ): InstancedMesh => {
      const mesh = world.addPart(kind, { x: size[0], y: size[1], z: size[2] }, color);
      mesh.parent = parent;
      mesh.position.set(at[0], at[1], at[2]);
      return mesh;
    };

    part(this.#scooter, 'box', [0.24, 0.07, 1], [0, 0, 0], METAL);
    part(this.#scooter, 'sphere', [0.1, 0.28, 0.28], [0, -0.06, 0.56], RUBBER);
    part(this.#scooter, 'sphere', [0.1, 0.28, 0.28], [0, -0.06, -0.56], RUBBER);
    part(this.#scooter, 'box', [0.06, 1, 0.06], [0, 0.48, 0.5], METAL);
    part(this.#scooter, 'box', [0.62, 0.06, 0.06], [0, 0.98, 0.5], RUBBER);

    part(this.#rider, 'box', [0.16, 0.7, 0.2], [-0.1, -0.56, 0.06], TROUSERS);
    part(this.#rider, 'box', [0.16, 0.7, 0.2], [0.1, -0.56, -0.14], TROUSERS);
    part(this.#rider, 'box', [0.44, 0.58, 0.28], [0, 0.06, 0], SHIRT);
    part(this.#rider, 'sphere', [0.36, 0.38, 0.36], [0, 0.52, 0.02], SKIN);
    part(this.#rider, 'sphere', [0.42, 0.3, 0.44], [0, 0.63, 0], HELMET);
    this.#arms = [
      part(this.#rider, 'box', [0.11, 0.11, 0.56], [-0.27, 0.12, 0.26], SHIRT),
      part(this.#rider, 'box', [0.11, 0.11, 0.56], [0.27, 0.12, 0.26], SHIRT),
    ];

    this.#shadowMaterial = new StandardMaterial('rider-shadow', scene);
    this.#shadowMaterial.diffuseColor = Color3.Black();
    this.#shadowMaterial.specularColor = Color3.Black();
    this.#shadow = CreateDisc('rider-shadow', { radius: 0.55, tessellation: 20 }, scene);
    this.#shadow.material = this.#shadowMaterial;
    this.#shadow.rotation.x = Math.PI / 2;
    this.#shadow.isPickable = false;
  }

  showRiding(state: RidingPresentation, seconds: number): void {
    const { foot, heading, groundNormal: normal } = state;
    const blend = 1 - Math.exp(-TILT_RATE * seconds);
    const lean = Math.max(
      -MAX_LEAN,
      Math.min(MAX_LEAN, state.turnRate * state.speed * LEAN_PER_TURN),
    );
    const uphill = -(normal.x * Math.sin(heading) + normal.z * Math.cos(heading));
    this.#lean += (lean - this.#lean) * blend;
    this.#pitch += (Math.atan2(uphill, normal.y) - this.#pitch) * blend;
    this.#root.position.set(foot.x, foot.y, foot.z);
    this.#root.rotation.set(-this.#pitch, heading, -this.#lean);

    this.#attach(this.#rider, RIDER_ORIGIN_Y);
    this.#attach(this.#scooter, SCOOTER_ORIGIN_Y);
    for (const arm of this.#arms) {
      arm.rotation.x = 0;
    }
  }

  /** Shows both models tumbling freely, with flailing arms. */
  showCrashed(rider: Pose, scooter: Pose, crashSeconds: number): void {
    this.#rider.parent = null;
    this.#scooter.parent = null;
    applyPose(this.#rider, rider);
    applyPose(this.#scooter, scooter);
    this.#arms.forEach((arm, index) => {
      arm.rotation.x = Math.sin(crashSeconds * 18 + index * 2) * 1.1;
    });
    this.#lean = 0;
    this.#pitch = 0;
  }

  /** Places the blob shadow that shows where a jump will land. */
  showShadow(x: number, groundY: number | undefined, z: number, height: number): void {
    this.#shadow.isVisible = groundY !== undefined;
    if (groundY !== undefined) {
      this.#shadow.position.set(x, groundY + SHADOW_HEIGHT, z);
      this.#shadowMaterial.alpha = 0.4 * Math.max(0.35, 1 - height / SHADOW_FADE_HEIGHT);
    }
  }

  #attach(node: TransformNode, y: number): void {
    node.parent = this.#root;
    node.position.set(0, y, 0);
    node.rotationQuaternion?.set(0, 0, 0, 1);
  }
}
