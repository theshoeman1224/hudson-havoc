import { createPose, rotateInto, type Pose } from '../core/pose';
import type { PhysicsBodyHandle, PhysicsWorld } from '../physics/physicsWorld';
import type { TrafficStep, Vehicle } from '../traffic/trafficSimulation';
import { VEHICLES } from '../traffic/vehicles';

/** The collider starts this far above the road, so that it never catches on a slope. */
const CLEARANCE = 0.25;

/** Gives every vehicle one solid box that follows it and that nothing can push away. */
export class TrafficBodies {
  readonly #physics: PhysicsWorld;
  readonly #bodies = new Map<number, PhysicsBodyHandle>();
  readonly #pose = createPose();

  constructor(physics: PhysicsWorld) {
    this.#physics = physics;
  }

  /** Call between deciding where vehicles go and the physics step that takes them there. */
  follow(vehicles: readonly Vehicle[], { added, removed }: TrafficStep): void {
    for (const { id } of removed) {
      this.#bodies.get(id)?.dispose();
      this.#bodies.delete(id);
    }
    for (const vehicle of added) {
      const { width, height, length } = VEHICLES[vehicle.kind];
      const { position, rotation } = this.#center(vehicle);
      this.#bodies.set(
        vehicle.id,
        this.#physics.createBody({
          shape: { kind: 'box', size: { x: width, y: height - CLEARANCE, z: length } },
          mass: null,
          driven: true,
          position,
          rotation,
        }),
      );
    }
    for (const vehicle of vehicles) {
      this.#bodies.get(vehicle.id)?.moveTo(this.#center(vehicle));
    }
  }

  /** The middle of the collider; the vehicle itself is placed between its axles. */
  #center({ kind, track }: Vehicle): Pose {
    const { height, length, overhang, wheelbase } = VEHICLES[kind];
    const { position, rotation } = track.current;
    const center = this.#pose;
    Object.assign(center.rotation, rotation);
    rotateInto(
      rotation,
      { x: 0, y: (height + CLEARANCE) / 2, z: overhang + wheelbase / 2 - length / 2 },
      center.position,
    );
    center.position.x += position.x;
    center.position.y += position.y;
    center.position.z += position.z;
    return center;
  }
}
