import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { CreateDisc } from '@babylonjs/core/Meshes/Builders/discBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import type { CostumeId } from '../config/costumes';
import type { Pose, Vec3 } from '../core/pose';
import { RiderAnimator, SKELETON, type RidingMotion } from '../player/riderAnimator';
import { buildScooter } from './character/riderParts';
import { RiderRig } from './character/riderRig';
import { applyPose } from './worldView';

const TILT_RATE = 10;
const MAX_LEAN = 0.38;
const LEAN_PER_TURN = 0.022;
const SHADOW_HEIGHT = 0.04;
const SHADOW_FADE_HEIGHT = 12;

export interface RidingPresentation extends RidingMotion {
  readonly foot: Readonly<Vec3>;
  readonly heading: number;
  readonly groundNormal: Readonly<Vec3>;
}

/** Heights of the tumbling bodies' centers above the ground, before the crash. */
export interface WreckHeights {
  readonly rider: number;
  readonly scooter: number;
}

/** Draws the rider, scooter and shadow. Holds no game state. */
export class RiderView {
  readonly #root: TransformNode;
  readonly #rider: TransformNode;
  readonly #scooter: TransformNode;
  readonly #rig: RiderRig;
  readonly #bars: Mesh;
  readonly #animator = new RiderAnimator();
  readonly #heights: WreckHeights;
  readonly #shadow: Mesh;
  readonly #shadowMaterial: StandardMaterial;
  #lean = 0;
  #pitch = 0;

  constructor(scene: Scene, costume: CostumeId, heights: WreckHeights) {
    this.#heights = heights;
    this.#root = new TransformNode('rider-root', scene);
    this.#rider = new TransformNode('rider', scene);
    this.#scooter = new TransformNode('scooter', scene);

    const material = new StandardMaterial('character', scene);
    material.specularColor = new Color3(0.06, 0.06, 0.06);
    this.#rig = new RiderRig(scene, material, costume);
    this.#rig.root.parent = this.#rider;
    this.#rig.root.position.y = -heights.rider;
    const { deck, bars } = buildScooter(scene, material);
    this.#bars = bars;
    for (const mesh of [deck, bars]) {
      mesh.parent = this.#scooter;
      mesh.position.y = -heights.scooter;
    }
    bars.position.z = SKELETON.columnZ;

    this.#shadowMaterial = new StandardMaterial('rider-shadow', scene);
    this.#shadowMaterial.diffuseColor = Color3.Black();
    this.#shadowMaterial.specularColor = Color3.Black();
    this.#shadow = CreateDisc('rider-shadow', { radius: 0.55, tessellation: 20 }, scene);
    this.#shadow.material = this.#shadowMaterial;
    this.#shadow.rotation.x = Math.PI / 2;
    this.#shadow.isPickable = false;
  }

  setCostume(costume: CostumeId): void {
    this.#rig.setCostume(costume);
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

    this.#attach(this.#rider, this.#heights.rider);
    this.#attach(this.#scooter, this.#heights.scooter);
    this.#animator.ride(state, seconds);
    this.#rig.setShocked(false);
    this.#applyPose(true);
  }

  /** Shows both models tumbling freely, with flailing arms and legs. */
  showCrashed(rider: Pose, scooter: Pose, crashSeconds: number): void {
    this.#rider.parent = null;
    this.#scooter.parent = null;
    applyPose(this.#rider, rider);
    applyPose(this.#scooter, scooter);
    this.#animator.crash(crashSeconds);
    this.#rig.setShocked(true);
    this.#applyPose(false);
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

  #applyPose(flatFeet: boolean): void {
    const { pose } = this.#animator;
    this.#rig.apply(pose, flatFeet);
    this.#bars.rotation.y = pose.barTurn;
  }

  #attach(node: TransformNode, y: number): void {
    node.parent = this.#root;
    node.position.set(0, y, 0);
    node.rotationQuaternion?.set(0, 0, 0, 1);
  }
}
