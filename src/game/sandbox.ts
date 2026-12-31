import { HANDLING, RIDER, SCORE, SIMULATION } from '../config/gameConfig';
import { GameEventLog, type GameEvent } from '../core/gameEvent';
import { PoseTrack } from '../core/poseTrack';
import { isInside } from '../core/region';
import { assertValidEggs } from '../easter-eggs/easterEgg';
import { EggHunt } from '../easter-eggs/eggHunt';
import type { InputSnapshot } from '../input/inputSnapshot';
import type { PhysicsBodyHandle, PhysicsWorld } from '../physics/physicsWorld';
import { RiderSimulation } from '../player/riderSimulation';
import type { RidePose } from '../player/safePoseHistory';
import { SessionScore, type Award } from '../scoring/sessionScore';
import type { Prop } from '../world/model';
import { EASTER_EGGS, GADGETS, LANDMARKS, PROPS, type Landmark } from '../world/playground';
import { createProps, createStaticObjects, SPAWN } from '../world/testBlock';
import { ToppleWatch } from '../world/toppleWatch';

export interface SandboxProp extends Prop {
  readonly track: PoseTrack;
}

interface WatchedProp extends SandboxProp {
  readonly handle: PhysicsBodyHandle;
  readonly watch: ToppleWatch;
}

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

function createLandmarkBody(physics: PhysicsWorld, { at, collider }: Landmark): void {
  if (collider) {
    physics.createBody({
      shape: { kind: 'box', size: collider },
      mass: null,
      position: { x: at.x, y: at.y + collider.y / 2, z: at.z },
    });
  }
}

/**
 * One session on the test block: rider, loose objects, gadgets, discoveries and score. It knows
 * nothing about drawing, and creating a new one starts from zero. The physics world owns the
 * bodies and releases them.
 */
export class Sandbox {
  readonly rider: RiderSimulation;
  readonly props: readonly SandboxProp[];
  readonly #props: readonly WatchedProp[];
  readonly #physics: PhysicsWorld;
  readonly #events = new GameEventLog();
  readonly #hunt = new EggHunt(EASTER_EGGS);
  readonly #score = new SessionScore(SCORE);
  readonly #foot = { x: 0, y: 0, z: 0 };
  #step = 0;

  constructor(physics: PhysicsWorld, looseProps: number, spawn: RidePose = SPAWN) {
    const props = [...createProps(looseProps), ...PROPS];
    assertValidEggs(EASTER_EGGS, {
      objectIds: new Set(props.map(({ id }) => id)),
      landmarkIds: new Set(LANDMARKS.map(({ id }) => id)),
    });
    this.#physics = physics;
    for (const { body } of createStaticObjects()) {
      physics.createBody(body);
    }
    for (const landmark of [...LANDMARKS, ...GADGETS]) {
      createLandmarkBody(physics, landmark);
    }
    this.#props = props.map((prop) => {
      const handle = physics.createBody(prop.body);
      const track = new PoseTrack();
      handle.readPose(track.current);
      track.advance();
      return { ...prop, handle, track, watch: new ToppleWatch(track.current) };
    });
    this.props = this.#props;
    this.rider = new RiderSimulation({
      physics,
      handling: HANDLING,
      config: RIDER,
      spawn,
      stepSeconds: SIMULATION.stepSeconds,
      events: this.#events,
    });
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
    this.#useGadgets();
    this.#physics.step(SIMULATION.stepSeconds);
    for (const { id, handle, track, watch } of this.#props) {
      track.advance();
      handle.readPose(track.current);
      if (watch.step(track.current)) {
        this.#events.add(this.#step, { type: 'toppled', objectId: id });
      }
    }
    events.push(...this.#events.drain());

    const { mode, grounded } = this.rider;
    this.rider.readFoot(this.#foot);
    const hunter = { foot: this.#foot, riding: mode === 'riding', grounded };
    for (const { id, points } of this.#hunt.step(hunter, events)) {
      this.#events.add(this.#step, { type: 'discovered', eggId: id, points });
    }
    events.push(...this.#events.drain());

    const awards = events
      .map((event) => this.#score.handle(event))
      .filter((award) => award !== undefined);
    return { events, awards };
  }

  #useGadgets(): void {
    this.rider.readFoot(this.#foot);
    const speed = Math.abs(this.rider.speed);
    for (const { id, pad, upSpeed, minSpeed } of GADGETS) {
      if (speed >= minSpeed && isInside(pad, this.#foot) && this.rider.launch(upSpeed)) {
        this.#events.add(this.#step, { type: 'launched', objectId: id });
      }
    }
  }
}
