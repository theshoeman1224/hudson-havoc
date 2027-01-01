import { yawPitchRotation, type Vec3 } from '../core/pose';
import { PoseTrack } from '../core/poseTrack';
import type { Lane, LaneGraph, Path, Turn } from './laneGraph';
import { VEHICLE_KINDS, VEHICLES, type VehicleKind, type VehicleShape } from './vehicles';

export interface TrafficConfig {
  /** Vehicles appear and disappear at these distances from the rider, hidden by haze. */
  readonly appearFrom: number;
  readonly appearTo: number;
  readonly vanishBeyond: number;
  /** No vehicle starts closer to the rider than this when a session begins. */
  readonly startClear: number;
  /** Free distance around a new vehicle, in meters. */
  readonly appearClear: number;
  /** In m/s². */
  readonly acceleration: number;
  readonly braking: number;
  readonly hardestBraking: number;
  /** Time and distance kept to whatever is in front. */
  readonly gapSeconds: number;
  readonly gapMeters: number;
  /** Vehicles stop if the rider is this close to the side of their way. */
  readonly sideRoom: number;
  /** Someone with right of way who arrives sooner than this goes first. */
  readonly yieldSeconds: number;
  /** After waiting this long, take the next free moment. */
  readonly patienceSeconds: number;
  /** A vehicle that stood this long disappears once nobody can see it. */
  readonly stuckSeconds: number;
  /** Braking harder than this for the rider, in m/s², deserves the horn at once. */
  readonly hornBraking: number;
  /** Being held up by the rider for this long does as well. */
  readonly hornSeconds: number;
  /** Held up means driving slower than this share of what the street allows. */
  readonly hornPace: number;
  /** Shortest time between two honks of the same driver. */
  readonly hornGapSeconds: number;
}

/** The rider, as far as drivers care. */
export interface Obstacle {
  readonly position: Readonly<Vec3>;
  readonly velocity: Readonly<Vec3>;
}

export interface Vehicle {
  /** Never reused within a session. */
  readonly id: number;
  readonly kind: VehicleKind;
  readonly paint: number;
  /** In m/s. */
  readonly speed: number;
  /** The point on the road between the axles. */
  readonly track: PoseTrack;
}

export interface TrafficStep {
  readonly added: readonly Vehicle[];
  readonly removed: readonly Vehicle[];
  /** Vehicles that honk at the rider. */
  readonly honking: readonly Vehicle[];
}

interface Driver extends Vehicle {
  readonly shape: VehicleShape;
  speed: number;
  /** The lane, or the turn the front bumper is on. */
  lane: Lane;
  onTurn: boolean;
  /** Next turn, or the current one. */
  turn: Turn | undefined;
  /** Whether the way through the junction ahead is reserved. */
  hasWay: boolean;
  /** Time spent standing since then. */
  heldSeconds: number;
  /** Distance of the front bumper along the current path. */
  distance: number;
  /** Paths behind the current one, latest first. */
  behind: Path[];
  /** The turn just left, while the rear is still on it. */
  leaving: Turn | undefined;
  waitedSeconds: number;
  stoodSeconds: number;
  /** How long the rider has been holding them up. */
  riderSeconds: number;
  sinceHorn: number;
}

/** Places where a vehicle can appear, spread over all lanes. */
interface Entry extends Vec3 {
  readonly lane: Lane;
  readonly distance: number;
  /** Direction of travel. */
  readonly east: number;
  readonly north: number;
}

const ENTRY_SPACING = 12;
const ENTRY_TRIES = 6;
/** Steps between two looks at which vehicles to add or remove. */
const CHECK_STEPS = 10;
const LOOK_AHEAD = 45;
const OBSTACLE_STEP = 1.5;
/** Slower than this counts as standing. */
const STANDING = 0.3;
/** Distance from the stop line within which a waiting driver has arrived. */
const AT_LINE = 2;
/** Seconds after which a driver who cannot make use of the right of way loses it. */
const MAX_HOLD = 2;
/** Assumed speed of drivers who start again, in m/s. */
const SLOWEST_ARRIVAL = 3;
/** Height difference from which rider and road are on different levels. */
const LEVEL = 3;

function pathOf({ onTurn, turn, lane }: Driver): Path {
  return onTurn && turn ? turn.path : lane.path;
}

/**
 * Drives a bounded number of vehicles along lanes. Everything is decided per step from positions
 * alone, so the same seed and rider give the same traffic. Knows nothing about physics or drawing.
 */
export class TrafficSimulation {
  readonly #config: TrafficConfig;
  readonly #random: () => number;
  readonly #stepSeconds: number;
  /** Whether there is ground at a place. */
  readonly #isOpen: (x: number, z: number) => boolean;
  readonly #entries: readonly Entry[];
  readonly #drivers: Driver[] = [];
  #limit: number;
  #nextId = 1;
  #steps = 0;
  readonly #point: Vec3 = { x: 0, y: 0, z: 0 };
  readonly #front: Vec3 = { x: 0, y: 0, z: 0 };
  readonly #rear: Vec3 = { x: 0, y: 0, z: 0 };

  constructor(options: {
    graph: LaneGraph;
    config: TrafficConfig;
    limit: number;
    random: () => number;
    stepSeconds: number;
    isOpen: (x: number, z: number) => boolean;
  }) {
    this.#config = options.config;
    this.#limit = options.limit;
    this.#random = options.random;
    this.#stepSeconds = options.stepSeconds;
    this.#isOpen = options.isOpen;
    this.#entries = options.graph.lanes.flatMap((lane) => this.#entriesOf(lane));
  }

  get vehicles(): readonly Vehicle[] {
    return this.#drivers;
  }

  /** The largest number of vehicles from now on. Surplus ones leave when nobody sees them. */
  setLimit(limit: number): void {
    this.#limit = limit;
  }

  step(rider: Obstacle): TrafficStep {
    const added: Vehicle[] = [];
    const removed: Vehicle[] = [];
    if (this.#steps === 0) {
      this.#fill(rider.position, added);
    } else if (this.#steps % CHECK_STEPS === 0) {
      this.#remove(rider.position, removed);
      const { appearFrom, appearTo } = this.#config;
      this.#appear(rider.position, appearFrom, appearTo, added);
    }
    this.#steps += 1;
    const honking = this.#drivers.filter((driver) => this.#drive(driver, rider));
    for (const driver of this.#drivers) {
      driver.track.advance();
      this.#writePose(driver);
    }
    for (const { track } of added) {
      track.advance();
    }
    return { added, removed, honking };
  }

  // Coming and going

  #entriesOf(lane: Lane): Entry[] {
    const entries: Entry[] = [];
    const longest = Math.max(...Object.values(VEHICLES).map(({ length }) => length));
    const ahead = { x: 0, y: 0, z: 0 };
    for (let at = longest + 1; at < lane.path.length - 4; at += ENTRY_SPACING) {
      const point = { x: 0, y: 0, z: 0 };
      lane.path.readPoint(at, point);
      lane.path.readPoint(at + 1, ahead);
      entries.push({
        ...point,
        lane,
        distance: at,
        east: ahead.x - point.x,
        north: ahead.z - point.z,
      });
    }
    return entries;
  }

  #fill(rider: Readonly<Vec3>, added: Vehicle[]): void {
    const { startClear, appearTo } = this.#config;
    for (let tries = 0; tries < this.#limit * 3; tries += 1) {
      this.#appear(rider, startClear, appearTo, added);
    }
  }

  /** Adds at most one vehicle, between two distances from the rider. */
  #appear(rider: Readonly<Vec3>, nearest: number, farthest: number, added: Vehicle[]): void {
    if (this.#drivers.length >= this.#limit) {
      return;
    }
    const choices = this.#entries.filter(({ x, z }) => {
      const distance = Math.hypot(x - rider.x, z - rider.z);
      return distance >= nearest && distance <= farthest;
    });
    for (let tries = 0; tries < ENTRY_TRIES && choices.length > 0; tries += 1) {
      const entry = choices[Math.floor(this.#random() * choices.length)];
      if (!entry) {
        return;
      }
      const { x, z, east, north, lane, distance } = entry;
      // Whoever drives away would soon be gone again.
      const isLeaving = east * (rider.x - x) + north * (rider.z - z) < 0;
      if ((isLeaving && nearest > this.#config.startClear) || !this.#isFree(entry)) {
        continue;
      }
      const driver = this.#createDriver(lane, distance);
      this.#writePose(driver);
      this.#drivers.push(driver);
      added.push(driver);
      return;
    }
  }

  #isFree({ x, z }: Entry): boolean {
    return (
      this.#isOpen(x, z) &&
      this.#drivers.every(({ track }) => {
        const { position } = track.current;
        return Math.hypot(position.x - x, position.z - z) >= this.#config.appearClear;
      })
    );
  }

  #createDriver(lane: Lane, distance: number): Driver {
    const total = VEHICLE_KINDS.reduce((sum, kind) => sum + VEHICLES[kind].share, 0);
    let ticket = this.#random() * total;
    const kind =
      VEHICLE_KINDS.find((candidate) => {
        ticket -= VEHICLES[candidate].share;
        return ticket < 0;
      }) ?? 'wagon';
    const shape = VEHICLES[kind];
    const id = this.#nextId;
    this.#nextId += 1;
    return {
      id,
      kind,
      shape,
      paint: Math.floor(this.#random() * shape.paints),
      track: new PoseTrack(),
      speed: lane.path.speed * 0.8,
      lane,
      onTurn: false,
      turn: this.#chooseTurn(lane),
      hasWay: false,
      heldSeconds: 0,
      distance,
      behind: [],
      leaving: undefined,
      waitedSeconds: 0,
      stoodSeconds: 0,
      riderSeconds: 0,
      sinceHorn: Infinity,
    };
  }

  #remove(rider: Readonly<Vec3>, removed: Vehicle[]): void {
    const { vanishBeyond, appearFrom, stuckSeconds } = this.#config;
    // Keep the original order. Only write to slots already visited by the iterator.
    let kept = 0;
    for (const driver of this.#drivers) {
      const { x, z } = driver.track.current.position;
      const distance = Math.hypot(x - rider.x, z - rider.z);
      const isUnwanted =
        this.#drivers.length - removed.length > this.#limit ||
        driver.stoodSeconds > stuckSeconds ||
        !driver.turn;
      if (distance > vanishBeyond || !this.#isOpen(x, z) || (isUnwanted && distance > appearFrom)) {
        removed.push(driver);
      } else {
        this.#drivers[kept++] = driver;
      }
    }
    this.#drivers.length = kept;
  }

  /** Mostly straight on. */
  #chooseTurn({ turns }: Lane): Turn | undefined {
    const weights = turns.map(({ priority }) => (priority % 3 === 0 ? 3 : 1.5));
    let ticket = this.#random() * weights.reduce((sum, weight) => sum + weight, 0);
    return turns.find((_, index) => (ticket -= weights[index] ?? 0) < 0) ?? turns[0];
  }

  // Driving

  /** Moves one vehicle on. Returns whether it honks. */
  #drive(driver: Driver, rider: Obstacle): boolean {
    const dt = this.#stepSeconds;
    const { hardestBraking, hornBraking, hornSeconds, hornPace, hornGapSeconds } = this.#config;
    const { speed } = driver;
    const way = this.#follow(driver, this.#gapToTraffic(driver), this.#allowedSpeed(driver));
    const stop = this.#mayGoOn(driver)
      ? Infinity
      : this.#follow(
          driver,
          { gap: pathOf(driver).length - driver.distance + this.#config.gapMeters, speed: 0 },
          Infinity,
        );
    const obstacle = this.#gapToRider(driver, rider);
    const forRider = this.#follow(driver, obstacle, Infinity);
    const wanted = Math.min(way, stop, forRider);
    const change = Math.max(wanted, -hardestBraking);
    driver.speed = Math.max(0, speed + change * dt);
    driver.distance += ((speed + driver.speed) / 2) * dt;

    const stands = driver.speed < STANDING;
    driver.stoodSeconds = stands ? driver.stoodSeconds + dt : 0;
    driver.waitedSeconds = stands ? driver.waitedSeconds + dt : driver.waitedSeconds;
    driver.heldSeconds = stands ? driver.heldSeconds + dt : 0;
    if (driver.hasWay && !driver.onTurn && driver.heldSeconds > MAX_HOLD) {
      // Something else is in the way, so let others through.
      driver.hasWay = false;
    }
    driver.sinceHorn += dt;
    const isRiderInWay = forRider <= Math.min(way, stop) && obstacle.gap < LOOK_AHEAD;
    const isHeldUp = isRiderInWay && driver.speed < pathOf(driver).speed * hornPace;
    driver.riderSeconds = isHeldUp ? driver.riderSeconds + dt : 0;
    const mustBrake = isRiderInWay && forRider < -hornBraking && speed > SLOWEST_ARRIVAL;
    const honks =
      (mustBrake || driver.riderSeconds > hornSeconds) && driver.sinceHorn > hornGapSeconds;
    if (honks) {
      driver.sinceHorn = 0;
    }
    this.#moveOn(driver);
    return honks;
  }

  /** Acceleration that keeps the distance to something ahead (intelligent driver model). */
  #follow(
    { speed }: Driver,
    { gap, speed: other }: { readonly gap: number; readonly speed: number },
    allowed: number,
  ): number {
    const { acceleration, braking, gapSeconds, gapMeters } = this.#config;
    // Easing off is gentle; only something in the way makes a driver brake hard.
    const free = Math.max(acceleration * (1 - (speed / allowed) ** 4), -braking);
    if (gap >= LOOK_AHEAD) {
      return free;
    }
    const closing = (speed * (speed - other)) / (2 * Math.sqrt(acceleration * braking));
    const wanted = gapMeters + Math.max(0, speed * gapSeconds + closing);
    return free - acceleration * (wanted / Math.max(gap, 0.1)) ** 2;
  }

  #allowedSpeed(driver: Driver): number {
    const path = pathOf(driver);
    if (driver.onTurn || !driver.turn) {
      return path.speed;
    }
    const left = Math.max(path.length - driver.distance, 0);
    return Math.min(
      path.speed,
      Math.sqrt(driver.turn.path.speed ** 2 + 2 * this.#config.braking * 0.7 * left),
    );
  }

  /** The paths a driver will take, with the distance to the start of each. */
  #route(driver: Driver): { readonly path: Path; readonly start: number }[] {
    const { lane, turn, distance, onTurn } = driver;
    if (!turn) {
      return [{ path: lane.path, start: -distance }];
    }
    const turnStart = onTurn ? -distance : lane.path.length - distance;
    const route = [
      { path: turn.path, start: turnStart },
      { path: turn.to.path, start: turnStart + turn.path.length },
    ];
    return onTurn ? route : [{ path: lane.path, start: -distance }, ...route];
  }

  #gapToTraffic(driver: Driver): { gap: number; speed: number } {
    const nearest = { gap: Infinity, speed: 0 };
    const route = this.#route(driver);
    for (const other of this.#drivers) {
      if (other === driver) {
        continue;
      }
      for (const { path, start } of route) {
        const rear = this.#rearOn(other, path);
        if (rear === undefined) {
          continue;
        }
        const gap = start + rear;
        // Behind, or side by side at the start of a junction, where the one ahead goes first.
        const isAhead = gap + other.shape.length > 0 && (gap > -1 || other.id < driver.id);
        if (isAhead && gap < nearest.gap) {
          nearest.gap = gap;
          nearest.speed = other.speed;
        }
      }
    }
    return nearest;
  }

  /** Where the rear bumper of a vehicle is, measured along a path that it is on or has left. */
  #rearOn(driver: Driver, path: Path): number | undefined {
    let rear = driver.distance - driver.shape.length;
    if (pathOf(driver) === path) {
      return rear;
    }
    for (const earlier of driver.behind) {
      if (rear >= 0) {
        return undefined;
      }
      rear += earlier.length;
      if (earlier === path) {
        return rear;
      }
    }
    return undefined;
  }

  #gapToRider(
    driver: Driver,
    { position, velocity }: Obstacle,
  ): { readonly gap: number; readonly speed: number } {
    const none = { gap: Infinity, speed: 0 };
    const { x, z } = driver.track.current.position;
    if (Math.hypot(position.x - x, position.z - z) > LOOK_AHEAD + driver.shape.length) {
      return none;
    }
    const point = this.#point;
    const reach = driver.shape.width / 2 + this.#config.sideRoom;
    let nearest: { gap: number; speed: number } = none;
    let nearestOffset = reach;
    const next = this.#front;
    for (const { path, start } of this.#route(driver)) {
      for (
        let gap = Math.max(start, 0);
        gap < Math.min(start + path.length, LOOK_AHEAD);
        gap += OBSTACLE_STEP
      ) {
        path.readPoint(gap - start, point);
        const offset = Math.hypot(position.x - point.x, position.z - point.z);
        if (offset < nearestOffset && Math.abs(position.y - point.y) < LEVEL) {
          path.readPoint(gap - start + 1, next);
          nearestOffset = offset;
          nearest = {
            gap: Math.max(gap - 1, 0),
            speed: Math.max(0, velocity.x * (next.x - point.x) + velocity.z * (next.z - point.z)),
          };
        } else if (nearest !== none) {
          return nearest;
        }
      }
    }
    return nearest;
  }

  /** Reserves the way through the junction ahead if possible. */
  #mayGoOn(driver: Driver): boolean {
    const { turn, onTurn, lane, speed, distance } = driver;
    if (onTurn || driver.hasWay) {
      return true;
    }
    if (!turn) {
      return false;
    }
    const left = lane.path.length - distance;
    if (left > speed ** 2 / (2 * this.#config.braking) + 10) {
      return true;
    }
    driver.hasWay = this.#isWayFree(driver, turn);
    driver.heldSeconds = 0;
    return driver.hasWay;
  }

  #isWayFree(driver: Driver, turn: Turn): boolean {
    // In a short street whoever is there now will soon have to stop.
    const isShort = turn.to.path.length < LOOK_AHEAD;
    let room = Infinity;
    let taken = 0;
    for (const other of this.#drivers) {
      if (other === driver) {
        continue;
      }
      const { turn: theirs, leaving } = other;
      const isAhead = other.lane === driver.lane && other.distance > driver.distance;
      if (isAhead && !other.onTurn && !other.hasWay) {
        return false;
      }
      if (theirs && (other.onTurn || other.hasWay)) {
        if (turn.conflicts.has(theirs)) {
          return false;
        }
        if (theirs.to === turn.to) {
          taken += other.shape.length + this.#config.gapMeters;
        }
      }
      if (leaving && turn.conflicts.has(leaving)) {
        return false;
      }
      if (other.lane === turn.to && !other.onTurn && (other.speed < 3 || isShort)) {
        room = Math.min(room, other.distance - other.shape.length);
      }
      const isRival =
        theirs && !other.onTurn && other.lane !== driver.lane && turn.conflicts.has(theirs);
      if (isRival && this.#goesFirst(other, theirs, driver, turn)) {
        return false;
      }
    }
    // Never stop in the middle of a junction because the street behind it is full.
    return room - taken >= driver.shape.length + this.#config.gapMeters;
  }

  /** Whether someone who also waits for a junction or comes near it has the right of way. */
  #goesFirst(other: Driver, theirs: Turn, driver: Driver, turn: Turn): boolean {
    const isImpatient = this.#isImpatient(driver);
    if (this.#isImpatient(other)) {
      const longer = other.waitedSeconds - driver.waitedSeconds;
      return !isImpatient || longer > 0 || (longer === 0 && other.id < driver.id);
    }
    const seconds =
      (other.lane.path.length - other.distance) / Math.max(other.speed, SLOWEST_ARRIVAL);
    return !isImpatient && theirs.priority < turn.priority && seconds < this.#config.yieldSeconds;
  }

  #isImpatient({ waitedSeconds, lane, distance, onTurn }: Driver): boolean {
    return (
      !onTurn &&
      waitedSeconds > this.#config.patienceSeconds &&
      lane.path.length - distance < AT_LINE
    );
  }

  /** Changes to the next path at the end of one. */
  #moveOn(driver: Driver): void {
    const path = pathOf(driver);
    const { turn } = driver;
    if (driver.distance >= path.length) {
      if (!turn || (!driver.onTurn && !driver.hasWay)) {
        // Overshooting the stop line by a hair must not count as entering the junction.
        driver.distance = path.length;
        driver.speed = 0;
        return;
      }
      driver.distance -= path.length;
      driver.behind = [path, ...driver.behind].slice(0, 3);
      driver.waitedSeconds = 0;
      if (driver.onTurn) {
        driver.leaving = turn;
        driver.lane = turn.to;
        driver.onTurn = false;
        driver.hasWay = false;
        driver.turn = this.#chooseTurn(turn.to);
      } else {
        driver.onTurn = true;
      }
    }
    if (!driver.onTurn && driver.distance > driver.shape.length) {
      driver.leaving = undefined;
    }
  }

  /** The point some meters behind the front bumper. */
  #readBehind(driver: Driver, meters: number, out: Vec3): void {
    let path = pathOf(driver);
    let distance = driver.distance - meters;
    for (const earlier of driver.behind) {
      if (distance >= 0) {
        break;
      }
      path = earlier;
      distance += earlier.length;
    }
    path.readPoint(distance, out);
  }

  /** Both axles are on the path, so a vehicle turns like one. */
  #writePose(driver: Driver): void {
    const { overhang, wheelbase } = driver.shape;
    const [front, rear] = [this.#front, this.#rear];
    this.#readBehind(driver, overhang, front);
    this.#readBehind(driver, overhang + wheelbase, rear);
    const { position, rotation } = driver.track.current;
    position.x = (front.x + rear.x) / 2;
    position.y = (front.y + rear.y) / 2;
    position.z = (front.z + rear.z) / 2;
    const [east, north] = [front.x - rear.x, front.z - rear.z];
    const pitch = Math.atan2(front.y - rear.y, Math.hypot(east, north));
    Object.assign(rotation, yawPitchRotation(Math.atan2(east, north), pitch));
  }
}
