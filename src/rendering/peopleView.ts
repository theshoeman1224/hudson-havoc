import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { CreateDisc } from '@babylonjs/core/Meshes/Builders/discBuilder';
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import type { LookId } from '../people/looks';
import { BUILDS, type Person } from '../people/person';
import { postureOf } from '../people/posture';
import { buildPerson, LIMBS, type PersonModel } from './personModels';
import { applyPose } from './worldView';

/** Above the thin layers that make up the ground. */
const SHADOW_HEIGHT = 0.03;

interface Figure {
  /** On the ground, facing where the person faces. */
  readonly root: TransformNode;
  /** Moves the whole body. */
  readonly body: TransformNode;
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
    const posture = postureOf(person, alpha, seconds);
    figure.body.position.y = posture.lift;
    // Babylon turns +Y towards +Z, so a limb that hangs down swings forwards with negative angles.
    figure.leftLeg.rotation.x = -posture.leftLeg;
    figure.rightLeg.rotation.x = -posture.rightLeg;
    figure.leftArm.rotation.x = -posture.leftArm;
    figure.rightArm.rotation.x = -posture.rightArm;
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
    const limbs = LIMBS[kind];
    attach(model.body, 0, 0);
    const shadow = attach(this.#shadow, 0, SHADOW_HEIGHT, root);
    shadow.rotation.x = Math.PI / 2;
    shadow.scaling.setAll(top * 0.4);
    const figure: Figure = {
      root,
      body,
      leftLeg: attach(model.leg, -limbs.hip, hip),
      rightLeg: attach(model.leg, limbs.hip, hip),
      leftArm: attach(model.arm, -limbs.shoulder, shoulder),
      rightArm: attach(model.arm, limbs.shoulder, shoulder),
    };
    this.#figures.set(id, figure);
    return figure;
  }
}
