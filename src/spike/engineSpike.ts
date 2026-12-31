import { Scene } from '@babylonjs/core/scene';
import { SIMULATION, type SpikeSettings } from '../config/spikeConfig';
import { FixedStepClock } from '../core/fixedStepClock';
import { copyPose, createPose, interpolatePose, type Pose } from '../core/pose';
import { SampleWindow, type SampleSummary } from '../core/sampleWindow';
import { HavokPhysicsWorld } from '../physics/havokPhysicsWorld';
import { loadHavok } from '../physics/loadHavok';
import type { NativeObjectCounts, PhysicsBodyHandle } from '../physics/physicsWorld';
import { watchPageVisibility } from '../platform/pageVisibility';
import { createEngine, fitEngineToCanvas } from '../rendering/createEngine';
import { createDynamicObjects, createStaticObjects } from './spikeLayout';
import { SpikeView } from './spikeView';

const STATS_WINDOW_FRAMES = 300;

export interface SpikeReport {
  /** Time between displayed frames, in milliseconds. */
  readonly frame: SampleSummary;
  /** Main-thread time spent simulating and submitting one frame, in milliseconds. */
  readonly work: SampleSummary;
  /** Time spent in one fixed physics step, in milliseconds. */
  readonly physicsStep: SampleSummary;
  readonly steps: number;
  readonly dynamicBodies: number;
  readonly native: NativeObjectCounts;
  /** Lowest and highest dynamic body centers, in meters. */
  readonly heightRange: readonly [lowest: number, highest: number];
  readonly renderSize: readonly [width: number, height: number];
  readonly renderer: string;
}

export interface EngineSpike {
  report(): SpikeReport;
  dispose(): void;
}

interface MovingBody {
  readonly handle: PhysicsBodyHandle;
  readonly previous: Pose;
  readonly current: Pose;
  readonly draw: (pose: Pose) => void;
}

/** Builds the M0 scene: Havok bodies on a fixed clock, drawn with interpolation. */
export async function startEngineSpike(
  canvas: HTMLCanvasElement,
  settings: SpikeSettings,
): Promise<EngineSpike> {
  // Create the engine first: an unsupported browser should not download the physics module.
  const engine = createEngine(canvas);
  const cleanups: (() => void)[] = [
    () => {
      engine.dispose();
    },
  ];
  const dispose = (): void => {
    for (const cleanup of cleanups.splice(0).reverse()) {
      cleanup();
    }
  };

  try {
    const havok = await loadHavok();
    cleanups.push(fitEngineToCanvas(engine, canvas, settings.maxPixelRatio));
    const scene = new Scene(engine);
    cleanups.push(() => {
      scene.dispose();
    });
    const physics = new HavokPhysicsWorld(scene, havok, SIMULATION.gravity);
    cleanups.push(() => {
      physics.dispose();
    });
    const view = new SpikeView(scene, canvas);

    for (const { body, color } of createStaticObjects()) {
      const pose = createPose();
      physics.createBody(body).readPose(pose);
      view.add(body.shape, color)(pose);
    }
    const moving = createDynamicObjects(settings.bodies).map(({ body, color }): MovingBody => {
      const handle = physics.createBody(body);
      const current = createPose();
      handle.readPose(current);
      const previous = createPose();
      copyPose(current, previous);
      return { handle, previous, current, draw: view.add(body.shape, color) };
    });

    const clock = new FixedStepClock(SIMULATION);
    const frameTimes = new SampleWindow(STATS_WINDOW_FRAMES);
    const workTimes = new SampleWindow(STATS_WINDOW_FRAMES);
    const stepTimes = new SampleWindow(STATS_WINDOW_FRAMES);
    const drawn = createPose();
    let steps = 0;
    let lastFrameAt: number | undefined;

    const step = (): void => {
      const startedAt = performance.now();
      physics.step(clock.stepSeconds);
      stepTimes.record(performance.now() - startedAt);
      steps += 1;
      for (const body of moving) {
        copyPose(body.current, body.previous);
        body.handle.readPose(body.current);
      }
    };

    const renderFrame = (): void => {
      const now = performance.now();
      if (lastFrameAt !== undefined) {
        const elapsed = now - lastFrameAt;
        frameTimes.record(elapsed);
        for (let due = clock.advance(elapsed / 1000); due > 0; due -= 1) {
          step();
        }
      }
      lastFrameAt = now;
      for (const body of moving) {
        interpolatePose(body.previous, body.current, clock.alpha, drawn);
        body.draw(drawn);
      }
      scene.render();
      workTimes.record(performance.now() - now);
    };

    const resume = (): void => {
      lastFrameAt = undefined;
      clock.reset();
      engine.runRenderLoop(renderFrame);
    };
    const pause = (): void => {
      engine.stopRenderLoop(renderFrame);
    };
    cleanups.push(
      watchPageVisibility((visible) => {
        pause();
        if (visible) {
          resume();
        }
      }),
    );

    await scene.whenReadyAsync();
    resume();

    return {
      dispose,
      report: () => {
        const heights = moving.map((body) => body.current.position.y);
        return {
          frame: frameTimes.summarize(),
          work: workTimes.summarize(),
          physicsStep: stepTimes.summarize(),
          steps,
          dynamicBodies: moving.length,
          native: physics.nativeObjectCounts(),
          heightRange: [Math.min(...heights), Math.max(...heights)],
          renderSize: [engine.getRenderWidth(), engine.getRenderHeight()],
          renderer: engine.getGlInfo().renderer,
        };
      },
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
