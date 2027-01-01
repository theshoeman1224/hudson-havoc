import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { CreateDisc } from '@babylonjs/core/Meshes/Builders/discBuilder';
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import { SIMULATION } from '../config/gameConfig';
import type { Vec3 } from '../core/pose';
import type { LookId } from '../people/looks';
import { BUILDS, type Person } from '../people/person';
import { postureOf } from '../people/posture';
import { buildPerson, buildStars, LIMBS, type PersonModel } from './personModels';
import { applyPose } from './worldView';

/** Above the thin layers that make up the ground. */
const SHADOW_HEIGHT = 0.03;
/** A shadow is half as wide for somebody this high up, in meters. */
const SHADOW_SHRINK_HEIGHT = 8;
/** Room between a head and what is shown above it, in meters. */
const ABOVE_HEAD = 0.25;
/** In radians per second. */
const STARS_RATE = 6;

interface Figure {
  /** On the ground, facing where the person faces. */
  readonly root: TransformNode;
  /** Moves the whole body, around its middle. */
  readonly body: TransformNode;
  readonly middle: number;
  readonly shadow: InstancedMesh;
  readonly stars: InstancedMesh;
  readonly leftLeg: InstancedMesh;
  readonly rightLeg: InstancedMesh;
  readonly leftArm: InstancedMesh;
  readonly rightArm: InstancedMesh;
}

/** Draws the people who are there right now. */
export class PeopleView {
  readonly #scene: Scene;
  readonly #material: StandardMaterial;
  readonly #shadow: Mesh;
  readonly #stars: Mesh;
  readonly #models = new Map<LookId, PersonModel>();
  readonly #figures = new Map<string, Figure>();
  #seconds = 0;

  constructor(scene: Scene) {
    this.#scene = scene;
    this.#material = new StandardMaterial('people', scene);
    this.#material.specularColor = Color3.Black();
    const dark = new StandardMaterial('people-shadow', scene);
    dark.diffuseColor = Color3.Black();
    dark.specularColor = Color3.Black();
    dark.alpha = 0.3;
    this.#shadow = CreateDisc('people-shadow', { radius: 0.5, tessellation: 14 }, scene);
    this.#shadow.material = dark;
    this.#shadow.isVisible = false;
    this.#shadow.isPickable = false;
    this.#stars = buildStars(scene, this.#material);
  }

  /** Above the head of somebody who is there, also in the air. */
  headOf(id: string): Vec3 | undefined {
    const figure = this.#figures.get(id);
    if (!figure) {
      return undefined;
    }
    const { root, body, middle } = figure;
    const { x, y, z } = Vector3.TransformCoordinates(
      body.position,
      Matrix.Compose(
        root.scaling,
        root.rotationQuaternion ?? root.rotation.toQuaternion(),
        root.position,
      ),
    );
    return { x, y: y + middle + ABOVE_HEAD, z };
  }

  draw(people: readonly Person[], alpha: number, seconds: number): void {
    this.#seconds += seconds;
    const gone = new Set(this.#figures.keys());
    people.forEach((person, index) => {
      gone.delete(person.id);
      // Not everybody jumps at the same moment.
      this.#pose(this.#figureOf(person), person, alpha, this.#seconds + index * 0.37);
    });
    for (const id of gone) {
      this.#figures.get(id)?.root.dispose();
      this.#figures.delete(id);
    }
  }

  #pose(figure: Figure, person: Person, alpha: number, seconds: number): void {
    applyPose(figure.root, person.track.interpolate(alpha));
    const { stepSeconds } = SIMULATION;
    const posture = postureOf(person, { alpha, stepSeconds, seconds });
    const { body, middle, shadow, stars } = figure;
    // They face whoever hit them, so the push goes backwards.
    body.position.set(
      posture.side,
      posture.ground + posture.lift + middle * posture.tall,
      -posture.ahead,
    );
    body.rotation.set(posture.pitch, posture.yaw, posture.roll);
    body.scaling.set(posture.wide, posture.tall, posture.wide);
    shadow.position.set(posture.side, posture.ground + SHADOW_HEIGHT, -posture.ahead);
    shadow.scaling.setAll(
      (middle * 0.8 * posture.wide) / (1 + posture.lift / SHADOW_SHRINK_HEIGHT),
    );
    if (stars.isEnabled() !== posture.isDizzy) {
      stars.setEnabled(posture.isDizzy);
    }
    stars.rotation.y = seconds * STARS_RATE;
    // Babylon turns +Y towards +Z, so a limb that hangs down swings forwards with negative angles.
    figure.leftLeg.rotation.set(-posture.leftLeg, 0, -posture.legsOut);
    figure.rightLeg.rotation.set(-posture.rightLeg, 0, posture.legsOut);
    figure.leftArm.rotation.set(-posture.leftArm, 0, -posture.armsOut);
    figure.rightArm.rotation.set(-posture.rightArm, 0, posture.armsOut);
  }

  #figureOf({ id, look, kind }: Person): Figure {
    const known = this.#figures.get(id);
    if (known) {
      return known;
    }
    let model = this.#models.get(look);
    if (!model) {
      model = buildPerson(this.#scene, this.#material, look);
      this.#models.set(look, model);
    }
    const root = new TransformNode('person', this.#scene);
    const body = new TransformNode('person-body', this.#scene);
    body.parent = root;
    const attach = (mesh: Mesh, x: number, y: number, parent = body): InstancedMesh => {
      const instance = mesh.createInstance(mesh.name);
      instance.isPickable = false;
      instance.parent = parent;
      instance.position.set(x, y, 0);
      return instance;
    };
    const { hip, shoulder, top } = BUILDS[kind];
    const middle = top / 2;
    const limbs = LIMBS[kind];
    attach(model.body, 0, -middle);
    const shadow = attach(this.#shadow, 0, SHADOW_HEIGHT, root);
    shadow.rotation.x = Math.PI / 2;
    const stars = attach(this.#stars, 0, top + 0.12, root);
    stars.setEnabled(false);
    const figure: Figure = {
      root,
      body,
      middle,
      shadow,
      stars,
      leftLeg: attach(model.leg, -limbs.hip, hip - middle),
      rightLeg: attach(model.leg, limbs.hip, hip - middle),
      leftArm: attach(model.arm, -limbs.shoulder, shoulder - middle),
      rightArm: attach(model.arm, limbs.shoulder, shoulder - middle),
    };
    this.#figures.set(id, figure);
    return figure;
  }
}
