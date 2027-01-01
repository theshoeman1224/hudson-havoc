import { CROWD, ENCOUNTERS, HANDLING, RIDER, SCORE, SIMULATION } from '../config/gameConfig';
import { GameEventLog, type GameEvent } from '../core/gameEvent';
import { createRandom } from '../core/random';
import { isInside } from '../core/region';
import { EggHunt } from '../easter-eggs/eggHunt';
import type { InputSnapshot } from '../input/inputSnapshot';
import { Crowd } from '../people/crowd';
import type { Person } from '../people/person';
import type { PhysicsWorld } from '../physics/physicsWorld';
import { RiderSimulation } from '../player/riderSimulation';
import type { RidePose } from '../player/safePoseHistory';
import { SessionScore, type Award } from '../scoring/sessionScore';
import type { Place } from '../world/place';
import type { TrafficSimulation, Vehicle } from '../traffic/trafficSimulation';
import { Encounters } from './encounters';
import { PlayAreas, type AreaGround, type LiveArea } from './playAreas';
import { TrafficBodies } from './trafficBodies';

export interface SandboxStep {
  readonly events: readonly GameEvent[];
  readonly awards: readonly Award[];
}

/** Everything about a session's result. Lives in memory only. */
export interface SessionSummary {
  readonly points: number;
  readonly multiplier: number;
  /** Remaining share of the combo time, from 1 down to 0. */
  readonly comboLeft: number;
  readonly bestMultiplier: number;
  readonly tricksLanded: number;
  /** Ids of the discoveries, in order. */
  readonly found: readonly string[];
}

const CROWD_SEED = 1;

/**
 * One session in a place: rider, loose objects, gadgets, discoveries and score. It knows
 * nothing about drawing, and creating a new one starts from zero. The physics world owns the
 * bodies and releases them.
 */
export class Sandbox {
  readonly rider: RiderSimulation;
  readonly #physics: PhysicsWorld;
  readonly #events = new GameEventLog();
  readonly #areas: PlayAreas;
  readonly #hunt: EggHunt;
  readonly #encounters = new Encounters(ENCOUNTERS);
  readonly #crowd: Crowd;
  readonly #score = new SessionScore(SCORE);
  readonly #foot = { x: 0, y: 0, z: 0 };
  readonly #lastFoot = { x: 0, y: 0, z: 0 };
  readonly #velocity = { x: 0, y: 0, z: 0 };
  readonly #traffic: TrafficSimulation | undefined;
  readonly #vehicles: TrafficBodies;
  #step = 0;

  constructor(
    physics: PhysicsWorld,
    place: Place,
    options: {
      readonly spawn?: RidePose;
      /** For places that load while riding. */
      readonly ground?: AreaGround | undefined;
      readonly traffic?: TrafficSimulation | undefined;
    } = {},
  ) {
    const { spawn = place.spawn, ground, traffic } = options;
    this.#traffic = traffic;
    this.#vehicles = new TrafficBodies(physics);
    this.#physics = physics;
    this.#areas = new PlayAreas(physics, place.areas, ground);
    this.#crowd = new Crowd({
      outings: place.outings ?? [],
      config: CROWD,
      // Every session meets the same people at the same places.
      random: createRandom(CROWD_SEED),
      stepSeconds: SIMULATION.stepSeconds,
      ground,
    });
    this.#hunt = new EggHunt(this.areas.flatMap(({ eggs }) => eggs));
    this.rider = new RiderSimulation({
      physics,
      handling: HANDLING,
      config: { ...RIDER, fallLimitY: place.fallLimitY },
      spawn,
      stepSeconds: SIMULATION.stepSeconds,
      events: this.#events,
    });
    this.rider.readFoot(this.#lastFoot);
  }

  get vehicles(): readonly Vehicle[] {
    return this.#traffic?.vehicles ?? [];
  }

  /** The people who are there right now. */
  get people(): readonly Person[] {
    return this.#crowd.people;
  }

  /** The play areas that are there right now. */
  get areas(): readonly LiveArea[] {
    return this.#areas.live;
  }

  get steps(): number {
    return this.#step;
  }

  summary(): SessionSummary {
    const { points, bestMultiplier, tricksLanded } = this.#score;
    const { multiplier, left } = this.#score.combo(this.#step);
    return {
      points,
      multiplier,
      comboLeft: left,
      bestMultiplier,
      tricksLanded,
      found: [...this.#hunt.found],
    };
  }

  /** Advances the rules and the physics world by one step. */
  step(input: InputSnapshot): SandboxStep {
    this.#step += 1;
    const events = [...this.rider.step(input)];
    if (this.#areas.update()) {
      this.#hunt.setEggs(this.areas.flatMap(({ eggs }) => eggs));
    }
    this.#useGadgets();
    this.#moveTraffic();
    this.#physics.step(SIMULATION.stepSeconds);
    for (const objectId of this.#areas.readProps()) {
      this.#events.add(this.#step, { type: 'toppled', objectId });
    }
    events.push(...this.#events.drain());

    const { mode, grounded } = this.rider;
    this.rider.readFoot(this.#foot);
    this.#crowd.step(this.#foot);
    const hunter = { foot: this.#foot, riding: mode === 'riding', grounded };
    for (const { id, points } of this.#hunt.step(hunter, events)) {
      this.#events.add(this.#step, { type: 'discovered', eggId: id, points });
    }
    const speed = mode === 'riding' ? this.rider.speed : 0;
    for (const remark of this.#encounters.step({ foot: this.#foot, speed }, this.areas)) {
      this.#events.add(this.#step, { type: 'spoke', ...remark });
    }
    events.push(...this.#events.drain());

    const awards = events
      .map((event) => this.#score.handle(event))
      .filter((award) => award !== undefined);
    return { events, awards };
  }

  #moveTraffic(): void {
    if (!this.#traffic) {
      return;
    }
    const [foot, last, velocity] = [this.#foot, this.#lastFoot, this.#velocity];
    this.rider.readFoot(foot);
    // Recovery moves the rider to a safe pose and holds them there. A fast ride is still motion.
    const recovering = this.rider.mode === 'recovering';
    for (const axis of ['x', 'y', 'z'] as const) {
      velocity[axis] = recovering ? 0 : (foot[axis] - last[axis]) / SIMULATION.stepSeconds;
      last[axis] = foot[axis];
    }
    const step = this.#traffic.step({ position: foot, velocity });
    this.#vehicles.follow(this.#traffic.vehicles, step);
    for (const { track } of step.honking) {
      const { x, z } = track.current.position;
      this.#events.add(this.#step, {
        type: 'honked',
        distance: Math.hypot(x - foot.x, z - foot.z),
      });
    }
  }

  #useGadgets(): void {
    this.rider.readFoot(this.#foot);
    const speed = Math.abs(this.rider.speed);
    for (const { id, pad, upSpeed, minSpeed } of this.areas.flatMap(({ gadgets }) => gadgets)) {
      if (speed >= minSpeed && isInside(pad, this.#foot) && this.rider.launch(upSpeed)) {
        this.#events.add(this.#step, { type: 'launched', objectId: id });
      }
    }
  }
}
