import { Scene } from '@babylonjs/core/scene';
import { ChaseCamera, type SightCheck } from '../camera/chaseCamera';
import type { RideSounds } from '../audio/rideSounds';
import { SCOOTERS, type ScooterId } from '../config/scooters';
import type { Appearance } from '../config/costumes';
import {
  CHASE_CAMERA,
  MAP_HAZE,
  MAP_STREAMING,
  RIDER,
  SIMULATION,
  TRAFFIC,
} from '../config/gameConfig';
import { FixedStepClock } from '../core/fixedStepClock';
import { FrameRecorder, type FrameSummary } from '../core/frameRecorder';
import type { GameEvent, GameEventType } from '../core/gameEvent';
import type { Vec3 } from '../core/pose';
import { PoseTrack } from '../core/poseTrack';
import type { EasterEgg } from '../easter-eggs/easterEgg';
import { createRandom } from '../core/random';
import type { StreamingCounts } from '../geography/chunkStreamer';
import { loadChunk, loadLanes, loadManifest } from '../geography/loadMap';
import type { Credit, MapManifest } from '../geography/mapData';
import { StreamedGround } from '../geography/streamedGround';
import type { CameraDrag } from '../input/cameraDrag';
import type { InputSource } from '../input/inputSource';
import { HavokPhysicsWorld } from '../physics/havokPhysicsWorld';
import { loadHavok } from '../physics/loadHavok';
import { createRayHit, type NativeObjectCounts } from '../physics/physicsWorld';
import type { RiderMode } from '../player/riderSimulation';
import { CanvasFitter, createEngine } from '../rendering/createEngine';
import { MapView } from '../rendering/mapView';
import { PoopView } from '../rendering/poopView';
import { PickupView } from '../rendering/pickupView';
import { PeopleView } from '../rendering/peopleView';
import { TrafficView } from '../rendering/trafficView';
import { TrafficSimulation } from '../traffic/trafficSimulation';
import { PlaygroundView } from '../rendering/playgroundView';
import { RiderView } from '../rendering/riderView';
import { WorldView, type ViewPoint } from '../rendering/worldView';
import type { ActiveTrick } from '../scooter/tricks';
import type { Award } from '../scoring/sessionScore';
import { createMapPlace, createTestBlock, type Place } from '../world/place';
import { ROADS, surfaceAt, type Surface } from '../world/testBlock';
import { RIDER_ID } from '../player/riderRemarks';
import { Sandbox, type SessionSummary } from './sandbox';

const STATS_WINDOW_FRAMES = 300;
const SHADOW_REACH = 30;
/** Where the speech of the rider starts, above the wheels, in meters. */
const ABOVE_RIDER = 2.3;
/** Sizes the measurement buffer; faster displays keep only the most recent frames. */
const MAX_MEASURED_FPS = 144;

export interface GameReport extends FrameSummary {
  readonly steps: number;
  readonly props: number;
  readonly native: NativeObjectCounts;
  /** Drawable objects in the scene, to catch leaks. */
  readonly meshes: number;
  readonly renderSize: readonly [width: number, height: number];
  readonly renderer: string;
  readonly rider: {
    readonly mode: RiderMode;
    readonly grounded: boolean;
    readonly speed: number;
    readonly foot: Readonly<Vec3>;
  };
  readonly camera: Readonly<Vec3>;
  /** Events so far this session, by type. */
  readonly eventCounts: Readonly<Record<GameEventType, number>>;
  readonly session: SessionSummary;
  /** Only on generated maps. */
  readonly map: StreamingCounts | undefined;
  readonly vehicles: number;
  readonly people: number;
  readonly pickups: number;
  readonly isBoosted: boolean;
}

export interface RideGame {
  /** What can be discovered here. */
  readonly eggs: readonly EasterEgg[];
  /** Who has to be named for the map. */
  readonly credits: readonly Credit[];
  report(): GameReport;
  /** Freezes the simulation and keeps the last image on screen. */
  pause(): void;
  resume(): void;
  setMaxPixelRatio(maxPixelRatio: number): void;
  /** Changes the largest number of vehicles. */
  setTraffic(limit: number): void;
  /** Changes looks only, at any time. */
  setAppearance(appearance: Appearance): void;
  setScooter(id: ScooterId): void;
  dispose(): void;
}

/** Finds the spot above the head of a character, if they are there. */
export type Locate = (speakerId: string) => ViewPoint | undefined;

export interface RideGameOptions {
  /** A generated map, or the test block. */
  readonly mapId: string | undefined;
  /** Loose crates and balls on the test block, in addition to the props that belong to the playground. */
  readonly props: number;
  readonly maxPixelRatio: number;
  /** Largest number of vehicles. Only generated maps have streets for them. */
  readonly traffic: number;
  readonly appearance: Appearance;
  readonly scooter: ScooterId;
  readonly input: InputSource;
  readonly cameraDrag: CameraDrag;
  readonly sounds: RideSounds;
  readonly onEvent: (event: GameEvent) => void;
  /** A frame was drawn while riding. `locate` is about this frame. */
  readonly onDrawn: (locate: Locate) => void;
  /** Points were added; `summary` includes them. */
  readonly onAward: (award: Award, summary: SessionSummary) => void;
  /** The browser took the graphics device away; the game has paused itself. */
  readonly onGraphicsLost: () => void;
  /** Graphics are back and the scene is redrawn; the game stays paused. */
  readonly onGraphicsRestored: () => void;
  /** Measures every frame of a run of fixed length, then pauses and reports. */
  readonly measurement?: {
    readonly seconds: number;
    readonly onDone: (report: GameReport) => void;
  };
}

/** Where the ride takes place, and the ground below it. */
interface Terrain {
  readonly place: Place;
  readonly credits: readonly Credit[];
  readonly surfaceAt: (position: Readonly<Vec3>) => Surface;
  /** Set on generated maps, which load while riding. */
  readonly ground?: StreamedGround;
  readonly traffic?: TrafficSimulation | undefined;
}

function openTestBlock(worldView: WorldView, looseProps: number): Terrain {
  const place = createTestBlock(looseProps);
  ROADS.forEach((road, index) => {
    worldView.addDecal(road, index);
  });
  return { place, credits: [], surfaceAt };
}

/** A ride without traffic is better than none. */
async function openTraffic(
  manifest: MapManifest,
  ground: StreamedGround,
  limit: number,
  seed: number,
): Promise<TrafficSimulation | undefined> {
  try {
    return new TrafficSimulation({
      graph: await loadLanes(manifest),
      config: TRAFFIC,
      limit,
      random: createRandom(seed),
      stepSeconds: SIMULATION.stepSeconds,
      isOpen: (x, z) => ground.isLoaded(x, z),
    });
  } catch (error) {
    console.warn('Riding without traffic', error);
    return undefined;
  }
}

/** Resolves once the surroundings of the starting point are there. */
async function openMap(
  mapId: string,
  traffic: { readonly limit: number; readonly seed: number },
  scene: Scene,
  worldView: WorldView,
  physics: HavokPhysicsWorld,
  onCleanup: (cleanup: () => void) => void,
): Promise<Terrain> {
  const manifest = await loadManifest(mapId);
  const ground = new StreamedGround({
    physics,
    manifest,
    config: MAP_STREAMING,
    view: new MapView(scene, manifest),
    load: (entry, signal) => loadChunk(manifest, entry, signal),
  });
  onCleanup(() => {
    ground.dispose();
  });
  worldView.setHaze(MAP_HAZE);
  const { heading, ...foot } = manifest.spawn;
  const [vehicles] = await Promise.all([
    openTraffic(manifest, ground, traffic.limit, traffic.seed),
    ground.fill(foot.x, foot.z, MAP_STREAMING.loadDistance),
  ]);
  return {
    place: createMapPlace({
      mapId,
      spawn: { foot, heading },
      lowestGround: manifest.lowest,
    }),
    credits: manifest.attribution,
    surfaceAt: (position) => ground.surfaceAt(position),
    ground,
    traffic: vehicles,
  };
}

/** Builds the place and runs the game loop until disposed. */
export async function startRideGame(
  canvas: HTMLCanvasElement,
  options: RideGameOptions,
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
    const scene = new Scene(engine);
    cleanups.push(() => {
      scene.dispose();
    });
    const physics = new HavokPhysicsWorld(scene, havok, SIMULATION.gravity);
    cleanups.push(() => {
      physics.dispose();
    });

    const worldView = new WorldView(scene);
    // Every measurement meets the same vehicles.
    const seed = options.measurement ? 1 : Math.floor(Math.random() * 2 ** 32);
    const trafficOptions = { limit: options.traffic, seed };
    const { place, credits, ground, traffic, ...terrain } =
      options.mapId === undefined
        ? openTestBlock(worldView, options.props)
        : await openMap(options.mapId, trafficOptions, scene, worldView, physics, (cleanup) => {
            cleanups.push(cleanup);
          });
    const sandbox = new Sandbox(physics, place, { ground, traffic });
    const trafficView = new TrafficView(scene);
    const peopleView = new PeopleView(scene);
    const pickupView = new PickupView(scene);
    const poopView = new PoopView(worldView);
    const { rider } = sandbox;
    const eggs = place.areas.flatMap((area) => area.eggs);
    const playground = new PlaygroundView(worldView);
    let scooter = options.scooter;
    rider.setHandling(SCOOTERS[scooter].handling);
    const riderView = new RiderView(scene, options.appearance, scooter, {
      rider: RIDER.riderWreck.centerY,
      scooter: RIDER.scooterWreck.centerY,
    });

    cleanups.push(() => {
      options.sounds.end();
    });

    const camera = new ChaseCamera(CHASE_CAMERA);
    camera.snap(place.spawn.foot, place.spawn.heading);
    /** People who get motion sick can ask their device for less movement. */
    const stillView = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sightHit = createRayHit();
    const sight: SightCheck = (from, to) =>
      physics.castRay(from, to, sightHit, { staticOnly: true }) ? sightHit.fraction : 1;
    const shadowHit = createRayHit();

    const clock = new FixedStepClock(SIMULATION);
    const { measurement } = options;
    const recorder = new FrameRecorder(
      measurement ? Math.ceil(measurement.seconds * MAX_MEASURED_FPS) : STATS_WINDOW_FRAMES,
    );
    const eventCounts: Record<GameEventType, number> = {
      jumped: 0,
      trick: 0,
      landed: 0,
      bumped: 0,
      crashed: 0,
      recovered: 0,
      toppled: 0,
      launched: 0,
      bonked: 0,
      collected: 0,
      hiccuped: 0,
      pooped: 0,
      honked: 0,
      discovered: 0,
      spoke: 0,
    };

    // The foot track stores only a position; heading is tracked beside it.
    const foot = new PoseTrack();
    rider.readFoot(foot.current.position);
    foot.advance();
    const wreckRider = new PoseTrack();
    const wreckScooter = new PoseTrack();
    let previousHeading = rider.heading;
    let previousMode: RiderMode = rider.mode;
    let previousTrick: ActiveTrick | undefined;
    let crashSeconds = 0;
    let lastFrameAt: number | undefined;

    const showInWorld = (event: GameEvent): void => {
      if (event.type === 'launched') {
        playground.popUp(event.objectId);
      } else if (event.type === 'pooped') {
        poopView.drop(event.from, event.groundY);
      } else if (event.type === 'honked') {
        trafficView.honk(event.vehicleId);
      } else if (event.type === 'spoke' && event.wasHit) {
        playground.fling(event.speakerId);
      } else if (event.type === 'discovered') {
        const landmarkId = eggs.find(({ id }) => id === event.eggId)?.landmarkId;
        if (landmarkId !== undefined) {
          playground.celebrate(landmarkId);
        }
      }
    };

    /** The current trick as far as it should be drawn, between two steps. */
    const drawnTrick = (alpha: number): ActiveTrick | undefined => {
      const { trick } = rider;
      if (!trick) {
        return undefined;
      }
      const from =
        previousTrick && previousTrick.progress < trick.progress ? previousTrick.progress : 0;
      return { ...trick, progress: from + (trick.progress - from) * alpha };
    };

    const step = (): void => {
      const startedAt = performance.now();
      previousHeading = rider.heading;
      previousTrick = rider.trick;
      const { events, awards } = sandbox.step(options.input.consume());
      recorder.recordStep(performance.now() - startedAt);
      for (const event of events) {
        eventCounts[event.type] += 1;
        options.sounds.handleEvent(event);
        showInWorld(event);
        options.onEvent(event);
      }
      for (const award of awards) {
        options.onAward(award, sandbox.summary());
      }

      foot.advance();
      wreckRider.advance();
      wreckScooter.advance();
      rider.readFoot(foot.current.position);
      rider.readWreck(wreckRider.current, wreckScooter.current);
      if (rider.mode !== previousMode) {
        // Entering or leaving a crash swaps bodies, so there is nothing to blend from.
        foot.advance();
        wreckRider.advance();
        wreckScooter.advance();
        previousHeading = rider.heading;
        previousMode = rider.mode;
        crashSeconds = 0;
      }
      crashSeconds += clock.stepSeconds;
    };

    const riderHead = { x: 0, y: 0, z: 0 };
    const draw = (seconds: number): void => {
      const { alpha } = clock;
      playground.draw(sandbox.areas, alpha, seconds);
      trafficView.draw(sandbox.vehicles, alpha, seconds);
      peopleView.draw(sandbox.people, alpha, seconds);
      pickupView.draw(sandbox.pickups, seconds);
      poopView.draw(seconds);
      const { position } = foot.interpolate(alpha);
      Object.assign(riderHead, position, { y: position.y + ABOVE_RIDER });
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
            grounded: rider.grounded,
            verticalSpeed: (foot.current.position.y - foot.previous.position.y) / clock.stepSeconds,
            groundNormal: rider.groundNormal,
            trick: drawnTrick(alpha),
            isBoosted: rider.isBoosted,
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
      worldView.setAspect(engine.getRenderWidth(), engine.getRenderHeight());
      camera.look(options.cameraDrag.consume(), seconds);
      const pace = stillView.matches
        ? 0
        : Math.abs(rider.speed) / SCOOTERS[scooter].handling.maxSpeed;
      camera.update(position, heading, seconds, sight, pace);
      worldView.lookFrom(camera.position, camera.target, camera.fov);
    };

    const locate: Locate = (speakerId) => {
      if (speakerId === RIDER_ID) {
        return worldView.toView(riderHead);
      }
      const head = playground.headOf(speakerId) ?? peopleView.headOf(speakerId);
      return head && worldView.toView(head);
    };

    const renderFrame = (): void => {
      const now = performance.now();
      const elapsed = lastFrameAt === undefined ? 0 : now - lastFrameAt;
      if (lastFrameAt !== undefined) {
        recorder.recordFrame(elapsed);
      }
      lastFrameAt = now;
      for (let due = clock.advance(elapsed / 1000); due > 0; due -= 1) {
        step();
      }
      const { x, z } = foot.current.position;
      ground?.update(x, z, sandbox.steps * clock.stepSeconds);
      options.sounds.update({
        mode: rider.mode,
        grounded: rider.grounded,
        speed: rider.speed,
        maxSpeed: SCOOTERS[scooter].handling.maxSpeed,
        surface: terrain.surfaceAt(foot.current.position),
      });
      draw(elapsed / 1000);
      scene.render();
      options.onDrawn(locate);
      recorder.recordWork(performance.now() - now);
      if (measurement && sandbox.steps >= measurement.seconds / clock.stepSeconds) {
        pause();
        measurement.onDone(report());
      }
    };

    let isRunning = false;
    const pause = (): void => {
      isRunning = false;
      engine.stopRenderLoop(renderFrame);
      options.sounds.pause();
    };
    const resume = (): void => {
      if (isRunning) {
        return;
      }
      isRunning = true;
      lastFrameAt = undefined;
      clock.reset();
      engine.runRenderLoop(renderFrame);
    };
    /** Resizing clears the canvas, so a paused game must draw its frame again. */
    const redrawIfPaused = (): void => {
      if (!isRunning) {
        draw(0);
        scene.render();
      }
    };
    const fitter = new CanvasFitter(engine, canvas, options.maxPixelRatio, redrawIfPaused);
    cleanups.push(() => {
      fitter.dispose();
    });
    engine.onContextLostObservable.add(() => {
      pause();
      options.onGraphicsLost();
    });
    engine.onContextRestoredObservable.add(() => {
      redrawIfPaused();
      options.onGraphicsRestored();
    });

    const report = (): GameReport => ({
      ...recorder.summarize(),
      steps: sandbox.steps,
      props: sandbox.areas.reduce((sum, { props }) => sum + props.length, 0),
      native: physics.nativeObjectCounts(),
      meshes: scene.meshes.length,
      renderSize: [engine.getRenderWidth(), engine.getRenderHeight()],
      renderer: engine.getGlInfo().renderer,
      rider: {
        mode: rider.mode,
        grounded: rider.grounded,
        speed: rider.speed,
        foot: { ...foot.current.position },
      },
      camera: { ...camera.position },
      eventCounts: { ...eventCounts },
      session: sandbox.summary(),
      map: ground?.counts(),
      vehicles: sandbox.vehicles.length,
      people: sandbox.people.length,
      pickups: sandbox.pickups.length,
      isBoosted: rider.isBoosted,
    });

    draw(0);
    await scene.whenReadyAsync();
    resume();

    return {
      eggs,
      credits,
      report,
      pause,
      resume,
      setMaxPixelRatio: (maxPixelRatio) => {
        fitter.setMaxPixelRatio(maxPixelRatio);
      },
      setTraffic: (limit) => {
        traffic?.setLimit(limit);
      },
      setScooter: (id) => {
        if (scooter === id) return;
        rider.setHandling(SCOOTERS[id].handling);
        riderView.setScooter(id);
        scooter = id;
        redrawIfPaused();
      },
      setAppearance: (appearance) => {
        if (riderView.setAppearance(appearance)) redrawIfPaused();
      },
      dispose,
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
