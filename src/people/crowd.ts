import { yawPitchRotation, type Vec3 } from '../core/pose';
import { PoseTrack } from '../core/poseTrack';
import { Path } from '../traffic/laneGraph';
import { FLIGHT_STYLES, type Flight } from './flight';
import { LOOKS, type LookId } from './looks';
import type { Outing, Recess, Stroll } from './outing';
import { BUILDS, type Person, type PersonKind } from './person';

export interface CrowdConfig {
  /** People this close to the rider are there, in meters. Haze hides everybody beyond. */
  readonly reach: number;
  /** Time a family spends at each end of its way. */
  readonly turnSeconds: number;
  /** Slowest and fastest run of a playing kid, in m/s. */
  readonly runSpeeds: readonly [number, number];
  /** Shortest and longest break between two runs. */
  readonly breakSeconds: readonly [number, number];
  /** Slowest ride that counts as a hit, in m/s. */
  readonly minHitSpeed: number;
  /** Riding this close to the middle of somebody is a hit, in meters. */
  readonly hitDistance: number;
  /** Time in the air after a hit, and then until they can walk on and be hit again. */
  readonly airSeconds: number;
  readonly dizzySeconds: number;
  /** The push of a hit carries them this many meters per m/s of the ride, up to a limit. */
  readonly pushPerSpeed: number;
  readonly longestPush: number;
}

/** The rider, as far as people on foot care. */
export interface Passerby {
  readonly foot: Readonly<Vec3>;
  /** In m/s, in any direction. 0 while crashed: nobody is hit by a tumbling rider. */
  readonly speed: number;
  /** Where the ride goes, in radians. */
  readonly heading: number;
}

/** The ground people stand on. Only a part of a generated map is there at any time. */
export interface CrowdGround {
  isLoaded(x: number, z: number): boolean;
  heightAt(x: number, z: number): number;
}

interface Spot {
  x: number;
  z: number;
}

interface Walker extends Person {
  readonly stride: { previous: number; current: number };
  readonly at: Spot;
  heading: number;
  pace: number;
  isCheering: boolean;
  flight: Flight | undefined;
}

interface Group {
  readonly id: string;
  readonly walkers: readonly Walker[];
  isPresent: boolean;
  /** Moves everybody by one step. */
  readonly move: () => void;
}

/** In radians per second. */
const TURN_RATE = 7;
/** Share of the distance to their place that people close per second, when they are nearly there. */
const CATCH_UP = 3;
/** Slower than this looks like standing. */
const STANDING = 0.15;
const ARRIVED = 0.4;
/** People who are hit fly this far off the way of the rider, in radians. */
const PUSH_ASIDE = 0.3;

const between = ([low, high]: readonly [number, number], share: number): number =>
  low + (high - low) * share;

/**
 * Moves everybody who is out and about. Everything follows from the random numbers and the number of
 * steps, so the same seed gives the same town. Knows nothing about drawing.
 */
export class Crowd {
  readonly #config: CrowdConfig;
  readonly #random: () => number;
  readonly #stepSeconds: number;
  readonly #ground: CrowdGround | undefined;
  readonly #groups: readonly Group[];
  /** Hits so far, so that everybody flies differently. */
  readonly #hits: Record<PersonKind, number> = { adult: 0, kid: 0 };
  #people: readonly Walker[] = [];

  constructor(options: {
    readonly outings: readonly Outing[];
    readonly config: CrowdConfig;
    readonly random: () => number;
    readonly stepSeconds: number;
    /** Without it, the ground is flat and at height 0. */
    readonly ground?: CrowdGround | undefined;
  }) {
    this.#config = options.config;
    this.#random = options.random;
    this.#stepSeconds = options.stepSeconds;
    this.#ground = options.ground;
    this.#groups = options.outings.map((outing) =>
      outing.kind === 'stroll' ? this.#family(outing) : this.#recess(outing),
    );
    const ids = this.#groups.flatMap(({ walkers }) => walkers.map(({ id }) => id));
    if (new Set(ids).size < ids.length) {
      throw new Error('Two outings share an id');
    }
  }

  /** Whoever is there right now. Changes to a new list when somebody comes or goes. */
  get people(): readonly Person[] {
    return this.#people;
  }

  /** Returns whoever was hit in this step. */
  step(rider: Passerby): readonly Person[] {
    let hasChanged = false;
    for (const group of this.#groups) {
      if (group.isPresent) {
        group.move();
      }
      const isPresent = this.#belongs(group, rider.foot);
      if (isPresent) {
        for (const walker of group.walkers) {
          this.#writePose(walker, !group.isPresent);
        }
      }
      hasChanged ||= isPresent !== group.isPresent;
      group.isPresent = isPresent;
    }
    if (hasChanged) {
      this.#people = this.#groups.flatMap(({ isPresent, walkers }) => (isPresent ? walkers : []));
    }
    return this.#people.filter((walker) => this.#hit(walker, rider));
  }

  /** Sends somebody flying if the rider is right there, and returns whether that happened. */
  #hit(walker: Walker, { foot, speed, heading }: Passerby): boolean {
    const { minHitSpeed, hitDistance, pushPerSpeed, longestPush } = this.#config;
    const { airSeconds, dizzySeconds } = this.#config;
    const { kind, track } = walker;
    const { x, y, z } = track.current.position;
    const isHit =
      !walker.flight &&
      Math.abs(speed) >= minHitSpeed &&
      Math.hypot(foot.x - x, foot.z - z) <= hitDistance &&
      // Jumping over somebody clears them.
      Math.abs(foot.y - y) < BUILDS[kind].top;
    if (!isHit) {
      return false;
    }
    const reach = Math.min(Math.abs(speed) * pushPerSpeed, longestPush);
    // To the left and right in turn, or the rider would be in front of them.
    const aside = this.#hits[kind] % 2 === 0 ? PUSH_ASIDE : -PUSH_ASIDE;
    const push = (speed < 0 ? heading + Math.PI : heading) + aside;
    const styles = FLIGHT_STYLES[kind];
    walker.flight = {
      style: styles[this.#hits[kind] % styles.length] ?? styles[0],
      reach,
      rise: this.#heightAt(x + Math.sin(push) * reach, z + Math.cos(push) * reach, y) - y,
      airSeconds,
      dizzySeconds,
      seconds: 0,
    };
    this.#hits[kind] += 1;
    // Eye to eye with the rider, who may be going backwards.
    walker.heading = push + Math.PI;
    walker.isCheering = false;
    this.#stand(walker);
    return true;
  }

  #heightAt(x: number, z: number, otherwise: number): number {
    return this.#ground?.isLoaded(x, z) ? this.#ground.heightAt(x, z) : otherwise;
  }

  /** Moves a flight on. Returns whether somebody is still busy with one. */
  #fly(walker: Walker): boolean {
    const { flight } = walker;
    if (!flight) {
      return false;
    }
    flight.seconds += this.#stepSeconds;
    if (flight.seconds >= flight.airSeconds + flight.dizzySeconds) {
      walker.flight = undefined;
    }
    return true;
  }

  /** Groups come and go as a whole, and only where there is ground below everybody. */
  #belongs({ walkers }: Group, { x, z }: Readonly<Vec3>): boolean {
    return (
      walkers.some(({ at }) => Math.hypot(at.x - x, at.z - z) <= this.#config.reach) &&
      walkers.every(({ at }) => this.#ground?.isLoaded(at.x, at.z) ?? true)
    );
  }

  #writePose({ track, at, heading }: Walker, isNew: boolean): void {
    track.advance();
    const { position, rotation } = track.current;
    position.x = at.x;
    position.y = this.#ground?.heightAt(at.x, at.z) ?? 0;
    position.z = at.z;
    Object.assign(rotation, yawPitchRotation(heading, 0));
    if (isNew) {
      track.advance();
    }
  }

  #walker(id: string, look: LookId, at: Spot, heading: number): Walker {
    const kind: PersonKind = LOOKS[look].kind;
    return {
      id,
      kind,
      look,
      track: new PoseTrack(),
      stride: { previous: 0, current: 0 },
      at,
      heading,
      pace: 0,
      isCheering: false,
      flight: undefined,
    };
  }

  #family({ id, way, speed, members }: Stroll): Group {
    const path = new Path(Float32Array.from(way.flatMap(({ x, z }) => [x, 0, z])), speed);
    const tail = Math.max(...members.map(({ behind }) => behind));
    if (path.length <= 2 * tail) {
      throw new Error(`The way of "${id}" is too short for everybody`);
    }
    // Everybody always has a place on the way, also while turning around.
    const [first, last] = [tail, path.length - tail];
    let distance = between([first, last], this.#random());
    let direction = this.#random() < 0.5 ? -1 : 1;
    let waiting = 0;
    const [here, ahead] = [
      { x: 0, y: 0, z: 0 },
      { x: 0, y: 0, z: 0 },
    ];
    const placeOf = (beside: number, behind: number): Spot => {
      const along = distance - direction * behind;
      path.readPoint(along - 0.5, here);
      path.readPoint(along + 0.5, ahead);
      const [east, north] = [ahead.x - here.x, ahead.z - here.z];
      const length = Math.hypot(east, north) || 1;
      return {
        x: (here.x + ahead.x) / 2 - (north / length) * beside,
        z: (here.z + ahead.z) / 2 + (east / length) * beside,
      };
    };
    const walkers = members.map(({ look, beside, behind }, index) => {
      const at = placeOf(beside, behind);
      const heading = Math.atan2(ahead.x - here.x, ahead.z - here.z);
      return this.#walker(
        `${id}-${index + 1}`,
        look,
        at,
        direction > 0 ? heading : heading + Math.PI,
      );
    });
    const move = (): void => {
      // The others wait until everybody is back.
      const isSomebodyUp = walkers.map((walker) => this.#fly(walker)).includes(true);
      if (isSomebodyUp) {
        for (const walker of walkers) {
          this.#stand(walker);
        }
        return;
      }
      if (waiting > 0) {
        waiting -= this.#stepSeconds;
      } else {
        distance += direction * speed * this.#stepSeconds;
        if (distance <= first || distance >= last) {
          distance = Math.min(Math.max(distance, first), last);
          direction = -direction;
          waiting = this.#config.turnSeconds;
        }
      }
      members.forEach(({ beside, behind }, index) => {
        const walker = walkers[index];
        if (walker) {
          this.#approach(walker, placeOf(beside, behind), speed * 1.7);
        }
      });
    };
    return { id, walkers, move, isPresent: false };
  }

  #recess({ id, middle, radius, looks }: Recess): Group {
    const anywhere = (): Spot => {
      const angle = this.#random() * 2 * Math.PI;
      const distance = Math.sqrt(this.#random()) * radius;
      return { x: middle.x + Math.sin(angle) * distance, z: middle.z + Math.cos(angle) * distance };
    };
    const { runSpeeds, breakSeconds } = this.#config;
    const kids = looks.map((look, index) => ({
      walker: this.#walker(`${id}-${index + 1}`, look, anywhere(), this.#random() * 2 * Math.PI),
      goal: anywhere(),
      speed: between(runSpeeds, this.#random()),
      pause: 0,
    }));
    const move = (): void => {
      for (const kid of kids) {
        const { walker } = kid;
        if (this.#fly(walker)) {
          continue;
        }
        if (kid.pause > 0) {
          kid.pause -= this.#stepSeconds;
          this.#stand(walker);
          continue;
        }
        walker.isCheering = false;
        this.#approach(walker, kid.goal, kid.speed);
        if (Math.hypot(kid.goal.x - walker.at.x, kid.goal.z - walker.at.z) < ARRIVED) {
          kid.goal = anywhere();
          kid.speed = between(runSpeeds, this.#random());
          kid.pause = between(breakSeconds, this.#random());
          walker.isCheering = this.#random() < 0.6;
        }
      }
    };
    return { id, walkers: kids.map(({ walker }) => walker), move, isPresent: false };
  }

  #stand(walker: Walker): void {
    walker.pace = 0;
    walker.stride.previous = walker.stride.current;
  }

  /** Walks towards a place and slows down just before it. */
  #approach(walker: Walker, to: Readonly<Spot>, fastest: number): void {
    const { at, stride } = walker;
    const [east, north] = [to.x - at.x, to.z - at.z];
    const distance = Math.hypot(east, north);
    const pace = Math.min(fastest, distance * CATCH_UP);
    if (pace < STANDING) {
      this.#stand(walker);
      return;
    }
    const dt = this.#stepSeconds;
    const turn = Math.atan2(east, north) - walker.heading;
    const most = TURN_RATE * dt;
    walker.heading += Math.min(Math.max(Math.atan2(Math.sin(turn), Math.cos(turn)), -most), most);
    at.x += (east / distance) * pace * dt;
    at.z += (north / distance) * pace * dt;
    walker.pace = pace;
    stride.previous = stride.current;
    stride.current += pace * dt;
  }
}
