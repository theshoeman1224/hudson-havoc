import { yawPitchRotation } from '../core/pose';
import { PoseTrack } from '../core/poseTrack';
import { assertValidEggs } from '../easter-eggs/easterEgg';
import type { PhysicsBodyHandle, PhysicsWorld } from '../physics/physicsWorld';
import type { Prop } from '../world/model';
import { onGround, spotsOf, type PlayArea } from '../world/playArea';
import type { Landmark } from '../world/playground';
import { ToppleWatch } from '../world/toppleWatch';

/** The ground of a generated map, of which only a part is there at any time. */
export interface AreaGround {
  isLoaded(x: number, z: number): boolean;
  heightAt(x: number, z: number): number;
}

export interface LiveProp extends Prop {
  readonly track: PoseTrack;
}

/** An area that is in the world right now, with its heights in the world. */
export interface LiveArea extends PlayArea {
  readonly props: readonly LiveProp[];
}

interface WatchedProp extends LiveProp {
  readonly handle: PhysicsBodyHandle;
  readonly watch: ToppleWatch;
}

interface Presence {
  readonly area: LiveArea;
  readonly props: readonly WatchedProp[];
  readonly bodies: readonly PhysicsBodyHandle[];
}

/** Steps between looking for areas to add or remove. */
const LOOK_EVERY = 15;

function assertValidAreas(areas: readonly PlayArea[]): void {
  const seen = new Set<string>();
  const eggs = areas.flatMap((area) => area.eggs);
  for (const { id, props, landmarks, gadgets, eggs: ownEggs, encounters = [] } of areas) {
    for (const item of [{ id }, ...props, ...landmarks, ...gadgets, ...encounters]) {
      if (seen.has(item.id)) {
        throw new Error(`The id "${item.id}" is used twice`);
      }
      seen.add(item.id);
    }
    for (const { landmarkId } of encounters.flatMap(({ cast }) => cast)) {
      if (!landmarks.some((landmark) => landmark.id === landmarkId)) {
        throw new Error(`Area "${id}" has nobody called "${landmarkId}"`);
      }
    }
    // A discovery may only depend on its own area, because the others may not be there.
    assertValidEggs(ownEggs, {
      objectIds: new Set(props.map((prop) => prop.id)),
      landmarkIds: new Set(landmarks.map((landmark) => landmark.id)),
    });
  }
  if (new Set(eggs.map(({ id }) => id)).size < eggs.length) {
    throw new Error('Two Easter eggs share an id');
  }
}

/**
 * Puts play areas into the physics world while there is ground below them. Coming back finds
 * everything standing again, but each object counts as knocked over only once per session.
 */
export class PlayAreas {
  readonly #physics: PhysicsWorld;
  readonly #ground: AreaGround | undefined;
  readonly #areas: readonly PlayArea[];
  readonly #present = new Map<string, Presence>();
  readonly #toppled = new Set<string>();
  #live: readonly LiveArea[] = [];
  #untilLook = 0;

  /** Without `ground`, all areas are there from the start and stay. */
  constructor(physics: PhysicsWorld, areas: readonly PlayArea[], ground?: AreaGround) {
    assertValidAreas(areas);
    this.#physics = physics;
    this.#areas = areas;
    this.#ground = ground;
    this.update();
  }

  /** Changes to a new list whenever an area comes or goes. */
  get live(): readonly LiveArea[] {
    return this.#live;
  }

  /** Call once per step, before the physics step. Returns whether an area came or went. */
  update(): boolean {
    if (this.#untilLook > 0) {
      this.#untilLook -= 1;
      return false;
    }
    this.#untilLook = LOOK_EVERY;
    let hasChanged = false;
    for (const area of this.#areas) {
      const { id } = area;
      const isWanted = spotsOf(area).every(({ x, z }) => this.#ground?.isLoaded(x, z) ?? true);
      if (isWanted !== this.#present.has(id)) {
        hasChanged = true;
        if (isWanted) {
          this.#present.set(id, this.#add(area));
        } else {
          this.#remove(id);
        }
      }
    }
    if (hasChanged) {
      this.#live = [...this.#present.values()].map(({ area }) => area);
    }
    return hasChanged;
  }

  /** Call after the physics step. Returns the ids of objects knocked over for the first time. */
  readProps(): readonly string[] {
    const toppled: string[] = [];
    for (const { props } of this.#present.values()) {
      for (const { id, handle, track, watch } of props) {
        track.advance();
        handle.readPose(track.current);
        if (watch.step(track.current) && !this.#toppled.has(id)) {
          this.#toppled.add(id);
          toppled.push(id);
        }
      }
    }
    return toppled;
  }

  #add(plan: PlayArea): Presence {
    const physics = this.#physics;
    const ground = this.#ground;
    const area = ground ? onGround(plan, (x, z) => ground.heightAt(x, z)) : plan;
    const props = area.props.map((prop) => {
      const handle = physics.createBody(prop.body);
      const track = new PoseTrack();
      handle.readPose(track.current);
      track.advance();
      return { ...prop, handle, track, watch: new ToppleWatch(track.current) };
    });
    const bodies = [
      ...area.statics.map(({ body, barrierExtension }) => {
        const { shape, position } = body;
        if (!barrierExtension || shape.kind !== 'box') return physics.createBody(body);
        return physics.createBody({
          ...body,
          position: { ...position, y: position.y + barrierExtension / 2 },
          shape: { kind: 'box', size: { ...shape.size, y: shape.size.y + barrierExtension } },
        });
      }),
      ...[...area.landmarks, ...area.gadgets].flatMap((item) => this.#collider(item) ?? []),
    ];
    return { area: { ...area, props }, props, bodies };
  }

  #collider({ at, collider, heading = 0 }: Landmark): PhysicsBodyHandle | undefined {
    return (
      collider &&
      this.#physics.createBody({
        shape: { kind: 'box', size: collider },
        mass: null,
        position: { x: at.x, y: at.y + collider.y / 2, z: at.z },
        rotation: yawPitchRotation(heading, 0),
      })
    );
  }

  #remove(id: string): void {
    const presence = this.#present.get(id);
    for (const body of [
      ...(presence?.bodies ?? []),
      ...(presence?.props ?? []).map(({ handle }) => handle),
    ]) {
      body.dispose();
    }
    this.#present.delete(id);
  }
}
