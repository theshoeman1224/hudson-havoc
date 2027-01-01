import {
  CROWD,
  DIGESTION_SECONDS,
  ENCOUNTERS,
  HANDLING,
  HICCUPS,
  PICKUPS,
  RIDER,
  SCORE,
  SIMULATION,
} from '../config/gameConfig';
import { GameEventLog, type GameEvent } from '../core/gameEvent';
import { createRandom } from '../core/random';
import { isInside } from '../core/region';
import { EggHunt } from '../easter-eggs/eggHunt';
import type { InputSnapshot } from '../input/inputSnapshot';
import { Crowd } from '../people/crowd';
import type { Person } from '../people/person';
import { FLYING_REMARKS, SPEAKER_NAMES } from '../people/remarks';
import type { PickupKind } from '../pickups/pickup';
import { Pickups, type LivePickup } from '../pickups/pickups';
import { createRayHit, type PhysicsWorld } from '../physics/physicsWorld';
import { Digestion } from '../player/digestion';
import { RIDER_ID, RIDER_NAME, RIDER_REMARKS, type RiderOccasion } from '../player/riderRemarks';
import { RiderSimulation } from '../player/riderSimulation';
import type { RidePose } from '../player/safePoseHistory';
import { Hiccups } from '../scooter/hiccups';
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
const HICCUP_SEED = 2;
/** Where a kiwi leaves the rider, in meters, and how far down the ground may be. */
const BEHIND_RIDER = 0.9;
const SEAT_HEIGHT = 0.8;
const DROP_DEPTH = 80;
/** Shortest time between two remarks from people in the air. */
const REMARK_STEPS = Math.round(1.5 / SIMULATION.stepSeconds);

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
  readonly #pickups: Pickups;
  readonly #hiccups = new Hiccups(HICCUPS, createRandom(HICCUP_SEED));
  readonly #digestion = new Digestion({
    seconds: DIGESTION_SECONDS,
    stepSeconds: SIMULATION.stepSeconds,
  });
  readonly #drop = createRayHit();
  /** Counts remarks, so that the rider says something else each time. */
  readonly #said = new Map<RiderOccasion, number>();
  readonly #score = new SessionScore(SCORE);
  readonly #foot = { x: 0, y: 0, z: 0 };
  readonly #lastFoot = { x: 0, y: 0, z: 0 };
  readonly #velocity = { x: 0, y: 0, z: 0 };
  readonly #traffic: TrafficSimulation | undefined;
  readonly #vehicles: TrafficBodies;
  /** Remarks of people who were sent flying, so that each says something else. */
  readonly #remarks = { adult: 0, kid: 0 };
  #quietUntil = 0;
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
    this.#pickups = new Pickups({
      spots: place.pickups ?? [],
      config: PICKUPS,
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

  /** The objects that can be picked up right now. */
  get pickups(): readonly LivePickup[] {
    return this.#pickups.live;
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
    const events = [...this.rider.step(this.#hiccups.drive(input, this.rider.speed))];
    if (this.#areas.update()) {
      this.#hunt.setEggs(this.areas.flatMap(({ eggs }) => eggs));
    }
    this.#useGadgets();
    this.#hiccup();
    this.#moveTraffic();
    this.#physics.step(SIMULATION.stepSeconds);
    for (const objectId of this.#areas.readProps()) {
      this.#events.add(this.#step, { type: 'toppled', objectId });
    }
    events.push(...this.#events.drain());

    const { mode, grounded } = this.rider;
    this.rider.readFoot(this.#foot);
    const hunter = { foot: this.#foot, riding: mode === 'riding', grounded };
    for (const { id, points } of this.#hunt.step(hunter, events)) {
      this.#events.add(this.#step, { type: 'discovered', eggId: id, points });
    }
    const speed = mode === 'riding' ? this.rider.speed : 0;
    const remarks = this.#encounters.step({ foot: this.#foot, speed }, this.areas);
    for (const { person, speakerId, wasHit } of remarks) {
      if (person && wasHit) {
        this.#events.add(this.#step, { type: 'bonked', personId: speakerId, person });
      }
    }
    for (const { speakerId, name, text, wasHit } of remarks) {
      this.#events.add(this.#step, { type: 'spoke', speakerId, name, text, wasHit });
    }
    this.#meetPeople(speed);
    this.#pickUp();
    this.#digest();
    events.push(...this.#events.drain());

    const awards = events
      .map((event) => this.#score.handle(event))
      .filter((award) => award !== undefined);
    return { events, awards };
  }

  #pickUp(): void {
    const canTake = this.rider.mode === 'riding';
    for (const { id, kind } of this.#pickups.step({ foot: this.#foot, canTake })) {
      this.#events.add(this.#step, { type: 'collected', pickupId: id, pickup: kind });
      this.#enjoy(kind);
    }
  }

  #enjoy(kind: PickupKind): void {
    switch (kind) {
      case 'gas':
        this.rider.boost();
        break;
      case 'beer':
        this.#hiccups.start();
        this.#say('beer');
        break;
      case 'kiwi':
        this.#digestion.eat();
        break;
    }
  }

  #say(occasion: RiderOccasion): void {
    const texts: readonly string[] = RIDER_REMARKS[occasion];
    const count = this.#said.get(occasion) ?? 0;
    this.#said.set(occasion, count + 1);
    const text = texts[count % texts.length] ?? '';
    const [speakerId, name] = [RIDER_ID, RIDER_NAME];
    this.#events.add(this.#step, { type: 'spoke', speakerId, name, text, wasHit: false });
  }

  #digest(): void {
    if (!this.#digestion.step(this.rider.mode === 'riding')) {
      return;
    }
    const { x, y, z } = this.#foot;
    const { heading } = this.rider;
    const from = {
      x: x - Math.sin(heading) * BEHIND_RIDER,
      y: y + SEAT_HEIGHT,
      z: z - Math.cos(heading) * BEHIND_RIDER,
    };
    const below = { ...from, y: from.y - DROP_DEPTH };
    const hasGround = this.#physics.castRay(from, below, this.#drop, { staticOnly: true });
    const groundY = hasGround ? this.#drop.point.y : y;
    this.#events.add(this.#step, { type: 'pooped', from, groundY });
    this.#say('poop');
  }

  #hiccup(): void {
    if (this.rider.mode !== 'riding') {
      // Nothing sobers up like a crash.
      this.#hiccups.stop();
    } else if (this.#hiccups.step(SIMULATION.stepSeconds)) {
      this.rider.launch(HICCUPS.upSpeed);
      this.#events.add(this.#step, { type: 'hiccuped' });
    }
  }

  #meetPeople(speed: number): void {
    const hit = this.#crowd.step({ foot: this.#foot, speed, heading: this.rider.heading });
    for (const { id, kind } of hit) {
      this.#events.add(this.#step, { type: 'bonked', personId: id, person: kind });
    }
    // One at a time: a whole class that talks at once cannot be read.
    const [first] = hit;
    if (first && this.#step >= this.#quietUntil) {
      const { id, kind } = first;
      const texts = FLYING_REMARKS[kind];
      const text = texts[this.#remarks[kind] % texts.length] ?? '';
      this.#remarks[kind] += 1;
      this.#quietUntil = this.#step + REMARK_STEPS;
      const name = SPEAKER_NAMES[kind];
      this.#events.add(this.#step, { type: 'spoke', speakerId: id, name, text, wasHit: true });
    }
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
    for (const { id, kind, track } of step.honking) {
      const { x, z } = track.current.position;
      this.#events.add(this.#step, {
        type: 'honked',
        vehicleId: id,
        vehicle: kind,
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
