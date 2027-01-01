// Registers Mesh.createInstance; required for the deep-import build.
import '@babylonjs/core/Meshes/instancedMesh';
import { Camera } from '@babylonjs/core/Cameras/camera';
import { TargetCamera } from '@babylonjs/core/Cameras/targetCamera';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Scene } from '@babylonjs/core/scene';
import type { Pose, Vec3 } from '../core/pose';
import type { ModelPart, Rgb, SolidShape } from '../world/model';
import type { Decal } from '../world/testBlock';

const DECAL_THICKNESS = 0.02;
/** Things beside and behind the camera count as this far in front of it, in meters. */
const NEAREST_DEPTH = 0.05;

/** A spot in the image: 0, 0 is the top left corner and 1, 1 the bottom right one. */
export interface ViewPoint {
  readonly x: number;
  readonly y: number;
}

/** Applies a simulated pose to a node that has a rotation quaternion. */
export function applyPose(node: TransformNode, { position, rotation }: Pose): void {
  node.position.set(position.x, position.y, position.z);
  node.rotationQuaternion ??= Quaternion.Identity();
  node.rotationQuaternion.set(rotation.x, rotation.y, rotation.z, rotation.w);
}

/** Lights, camera and instanced primitives. Draws what it is told and holds no game state. */
export class WorldView {
  readonly #scene: Scene;
  readonly #prototypes: Record<ModelPart['kind'], Mesh>;
  readonly #camera: TargetCamera;
  readonly #cameraTarget = new Vector3();

  constructor(scene: Scene) {
    this.#scene = scene;
    scene.clearColor = new Color4(0.56, 0.77, 0.91, 1);
    this.#camera = new TargetCamera('chase', Vector3.Zero(), scene);
    this.#camera.minZ = 0.1;
    this.#camera.maxZ = 250;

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
      cylinder: prepare(
        CreateCylinder('cylinder', { height: 1, diameter: 1, tessellation: 16 }, scene),
      ),
      cone: prepare(
        CreateCylinder(
          'cone',
          { height: 1, diameterTop: 0.12, diameterBottom: 1, tessellation: 16 },
          scene,
        ),
      ),
    };
  }

  add(shape: SolidShape, color: Rgb): InstancedMesh {
    const { x, y, z } =
      shape.kind === 'box'
        ? shape.size
        : { x: shape.radius * 2, y: shape.radius * 2, z: shape.radius * 2 };
    return this.addPart(shape.kind, { x, y, z }, color);
  }

  /** Adds a model whose node sits `originY` above the middle of its base. */
  addModel(parts: readonly ModelPart[], originY = 0): TransformNode {
    const node = new TransformNode('model', this.#scene);
    for (const { kind, size, at, color } of parts) {
      const instance = this.addPart(kind, size, color);
      instance.parent = node;
      instance.position.set(at.x, at.y - originY, at.z);
    }
    return node;
  }

  /** Adds a primitive stretched to `size`, for building simple models. */
  addPart(kind: ModelPart['kind'], size: Vec3, color: Rgb): InstancedMesh {
    const instance = this.#prototypes[kind].createInstance(kind);
    instance.scaling.set(size.x, size.y, size.z);
    instance.isPickable = false;
    instance.instancedBuffers.color = new Color4(color[0], color[1], color[2], 1);
    return instance;
  }

  addDecal({ x, z, width, length, color }: Decal, layer: number): void {
    const decal = this.addPart('box', { x: width, y: DECAL_THICKNESS, z: length }, color);
    // Stack overlapping decals so that they do not flicker against each other.
    decal.position.set(x, layer * 0.01, z);
  }

  /** Fades distant things into the sky, and makes thin layers far away more exact. */
  setHaze({ start, end }: { readonly start: number; readonly end: number }): void {
    const { r, g, b } = this.#scene.clearColor;
    this.#scene.fogMode = Scene.FOGMODE_LINEAR;
    this.#scene.fogColor = new Color3(r, g, b);
    this.#scene.fogStart = start;
    this.#scene.fogEnd = end;
    this.#camera.minZ = 0.3;
  }

  /** Keeps the scene from being cropped at the sides when a phone is held upright. */
  setAspect(width: number, height: number): void {
    this.#camera.fovMode =
      width < height ? Camera.FOVMODE_HORIZONTAL_FIXED : Camera.FOVMODE_VERTICAL_FIXED;
  }

  /**
   * Where a position is in the image drawn last. Outside of it, the result is beyond the edge that is
   * closest, also for what is behind the camera.
   */
  toView({ x, y, z }: Readonly<Vec3>): ViewPoint {
    const spot = Vector3.TransformCoordinates(new Vector3(x, y, z), this.#scene.getViewMatrix());
    spot.z = Math.max(spot.z, NEAREST_DEPTH);
    const flat = Vector3.TransformCoordinates(spot, this.#scene.getProjectionMatrix());
    return { x: (1 + flat.x) / 2, y: (1 - flat.y) / 2 };
  }

  /** `fov` is the viewing angle in radians, across the shorter side of the screen. */
  lookFrom(position: Vec3, target: Vec3, fov: number): void {
    this.#camera.fov = fov;
    this.#camera.position.set(position.x, position.y, position.z);
    this.#camera.setTarget(this.#cameraTarget.set(target.x, target.y, target.z));
  }
}
