// Registers Mesh.createInstance; required for the deep-import build.
import '@babylonjs/core/Meshes/instancedMesh';
import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import type { Pose } from '../core/pose';
import type { ColliderShape } from '../physics/physicsWorld';
import type { Rgb } from './spikeLayout';

/** Draws spike objects at poses supplied by the simulation. Holds no gameplay state. */
export class SpikeView {
  readonly #prototypes: Record<ColliderShape['kind'], Mesh>;

  constructor(scene: Scene, canvas: HTMLCanvasElement) {
    scene.clearColor = new Color4(0.56, 0.77, 0.91, 1);

    const camera = new ArcRotateCamera(
      'orbit',
      -Math.PI / 3,
      1.15,
      30,
      new Vector3(0, 2, 0),
      scene,
    );
    camera.lowerRadiusLimit = 8;
    camera.upperRadiusLimit = 60;
    camera.upperBetaLimit = 1.5;
    camera.attachControl(canvas, true);

    const sky = new HemisphericLight('sky', new Vector3(0, 1, 0), scene);
    sky.intensity = 0.75;
    sky.groundColor = new Color3(0.45, 0.48, 0.5);
    const sun = new DirectionalLight('sun', new Vector3(-0.5, -1, 0.35), scene);
    sun.intensity = 0.6;

    const material = new StandardMaterial('matte', scene);
    material.specularColor = Color3.Black();

    const prepare = (mesh: Mesh): Mesh => {
      mesh.material = material;
      mesh.isVisible = false;
      mesh.isPickable = false;
      mesh.registerInstancedBuffer('color', 4);
      return mesh;
    };
    // Unit-sized prototypes: every object is an instance, so draw calls do not grow with count.
    this.#prototypes = {
      box: prepare(CreateBox('box', { size: 1 }, scene)),
      sphere: prepare(CreateSphere('sphere', { diameter: 1, segments: 8 }, scene)),
    };
  }

  add(shape: ColliderShape, color: Rgb): (pose: Pose) => void {
    const instance = this.#prototypes[shape.kind].createInstance(shape.kind);
    if (shape.kind === 'box') {
      instance.scaling.set(shape.size.x, shape.size.y, shape.size.z);
    } else {
      instance.scaling.setAll(shape.radius * 2);
    }
    instance.isPickable = false;
    instance.instancedBuffers.color = new Color4(color[0], color[1], color[2], 1);
    const rotation = Quaternion.Identity();
    instance.rotationQuaternion = rotation;
    return (pose) => {
      instance.position.set(pose.position.x, pose.position.y, pose.position.z);
      rotation.set(pose.rotation.x, pose.rotation.y, pose.rotation.z, pose.rotation.w);
    };
  }
}
