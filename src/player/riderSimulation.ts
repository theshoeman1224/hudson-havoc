import { createPose, yawPitchRotation, type Pose, type Vec3 } from '../core/pose';
import { GameEventLog, type BumpTarget, type CrashCause, type GameEvent } from '../core/gameEvent';
import type { InputSnapshot } from '../input/inputSnapshot';
import {
  createRayHit,
  type BodyHit,
  type CapsuleShape,
  type PhysicsBodyHandle,
  type PhysicsWorld,
  type RayHit,
} from '../physics/physicsWorld';
import { Boost, type BoostConfig } from '../scooter/boost';
import {
  assertValidHandling,
  rideInAir,
  rideOnGround,
  type HandlingConfig,
  type RideMotion,
} from '../scooter/handling';
import {
  chooseTrick,
  secondsToGround,
  TrickFlight,
  type ActiveTrick,
  type TrickConfig,
} from '../scooter/tricks';
import { SafePoseHistory, type RidePose } from './safePoseHistory';

export interface RiderConfig {
  readonly capsule: CapsuleShape;
  readonly mass: number;
  /** Downward pull of the physics world, in m/s². */
  readonly gravity: number;
  readonly tricks: TrickConfig;
  readonly boost: BoostConfig;
  /** Gap below the capsule that still counts as touching the ground, in meters. */
  readonly groundTolerance: number;
  /** Steepest rideable ground, as the vertical part of its normal. */
  readonly minGroundNormalY: number;
  /** A jump pressed this long before landing still happens. */
  readonly jumpBufferSeconds: number;
  /** A jump pressed this long after riding off an edge still happens. */
  readonly coyoteSeconds: number;
  /** Ground contact is ignored this long after a jump. */
  readonly jumpLockoutSeconds: number;
  /** Shorter hops do not report a landing. */
  readonly minLandingAirSeconds: number;
  /** Horizontal speed lost in one step that causes a crash, in m/s. */
  readonly crashImpactSpeed: number;
  /** Weakest hit on a loose object that reports a bump, in N·s. */
  readonly minPropImpulse: number;
  /** Weakest hit on a wall that reports a bump, in N·s. */
  readonly minWallImpulse: number;
  /** Hits closer together than this are one bump; a single touch can push for several steps. */
  readonly bumpGapSeconds: number;
  readonly crashSeconds: number;
  readonly recoverSeconds: number;
  /** Motionless without ground contact for this long counts as wedged. */
  readonly stuckSeconds: number;
  readonly fallLimitY: number;
  /** Preferred distance between a crash and the recovery pose, in meters. */
  readonly recoveryClearance: number;
  readonly riderWreck: WreckShape;
  readonly scooterWreck: WreckShape;
}

/** A box that tumbles in place of a model during a crash. */
export interface WreckShape {
  readonly size: Readonly<Vec3>;
  /** Height of the box center above the ground when the crash starts. */
  readonly centerY: number;
}

export type RiderMode = 'riding' | 'crashed' | 'recovering';

/** Free-tumbling bodies that stand in for the rider and scooter during a crash. */
interface Wreck {
  readonly rider: PhysicsBodyHandle;
  readonly scooter: PhysicsBodyHandle;
}

const NO_PUSH: Readonly<Vec3> = { x: 0, y: 0, z: 0 };
const SAFE_POSE_INTERVAL_STEPS = 12;
const SAFE_POSE_CAPACITY = 24;
const SAFE_GROUND_NORMAL_Y = 0.96;
const STUCK_SPEED = 0.3;
/** Surfaces flatter than this are ground, not walls. */
const MAX_WALL_FLATNESS = 0.5;
const RECOVERY_LIFT = 0.1;
/** From higher than this there is always time for a trick. */
const TRICK_PROBE_DEPTH = 30;
const SPAWN_RING_RADIUS = 2.5;
const SPAWN_RING_POINTS = 8;

/**
 * Authoritative rider state: riding -> crashed -> recovering -> riding.
 * Call `step` once before each physics step; it reads the result of the previous one.
 */
export class RiderSimulation {
  readonly #physics: PhysicsWorld;
  #handling: HandlingConfig;
  readonly #config: RiderConfig;
  readonly #spawn: RidePose;
  readonly #stepSeconds: number;
  readonly #halfHeight: number;
  readonly #history = new SafePoseHistory(SAFE_POSE_CAPACITY);
  readonly #events: GameEventLog;
  readonly #tricks: TrickFlight;
  readonly #boost: Boost;
  readonly #ground: RayHit = createRayHit();
  readonly #below: RayHit = createRayHit();
  readonly #pose = createPose();
  readonly #motion: RideMotion;
  readonly #expected: Vec3 = { x: 0, y: 0, z: 0 };

  #mode: RiderMode = 'riding';
  #body: PhysicsBodyHandle | undefined;
  #wreck: Wreck | undefined;
  #step = 0;
  #modeSeconds = 0;
  #airSeconds = 0;
  #stuckSeconds = 0;
  #jumpBuffer = 0;
  #jumpLockout = 0;
  #canCoyoteJump = false;
  #grounded = false;
  #speed = 0;
  /** Strongest hit of the latest physics step. */
  #bump: { readonly into: BumpTarget; readonly impulse: number } | undefined;
  /** Time since the last reported bump. */
  #bumpSeconds = Infinity;

  constructor(options: {
    physics: PhysicsWorld;
    handling: HandlingConfig;
    config: RiderConfig;
    spawn: RidePose;
    stepSeconds: number;
    /** Share one log between everything that reports events, so that ids stay unique. */
    events?: GameEventLog;
  }) {
    assertValidHandling(options.handling);
    this.#physics = options.physics;
    this.#handling = options.handling;
    this.#config = options.config;
    this.#spawn = options.spawn;
    this.#stepSeconds = options.stepSeconds;
    this.#events = options.events ?? new GameEventLog();
    this.#tricks = new TrickFlight(options.config.tricks);
    this.#boost = new Boost(options.config.boost);
    this.#halfHeight = options.config.capsule.height / 2;
    this.#motion = { heading: options.spawn.heading, velocity: { x: 0, y: 0, z: 0 } };
    this.#standAt(options.spawn);
  }

  /** A swap keeps the current momentum, trick, collision body and recovery state. */
  setHandling(handling: HandlingConfig): void {
    assertValidHandling(handling);
    this.#handling = handling;
  }

  get mode(): RiderMode {
    return this.#mode;
  }
  get heading(): number {
    return this.#motion.heading;
  }
  get grounded(): boolean {
    return this.#grounded;
  }
  /** Horizontal speed in m/s; negative while reversing. */
  get speed(): number {
    return this.#speed;
  }
  /** Ground normal while grounded, otherwise straight up. */
  get groundNormal(): Readonly<Vec3> {
    return this.#ground.normal;
  }

  /** Pushes a rider beyond top speed for a moment. A crash ends it. */
  boost(): void {
    if (this.#mode === 'riding') {
      this.#boost.start();
    }
  }

  /** Whether a boost pushes right now. */
  get isBoosted(): boolean {
    return this.#boost.isPushing;
  }

  /** The trick being performed right now. */
  get trick(): ActiveTrick | undefined {
    return this.#tricks.active;
  }

  /** Copies the point between the wheels; while crashed, a point below the tumbling rider. */
  readFoot(out: Vec3): void {
    const body = this.#body ?? this.#wreck?.rider;
    body?.readPose(this.#pose);
    const { position } = this.#pose;
    out.x = position.x;
    out.y = position.y - this.#halfHeight;
    out.z = position.z;
  }

  /** Copies the tumbling poses and returns true while crashed. */
  readWreck(rider: Pose, scooter: Pose): boolean {
    if (!this.#wreck) {
      return false;
    }
    this.#wreck.rider.readPose(rider);
    this.#wreck.scooter.readPose(scooter);
    return true;
  }

  step(input: InputSnapshot): readonly GameEvent[] {
    this.#step += 1;
    this.#modeSeconds += this.#stepSeconds;
    switch (this.#mode) {
      case 'riding':
        this.#ride(input);
        break;
      case 'crashed':
        if (this.#modeSeconds >= this.#config.crashSeconds) {
          this.#recover();
        }
        break;
      case 'recovering':
        this.#hold();
        if (this.#modeSeconds >= this.#config.recoverSeconds) {
          this.#setMode('riding');
          this.#events.add(this.#step, { type: 'recovered' });
        }
        break;
    }
    return this.#events.drain();
  }

  /**
   * Throws a rider who is on the ground upwards, keeping the pace. Call it between `step` and the
   * physics step. Returns false when there is nothing to launch.
   */
  launch(upSpeed: number): boolean {
    if (this.#mode !== 'riding' || !this.#grounded || !this.#body) {
      return false;
    }
    const { velocity } = this.#motion;
    velocity.y = upSpeed;
    this.#body.setVelocity(velocity);
    this.#leaveGround();
    return true;
  }

  dispose(): void {
    this.#body?.dispose();
    this.#body = undefined;
    this.#removeWreck();
  }

  #ride(input: InputSnapshot): void {
    const body = this.#body;
    if (!body) {
      return;
    }
    const dt = this.#stepSeconds;
    const { velocity } = this.#motion;
    body.readPose(this.#pose);
    body.readVelocity(velocity);

    const pushX = velocity.x - this.#expected.x;
    const pushZ = velocity.z - this.#expected.z;
    const impact = Math.hypot(pushX, pushZ);
    if (impact >= this.#config.crashImpactSpeed) {
      this.#crash('impact', impact, { x: pushX / impact, y: 0, z: pushZ / impact });
      return;
    }
    if (this.#pose.position.y < this.#config.fallLimitY) {
      this.#crash('fell', 0);
      return;
    }

    this.#reportBump(dt);
    this.#updateGround(input);
    if (this.#grounded && !this.#touchDown()) {
      this.#crash('bailed', 0);
      return;
    }
    if (this.#stuckSeconds >= this.#config.stuckSeconds) {
      this.#crash('stuck', 0);
      return;
    }

    this.#boost.step(dt);
    if (this.#grounded) {
      const handling = this.#boost.tune(this.#handling);
      const drive = this.#boost.drive(input);
      rideOnGround(this.#motion, drive, this.#ground.normal, handling, dt);
      this.#rememberSafePose();
    } else {
      rideInAir(this.#motion, input, this.#handling, dt);
      this.#tricks.step(dt);
      if (input.jumpPressed && this.#canStartTrick()) {
        const trick = chooseTrick(input, this.#config.tricks);
        this.#tricks.start(trick);
        this.#jumpBuffer = 0;
        this.#events.add(this.#step, { type: 'trick', trick: trick.id });
      }
    }
    if (this.#jumpBuffer > 0 && (this.#grounded || this.#canCoyoteJump)) {
      this.#jump();
    }

    body.setVelocity(velocity);
    this.#expected.x = velocity.x;
    this.#expected.z = velocity.z;
    const forward =
      velocity.x * Math.sin(this.#motion.heading) + velocity.z * Math.cos(this.#motion.heading);
    this.#speed = Math.hypot(velocity.x, velocity.z) * (forward < 0 ? -1 : 1);
  }

  readonly #feelHit = ({ isStatic, impulse, flatness }: Readonly<BodyHit>): void => {
    const { minPropImpulse, minWallImpulse } = this.#config;
    const counts = isStatic
      ? flatness <= MAX_WALL_FLATNESS && impulse >= minWallImpulse
      : impulse >= minPropImpulse;
    if (counts && impulse > (this.#bump?.impulse ?? 0)) {
      this.#bump = { into: isStatic ? 'wall' : 'prop', impulse };
    }
  };

  #reportBump(dt: number): void {
    this.#bumpSeconds += dt;
    if (this.#bump) {
      if (this.#bumpSeconds >= this.#config.bumpGapSeconds) {
        this.#events.add(this.#step, { type: 'bumped', ...this.#bump });
        this.#bumpSeconds = 0;
      }
      this.#bump = undefined;
    }
  }

  #updateGround(input: InputSnapshot): void {
    const dt = this.#stepSeconds;
    const config = this.#config;
    this.#jumpLockout = Math.max(0, this.#jumpLockout - dt);
    this.#jumpBuffer = input.jumpPressed
      ? config.jumpBufferSeconds
      : Math.max(0, this.#jumpBuffer - dt);

    if (this.#jumpLockout === 0 && this.#probeGround()) {
      this.#grounded = true;
      this.#canCoyoteJump = true;
      this.#stuckSeconds = 0;
      return;
    }
    this.#grounded = false;
    this.#airSeconds += dt;
    this.#canCoyoteJump &&= this.#airSeconds <= config.coyoteSeconds;
    this.#levelGroundNormal();
    const { x, y, z } = this.#motion.velocity;
    // At the top of a jump speed is briefly low, so require it to last.
    this.#stuckSeconds = Math.hypot(x, y, z) < STUCK_SPEED ? this.#stuckSeconds + dt : 0;
  }

  /** Ends a flight. Returns false if the wheels were not under the rider. */
  #touchDown(): boolean {
    const airSeconds = this.#airSeconds;
    this.#airSeconds = 0;
    const tricks = this.#tricks.land();
    if (tricks && airSeconds >= this.#config.minLandingAirSeconds) {
      this.#events.add(this.#step, { type: 'landed', airSeconds, tricks });
    }
    return tricks !== undefined;
  }

  /** A press just after leaving an edge is a late jump, and one just before landing an early jump. */
  #canStartTrick(): boolean {
    if (this.#tricks.active || this.#canCoyoteJump) {
      return false;
    }
    const { x, y, z } = this.#pose.position;
    const footY = y - this.#halfHeight;
    const hasGround = this.#physics.castRay(
      { x, y, z },
      { x, y: footY - TRICK_PROBE_DEPTH, z },
      this.#below,
      { ignore: this.#body },
    );
    const { gravity, tricks } = this.#config;
    return (
      !hasGround ||
      secondsToGround(footY - this.#below.point.y, this.#motion.velocity.y, gravity) >=
        tricks.minAirSeconds
    );
  }

  #probeGround(): boolean {
    const { x, y, z } = this.#pose.position;
    const reach = this.#halfHeight + this.#config.groundTolerance;
    return (
      this.#physics.castRay({ x, y, z }, { x, y: y - reach, z }, this.#ground, {
        ignore: this.#body,
      }) && this.#ground.normal.y >= this.#config.minGroundNormalY
    );
  }

  #levelGroundNormal(): void {
    Object.assign(this.#ground.normal, { x: 0, y: 1, z: 0 });
  }

  #jump(): void {
    // Keep upward ramp speed, so jumping at the lip goes higher.
    const { velocity } = this.#motion;
    velocity.y = Math.max(velocity.y, 0) + this.#handling.jumpSpeed;
    this.#leaveGround();
    this.#events.add(this.#step, { type: 'jumped' });
  }

  #leaveGround(): void {
    this.#jumpBuffer = 0;
    this.#jumpLockout = this.#config.jumpLockoutSeconds;
    this.#canCoyoteJump = false;
    this.#grounded = false;
  }

  #rememberSafePose(): void {
    if (
      this.#step % SAFE_POSE_INTERVAL_STEPS === 0 &&
      this.#ground.normal.y >= SAFE_GROUND_NORMAL_Y
    ) {
      this.#history.record(this.#ground.point, this.#motion.heading);
    }
  }

  #crash(cause: CrashCause, impactSpeed: number, push: Readonly<Vec3> = NO_PUSH): void {
    const { heading, velocity } = this.#motion;
    const { riderWreck, scooterWreck } = this.#config;
    const { x, z } = this.#pose.position;
    const footY = this.#pose.position.y - this.#halfHeight;
    this.#body?.dispose();
    this.#body = undefined;

    // Tumble forwards: rotate about the rider's right-hand axis.
    const right = { x: Math.cos(heading), z: -Math.sin(heading) };
    const spin = (rate: number): Vec3 => ({ x: right.x * rate, y: rate / 3, z: right.z * rate });
    const rotation = yawPitchRotation(heading, 0);
    this.#wreck = {
      rider: this.#physics.createBody({
        shape: { kind: 'box', size: riderWreck.size },
        mass: 60,
        position: { x, y: footY + riderWreck.centerY, z },
        rotation,
        restitution: 0.4,
        linearVelocity: {
          x: velocity.x * 0.6 + push.x * 2.5,
          y: 5.5,
          z: velocity.z * 0.6 + push.z * 2.5,
        },
        angularVelocity: spin(7),
      }),
      scooter: this.#physics.createBody({
        shape: { kind: 'box', size: scooterWreck.size },
        mass: 15,
        position: { x, y: footY + scooterWreck.centerY, z },
        rotation,
        restitution: 0.4,
        linearVelocity: { x: velocity.x * 0.4 + push.x, y: 3, z: velocity.z * 0.4 + push.z },
        angularVelocity: spin(-5),
      }),
    };
    this.#grounded = false;
    this.#tricks.reset();
    this.#boost.stop();
    this.#speed = 0;
    this.#setMode('crashed');
    this.#events.add(this.#step, { type: 'crashed', cause, impactSpeed });
  }

  #recover(): void {
    const crash = this.#pose.position;
    const foot = { x: crash.x, y: crash.y - this.#halfHeight, z: crash.z };
    this.#removeWreck();
    this.#standAt(this.#findRecoveryPose(foot));
    this.#setMode('recovering');
  }

  #findRecoveryPose(crashFoot: Vec3): RidePose {
    const { foot: spawn, heading } = this.#spawn;
    const ring = Array.from({ length: SPAWN_RING_POINTS }, (_, index): RidePose => {
      const angle = (index / SPAWN_RING_POINTS) * 2 * Math.PI;
      return {
        heading,
        foot: {
          x: spawn.x + Math.sin(angle) * SPAWN_RING_RADIUS,
          y: spawn.y,
          z: spawn.z + Math.cos(angle) * SPAWN_RING_RADIUS,
        },
      };
    });
    const candidates = [
      ...this.#history.candidates(crashFoot, this.#config.recoveryClearance),
      this.#spawn,
      ...ring,
    ];
    return candidates.find((pose) => this.#isStandable(pose)) ?? this.#spawn;
  }

  /** The world may have changed since a pose was recorded, so check for room and ground again. */
  #isStandable({ foot: { x, y, z } }: RidePose): boolean {
    const center = { x, y: y + this.#halfHeight + RECOVERY_LIFT, z };
    const hasGround = this.#physics.castRay(center, { x, y: y - 0.3, z }, this.#ground, {
      // The roof of a vehicle that has driven on since is no place to stand.
      staticOnly: true,
    });
    return (
      hasGround &&
      this.#ground.normal.y >= SAFE_GROUND_NORMAL_Y &&
      this.#physics.isClear(this.#config.capsule, center)
    );
  }

  #standAt({ foot, heading }: RidePose): void {
    this.#body = this.#physics.createBody({
      shape: this.#config.capsule,
      mass: this.#config.mass,
      position: { x: foot.x, y: foot.y + this.#halfHeight + RECOVERY_LIFT, z: foot.z },
      character: true,
      onHit: this.#feelHit,
    });
    this.#motion.heading = heading;
    Object.assign(this.#motion.velocity, { x: 0, y: 0, z: 0 });
    Object.assign(this.#expected, { x: 0, z: 0 });
    this.#levelGroundNormal();
    this.#airSeconds = 0;
    this.#stuckSeconds = 0;
    this.#jumpBuffer = 0;
    this.#jumpLockout = 0;
    this.#canCoyoteJump = false;
    this.#speed = 0;
    this.#bump = undefined;
  }

  /** Lets the rider settle under gravity but not drift while control is locked. */
  #hold(): void {
    const { velocity } = this.#motion;
    this.#body?.readVelocity(velocity);
    velocity.x = 0;
    velocity.z = 0;
    velocity.y = Math.min(velocity.y, 0);
    this.#body?.setVelocity(velocity);
  }

  #removeWreck(): void {
    this.#wreck?.rider.dispose();
    this.#wreck?.scooter.dispose();
    this.#wreck = undefined;
  }

  #setMode(mode: RiderMode): void {
    this.#mode = mode;
    this.#modeSeconds = 0;
  }
}
