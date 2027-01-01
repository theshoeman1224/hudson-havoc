import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { CreateDisc } from '@babylonjs/core/Meshes/Builders/discBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import type { Appearance } from '../config/costumes';
import type { Pose, Vec3 } from '../core/pose';
import type { ActiveTrick } from '../scooter/tricks';
import { RiderAnimator, SKELETON, type RidingMotion } from '../player/riderAnimator';
import type { ScooterId } from '../config/scooters';
import { buildFlame } from './pickupModels';
import { buildScooter } from './scooterModels';
import { RiderRig } from './character/riderRig';
import { applyPose } from './worldView';

const TILT_RATE = 10;
const MAX_LEAN = 0.38;
const LEAN_PER_TURN = 0.022;
const SHADOW_HEIGHT = 0.04;
/** Where flames leave the scooter: above the ground, and behind its middle. */
const FLAME_HEIGHT = 0.24;
const FLAME_BACK = 0.7;
const SHADOW_FADE_HEIGHT = 12;

/** Flips and spins turn around this height, roughly the rider's middle. */
const STUNT_PIVOT_Y = 0.95;
/** A trick that ended early on a clean landing still finishes its turn, this fast. */
const FINISH_SECONDS = 0.12;

export interface RidingPresentation extends Omit<RidingMotion, 'tuck'> {
  readonly foot: Readonly<Vec3>;
  readonly heading: number;
  readonly groundNormal: Readonly<Vec3>;
  readonly trick: ActiveTrick | undefined;
  readonly isBoosted: boolean;
}

/** Heights of the tumbling bodies' centers above the ground, before the crash. */
export interface WreckHeights {
  readonly rider: number;
  readonly scooter: number;
}

/** Draws the rider, scooter and shadow. Holds no game state. */
export class RiderView {
  readonly #root: TransformNode;
  /** Turns rider and scooter together. */
  readonly #stunt: TransformNode;
  /** Turns the deck around the steering column. */
  readonly #whip: TransformNode;
  readonly #rider: TransformNode;
  readonly #scooter: TransformNode;
  readonly #rig: RiderRig;
  readonly #material: StandardMaterial;
  #bars: Mesh;
  #deck: Mesh;
  readonly #animator = new RiderAnimator();
  readonly #heights: WreckHeights;
  readonly #shadow: Mesh;
  readonly #shadowMaterial: StandardMaterial;
  /** Comes out of the back of the scooter during a boost. */
  readonly #flame: Mesh;
  #flameSeconds = 0;
  #lean = 0;
  #pitch = 0;
  #trick: ActiveTrick | undefined;

  constructor(scene: Scene, appearance: Appearance, scooter: ScooterId, heights: WreckHeights) {
    this.#heights = heights;
    this.#root = new TransformNode('rider-root', scene);
    this.#stunt = new TransformNode('stunt', scene);
    this.#stunt.parent = this.#root;
    this.#stunt.position.y = STUNT_PIVOT_Y;
    this.#rider = new TransformNode('rider', scene);
    this.#scooter = new TransformNode('scooter', scene);

    const material = new StandardMaterial('character', scene);
    material.specularColor = new Color3(0.06, 0.06, 0.06);
    this.#rig = new RiderRig(scene, material, appearance);
    this.#rig.root.parent = this.#rider;
    this.#rig.root.position.y = -heights.rider;
    this.#material = material;
    const { deck, bars } = buildScooter(scene, material, scooter);
    this.#bars = bars;
    this.#deck = deck;
    this.#whip = new TransformNode('deck-pivot', scene);
    for (const node of [this.#whip, bars]) {
      node.parent = this.#scooter;
      node.position.set(0, -heights.scooter, SKELETON.columnZ);
    }
    deck.parent = this.#whip;
    deck.position.z = -SKELETON.columnZ;

    const fire = new StandardMaterial('flame', scene);
    fire.disableLighting = true;
    fire.emissiveColor = Color3.White();
    this.#flame = buildFlame(scene, fire);
    this.#flame.parent = this.#whip;
    this.#flame.position.set(0, FLAME_HEIGHT, -SKELETON.columnZ - FLAME_BACK);
    this.#flame.setEnabled(false);

    this.#shadowMaterial = new StandardMaterial('rider-shadow', scene);
    this.#shadowMaterial.diffuseColor = Color3.Black();
    this.#shadowMaterial.specularColor = Color3.Black();
    this.#shadow = CreateDisc('rider-shadow', { radius: 0.55, tessellation: 20 }, scene);
    this.#shadow.material = this.#shadowMaterial;
    this.#shadow.rotation.x = Math.PI / 2;
    this.#shadow.isPickable = false;
  }

  setScooter(id: ScooterId): void {
    const { deck, bars } = buildScooter(this.#root.getScene(), this.#material, id);
    deck.parent = this.#whip;
    deck.position.copyFrom(this.#deck.position);
    bars.parent = this.#scooter;
    bars.position.copyFrom(this.#bars.position);
    this.#bars.dispose();
    this.#deck.dispose();
    this.#bars = bars;
    this.#deck = deck;
  }

  setAppearance(appearance: Appearance): boolean {
    return this.#rig.setAppearance(appearance);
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
    const tuck = this.#turnTrick(state.trick, seconds);
    this.#animator.ride({ ...state, tuck }, seconds);
    this.#burn(state.isBoosted, seconds);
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
    this.#burn(false, 0);
    this.#rig.setShocked(true);
    this.#applyPose(false);
    this.#lean = 0;
    this.#pitch = 0;
    this.#trick = undefined;
  }

  /** Places the blob shadow that shows where a jump will land. */
  showShadow(x: number, groundY: number | undefined, z: number, height: number): void {
    this.#shadow.isVisible = groundY !== undefined;
    if (groundY !== undefined) {
      this.#shadow.position.set(x, groundY + SHADOW_HEIGHT, z);
      this.#shadowMaterial.alpha = 0.4 * Math.max(0.35, 1 - height / SHADOW_FADE_HEIGHT);
    }
  }

  #burn(isOn: boolean, seconds: number): void {
    if (this.#flame.isEnabled() !== isOn) {
      this.#flame.setEnabled(isOn);
    }
    this.#flameSeconds += seconds;
    const flicker =
      Math.sin(this.#flameSeconds * 47) * 0.2 + Math.sin(this.#flameSeconds * 71) * 0.15;
    this.#flame.scaling.set(1 - flicker * 0.4, 1 - flicker * 0.4, 1 + flicker);
  }

  /** Turns the models as far as the trick has got, and returns how far the feet are pulled up. */
  #turnTrick(active: ActiveTrick | undefined, seconds: number): number {
    if (active) {
      this.#trick = active;
    } else if (this.#trick) {
      const progress = this.#trick.progress + seconds / FINISH_SECONDS;
      this.#trick = progress < 1 ? { ...this.#trick, progress } : undefined;
    }
    this.#stunt.rotation.setAll(0);
    this.#whip.rotation.setAll(0);
    if (!this.#trick) {
      return 0;
    }
    const { id, direction, progress } = this.#trick;
    // Quick in the middle, so that the start and end are easy to read.
    const angle = direction * 2 * Math.PI * progress * progress * (3 - 2 * progress);
    switch (id) {
      case 'backflip':
        this.#stunt.rotation.x = -Math.abs(angle);
        break;
      case 'frontflip':
        this.#stunt.rotation.x = Math.abs(angle);
        break;
      case 'spin':
        this.#stunt.rotation.y = angle;
        break;
      case 'tailwhip':
        this.#whip.rotation.y = angle;
        break;
    }
    const lift = Math.sin(Math.PI * progress);
    return id === 'tailwhip' ? lift : 0;
  }

  #applyPose(flatFeet: boolean): void {
    const { pose } = this.#animator;
    this.#rig.apply(pose, flatFeet);
    this.#bars.rotation.y = pose.barTurn;
  }

  #attach(node: TransformNode, y: number): void {
    node.parent = this.#stunt;
    node.position.set(0, y - STUNT_PIVOT_Y, 0);
    node.rotationQuaternion?.set(0, 0, 0, 1);
  }
}
