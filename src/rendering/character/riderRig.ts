// Registers Mesh.createInstance; required for the deep-import build.
import '@babylonjs/core/Meshes/instancedMesh';
import type { Material } from '@babylonjs/core/Materials/material';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import type { Appearance } from '../../config/costumes';
import type { Vec3 } from '../../core/pose';
import { solveTwoBone } from '../../core/twoBone';
import { SKELETON, type RiderPose } from '../../player/riderAnimator';
import { buildRiderParts, type RiderParts } from './riderParts';

const DOWN = new Vector3(0, -1, 0);
const { hips: HIPS } = SKELETON;

interface Limb {
  readonly upper: AbstractMesh;
  readonly lower: AbstractMesh;
}

interface Side {
  readonly sign: -1 | 1;
  readonly arm: Limb;
  readonly leg: Limb;
  readonly shoe: AbstractMesh;
}

/**
 * The shared character: one skeleton of rigid parts, with replaceable meshes. Hands and feet
 * go where the pose wants them, and elbows and knees follow.
 */
export class RiderRig {
  /** Position this node on the ground between the wheels. */
  readonly root: TransformNode;
  readonly #scene: Scene;
  readonly #material: Material;
  /** Upper body: costume and head, turning around the hips. */
  readonly #body: TransformNode;
  #parts: RiderParts;
  #sides: readonly [Side, Side];
  readonly #from = new Vector3();
  readonly #joint = new Vector3();
  readonly #end = new Vector3();
  readonly #direction = new Vector3();
  readonly #bodyTurn = new Quaternion();
  readonly #bend: Vec3 = { x: 0, y: 0, z: 0 };
  #appearance: Appearance;

  constructor(scene: Scene, material: Material, appearance: Appearance) {
    this.#scene = scene;
    this.#material = material;
    this.root = new TransformNode('rider-rig', scene);
    this.#body = new TransformNode('rider-body', scene);
    this.#body.parent = this.root;
    this.#appearance = appearance;
    this.#parts = buildRiderParts(scene, material, appearance);
    this.#sides = this.#attach(this.#parts);
    this.setShocked(false);
  }

  /** Rebuild only on a selection change. The parent pose and material survive the swap. */
  setAppearance(appearance: Appearance): boolean {
    if (
      appearance.character === this.#appearance.character &&
      appearance.costume === this.#appearance.costume
    )
      return false;
    const shocked = this.#parts.shock.isVisible;
    // Disposing the source meshes also releases their right-side instances.
    for (const mesh of Object.values(this.#parts) as Mesh[]) mesh.dispose();
    this.#appearance = appearance;
    this.#parts = buildRiderParts(this.#scene, this.#material, appearance);
    this.#sides = this.#attach(this.#parts);
    this.setShocked(shocked);
    return true;
  }

  #attach({
    body,
    head,
    smile,
    shock,
    upperArm,
    forearm,
    thigh,
    shin,
    shoe,
  }: RiderParts): readonly [Side, Side] {
    for (const mesh of [body, head, smile, shock]) {
      mesh.parent = this.#body;
    }
    const attach = <T extends AbstractMesh>(mesh: T): T => {
      mesh.parent = this.root;
      mesh.rotationQuaternion = Quaternion.Identity();
      return mesh;
    };
    const other = (mesh: Mesh): AbstractMesh => attach(mesh.createInstance(`${mesh.name}-right`));
    return [
      {
        sign: -1,
        arm: { upper: attach(upperArm), lower: attach(forearm) },
        leg: { upper: attach(thigh), lower: attach(shin) },
        shoe: attach(shoe),
      },
      {
        sign: 1,
        arm: { upper: other(upperArm), lower: other(forearm) },
        leg: { upper: other(thigh), lower: other(shin) },
        shoe: other(shoe),
      },
    ];
  }

  setShocked(isShocked: boolean): void {
    this.#parts.smile.isVisible = !isShocked;
    this.#parts.shock.isVisible = isShocked;
  }

  /** `flatFeet` keeps the soles on the deck; otherwise shoes follow the shins. */
  apply(pose: RiderPose, flatFeet: boolean): void {
    this.#body.position.set(HIPS.x, HIPS.y - pose.crouch, HIPS.z);
    this.#body.rotation.set(pose.pitch, 0, -pose.roll);
    Quaternion.RotationYawPitchRollToRef(0, pose.pitch, -pose.roll, this.#bodyTurn);
    for (const [index, side] of this.#sides.entries()) {
      const { sign, arm, leg, shoe } = side;
      this.#from.set(sign * SKELETON.shoulderX, SKELETON.shoulderY - HIPS.y, -HIPS.z);
      this.#from.rotateByQuaternionToRef(this.#bodyTurn, this.#from);
      this.#from.addInPlace(this.#body.position);
      // Elbows out, clear of the foam, so that the person inside stays visible.
      this.#setBend(sign, -0.35, 0.1);
      this.#place(arm, pose.hands[index as 0 | 1], SKELETON.upperArm, SKELETON.forearm);

      this.#from.set(sign * SKELETON.hipX, HIPS.y - pose.crouch, HIPS.z);
      this.#setBend(sign * 0.25, 0, 1);
      this.#place(leg, pose.ankles[index as 0 | 1], SKELETON.thigh, SKELETON.shin);
      shoe.position.copyFrom(this.#end);
      if (flatFeet || !leg.lower.rotationQuaternion) {
        shoe.rotationQuaternion?.set(0, 0, 0, 1);
      } else {
        shoe.rotationQuaternion?.copyFrom(leg.lower.rotationQuaternion);
      }
    }
  }

  #setBend(x: number, y: number, z: number): void {
    this.#bend.x = x;
    this.#bend.y = y;
    this.#bend.z = z;
  }

  #place({ upper, lower }: Limb, target: Vec3, upperLength: number, lowerLength: number): void {
    solveTwoBone(this.#from, target, this.#bend, upperLength, lowerLength, this.#joint, this.#end);
    this.#aim(upper, this.#from, this.#joint);
    this.#aim(lower, this.#joint, this.#end);
  }

  /** Limb models hang down from their joint, so turn "down" towards the next joint. */
  #aim(mesh: AbstractMesh, from: Vector3, to: Vector3): void {
    mesh.position.copyFrom(from);
    to.subtractToRef(from, this.#direction).normalize();
    if (mesh.rotationQuaternion) {
      Quaternion.FromUnitVectorsToRef(DOWN, this.#direction, mesh.rotationQuaternion);
    }
  }
}
