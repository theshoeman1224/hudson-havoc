import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import HavokPhysics, { type HavokPhysicsWithBindings } from '@babylonjs/havok';
import { SIMULATION } from '../../src/config/gameConfig';
import { HavokPhysicsWorld } from '../../src/physics/havokPhysicsWorld';

let loading: Promise<HavokPhysicsWithBindings> | undefined;

function loadHavokFromDisk(): Promise<HavokPhysicsWithBindings> {
  const path = createRequire(import.meta.url).resolve('@babylonjs/havok/lib/esm/HavokPhysics.wasm');
  const file = readFileSync(path);
  const wasmBinary = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
  return HavokPhysics({ wasmBinary });
}

export interface PhysicsHarness {
  readonly scene: Scene;
  readonly world: HavokPhysicsWorld;
  /** Disposes the current world and starts an empty one. */
  replaceWorld(): HavokPhysicsWorld;
  dispose(): void;
}

/** Real Havok in Node, with a renderer that draws nothing. */
export async function createPhysicsHarness(): Promise<PhysicsHarness> {
  loading ??= loadHavokFromDisk();
  const havok = await loading;
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const createWorld = (): HavokPhysicsWorld =>
    new HavokPhysicsWorld(scene, havok, SIMULATION.gravity);
  let world = createWorld();
  return {
    scene,
    get world() {
      return world;
    },
    replaceWorld: () => {
      world.dispose();
      world = createWorld();
      return world;
    },
    dispose: () => {
      world.dispose();
      scene.dispose();
      engine.dispose();
    },
  };
}
