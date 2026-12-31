import { Engine } from '@babylonjs/core/Engines/engine';

export class WebGl2UnavailableError extends Error {
  override readonly name = 'WebGl2UnavailableError';

  constructor(options?: ErrorOptions) {
    super('This game needs WebGL 2, which is not available in this browser.', options);
  }
}

/** Creates a WebGL 2 engine. WebGL 1 is rejected rather than half-supported. */
export function createEngine(canvas: HTMLCanvasElement): Engine {
  let engine: Engine;
  try {
    engine = new Engine(canvas, true, {
      powerPreference: 'high-performance',
      // Sound effects arrive in M3 with their own lifecycle.
      audioEngine: false,
      stencil: false,
    });
  } catch (cause) {
    throw new WebGl2UnavailableError({ cause });
  }
  if (engine.version < 2) {
    engine.dispose();
    throw new WebGl2UnavailableError();
  }
  return engine;
}

/**
 * Keeps the drawing buffer matched to the canvas while capping device pixel density.
 * Returns a function that stops observing.
 */
export function fitEngineToCanvas(
  engine: Engine,
  canvas: HTMLCanvasElement,
  maxPixelRatio: number,
): () => void {
  const fit = (): void => {
    engine.setHardwareScalingLevel(1 / Math.min(window.devicePixelRatio, maxPixelRatio));
    engine.resize();
  };
  const observer = new ResizeObserver(fit);
  observer.observe(canvas);
  fit();
  return () => {
    observer.disconnect();
  };
}
