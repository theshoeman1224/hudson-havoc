import { Scene } from '@babylonjs/core/scene';
import { ChaseCamera, type SightCheck } from '../camera/chaseCamera';
import { CHASE_CAMERA, HANDLING, RIDER, SIMULATION, type GameSettings } from '../config/gameConfig';
import { FixedStepClock } from '../core/fixedStepClock';
import type { GameEvent } from '../core/gameEvent';
import { copyPose, createPose, interpolatePose, type Pose, type Vec3 } from '../core/pose';
import { SampleWindow, type SampleSummary } from '../core/sampleWindow';
import { KeyboardInput } from '../input/keyboardInput';
import { HavokPhysicsWorld } from '../physics/havokPhysicsWorld';
import { loadHavok } from '../physics/loadHavok';
import {
  createRayHit,
  type NativeObjectCounts,
  type PhysicsBodyHandle,
} from '../physics/physicsWorld';
import { watchPageVisibility } from '../platform/pageVisibility';
import { RiderSimulation, type RiderMode } from '../player/riderSimulation';
import { createEngine, fitEngineToCanvas } from '../rendering/createEngine';
import { RiderView } from '../rendering/riderView';
import { applyPose, WorldView } from '../rendering/worldView';
import { createProps, createStaticObjects, ROADS, SPAWN } from '../world/testBlock';

const STATS_WINDOW_FRAMES = 300;
const SHADOW_REACH = 30;

export interface GameReport {
  /** Time between displayed frames, in milliseconds. */
  readonly frame: SampleSummary;
  /** Main-thread time spent simulating and submitting one frame, in milliseconds. */
  readonly work: SampleSummary;
  /** Time spent in one fixed physics step, in milliseconds. */
  readonly physicsStep: SampleSummary;
  readonly steps: number;
  readonly props: number;
  readonly native: NativeObjectCounts;
  readonly renderSize: readonly [width: number, height: number];
  readonly renderer: string;
  readonly rider: {
    readonly mode: RiderMode;
    readonly grounded: boolean;
    readonly speed: number;
    readonly foot: Readonly<Vec3>;
  };
  /** Events so far this session, by type. */
  readonly eventCounts: Readonly<Record<GameEvent['type'], number>>;
}

export interface RideGame {
  report(): GameReport;
  dispose(): void;
}

/** A simulated pose with the previous step kept for interpolation. */
class PoseTrack {
  readonly previous = createPose();
  readonly current = createPose();
  readonly drawn = createPose();

  /** Moves without blending, e.g. after a teleport. */
  settle(): void {
    copyPose(this.current, this.previous);
  }

  interpolate(alpha: number): Pose {
    interpolatePose(this.previous, this.current, alpha, this.drawn);
    return this.drawn;
  }
}

interface MovingProp {
  readonly handle: PhysicsBodyHandle;
  readonly track: PoseTrack;
  readonly draw: (pose: Pose) => void;
}

/** Builds the test block and runs the game loop until disposed. */
export async function startRideGame(
  canvas: HTMLCanvasElement,
  settings: GameSettings,
  onEvent: (event: GameEvent) => void,
): Promise<RideGame> {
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

    const worldView = new WorldView(scene);
    ROADS.forEach((road, index) => {
      worldView.addDecal(road, index);
    });
    for (const { body, color } of createStaticObjects()) {
      const pose = createPose();
      physics.createBody(body).readPose(pose);
      applyPose(worldView.add(body.shape, color), pose);
    }
    const props = createProps(settings.props).map(({ body, color }): MovingProp => {
      const handle = physics.createBody(body);
      const track = new PoseTrack();
      handle.readPose(track.current);
      track.settle();
      const mesh = worldView.add(body.shape, color);
      return {
        handle,
        track,
        draw: (pose) => {
          applyPose(mesh, pose);
        },
      };
    });

    const rider = new RiderSimulation({
      physics,
      handling: HANDLING,
      config: RIDER,
      spawn: SPAWN,
      stepSeconds: SIMULATION.stepSeconds,
    });
    const riderView = new RiderView(scene, worldView);
    const input = new KeyboardInput(window);
    cleanups.push(() => {
      input.dispose();
    });

    const camera = new ChaseCamera(CHASE_CAMERA);
    camera.snap(SPAWN.foot, SPAWN.heading);
    const sightHit = createRayHit();
    const sight: SightCheck = (from, to) =>
      physics.castRay(from, to, sightHit, { staticOnly: true }) ? sightHit.fraction : 1;
    const shadowHit = createRayHit();

    const clock = new FixedStepClock(SIMULATION);
    const frameTimes = new SampleWindow(STATS_WINDOW_FRAMES);
    const workTimes = new SampleWindow(STATS_WINDOW_FRAMES);
    const stepTimes = new SampleWindow(STATS_WINDOW_FRAMES);
    const eventCounts = { jumped: 0, landed: 0, crashed: 0, recovered: 0 };

    // The foot track stores only a position; heading is tracked beside it.
    const foot = new PoseTrack();
    rider.readFoot(foot.current.position);
    foot.settle();
    const wreckRider = new PoseTrack();
    const wreckScooter = new PoseTrack();
    let previousHeading = rider.heading;
    let previousMode: RiderMode = rider.mode;
    let steps = 0;
    let crashSeconds = 0;
    let lastFrameAt: number | undefined;

    const step = (): void => {
      const startedAt = performance.now();
      previousHeading = rider.heading;
      for (const event of rider.step(input.consume())) {
        eventCounts[event.type] += 1;
        onEvent(event);
      }
      physics.step(clock.stepSeconds);
      stepTimes.record(performance.now() - startedAt);
      steps += 1;

      for (const { handle, track } of props) {
        copyPose(track.current, track.previous);
        handle.readPose(track.current);
      }
      copyPose(foot.current, foot.previous);
      copyPose(wreckRider.current, wreckRider.previous);
      copyPose(wreckScooter.current, wreckScooter.previous);
      rider.readFoot(foot.current.position);
      rider.readWreck(wreckRider.current, wreckScooter.current);
      if (rider.mode !== previousMode) {
        // Entering or leaving a crash swaps bodies, so there is nothing to blend from.
        foot.settle();
        wreckRider.settle();
        wreckScooter.settle();
        previousHeading = rider.heading;
        previousMode = rider.mode;
        crashSeconds = 0;
      }
      crashSeconds += clock.stepSeconds;
    };

    const draw = (seconds: number): void => {
      const { alpha } = clock;
      for (const { track, draw: drawProp } of props) {
        drawProp(track.interpolate(alpha));
      }
      const { position } = foot.interpolate(alpha);
      const turn = rider.heading - previousHeading;
      const heading = previousHeading + turn * alpha;
      if (rider.mode === 'crashed') {
        riderView.showCrashed(
          wreckRider.interpolate(alpha),
          wreckScooter.interpolate(alpha),
          crashSeconds,
        );
      } else {
        riderView.showRiding(
          {
            foot: position,
            heading,
            speed: rider.speed,
            turnRate: turn / clock.stepSeconds,
            groundNormal: rider.groundNormal,
          },
          seconds,
        );
      }
      const hasGround =
        rider.mode !== 'crashed' &&
        physics.castRay(
          { x: position.x, y: position.y + 0.5, z: position.z },
          { x: position.x, y: position.y - SHADOW_REACH, z: position.z },
          shadowHit,
          { staticOnly: true },
        );
      riderView.showShadow(
        position.x,
        hasGround ? shadowHit.point.y : undefined,
        position.z,
        position.y - shadowHit.point.y,
      );
      camera.update(position, heading, seconds, sight);
      worldView.lookFrom(camera.position, camera.target);
    };

    const renderFrame = (): void => {
      const now = performance.now();
      const elapsed = lastFrameAt === undefined ? 0 : now - lastFrameAt;
      if (lastFrameAt !== undefined) {
        frameTimes.record(elapsed);
      }
      lastFrameAt = now;
      for (let due = clock.advance(elapsed / 1000); due > 0; due -= 1) {
        step();
      }
      draw(elapsed / 1000);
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

    draw(0);
    await scene.whenReadyAsync();
    resume();

    return {
      dispose,
      report: () => ({
        frame: frameTimes.summarize(),
        work: workTimes.summarize(),
        physicsStep: stepTimes.summarize(),
        steps,
        props: props.length,
        native: physics.nativeObjectCounts(),
        renderSize: [engine.getRenderWidth(), engine.getRenderHeight()],
        renderer: engine.getGlInfo().renderer,
        rider: {
          mode: rider.mode,
          grounded: rider.grounded,
          speed: rider.speed,
          foot: { ...foot.current.position },
        },
        eventCounts: { ...eventCounts },
      }),
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
