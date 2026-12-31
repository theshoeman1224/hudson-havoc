import HavokPhysics, { type HavokPhysicsWithBindings } from '@babylonjs/havok';
import wasmUrl from '@babylonjs/havok/lib/esm/HavokPhysics.wasm?url';

let pending: Promise<HavokPhysicsWithBindings> | undefined;

/**
 * Loads the Havok WebAssembly module once per page. The compiled module is stateless between
 * worlds, so scene restarts reuse it; a failed load is forgotten so that it can be retried.
 */
export function loadHavok(): Promise<HavokPhysicsWithBindings> {
  pending ??= HavokPhysics({ locateFile: () => wasmUrl }).catch((error: unknown) => {
    pending = undefined;
    throw error;
  });
  return pending;
}
