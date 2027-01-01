import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { ENCOUNTERS, SIMULATION } from '../config/gameConfig';
import { createPose } from '../core/pose';
import type { PoseTrack } from '../core/poseTrack';
import type { Vec3 } from '../core/pose';
import type { ModelPart, Prop } from '../world/model';
import type { PlayArea } from '../world/playArea';
import type { Landmark } from '../world/playground';
import { applyPose, type WorldView } from './worldView';

const DANCE_SECONDS = 1.6;
const DANCE_HOPS = 4;
const DANCE_HEIGHT = 0.7;
const POP_SECONDS = 0.9;
const POP_HEIGHT = 1.5;
const FLING_SECONDS = ENCOUNTERS.flightSteps * SIMULATION.stepSeconds;
const FLING_HEIGHT = 4;
/** Characters breathe, by this share of their height and this often, in radians per second. */
const BREATH = 0.02;
const BREATH_RATE = 3.2;
/** Room between a head and what is shown above it, in meters. */
const ABOVE_HEAD = 0.1;

/** A landmark or part of a gadget that moves for a moment. Looks only; colliders stay put. */
interface Moment {
  readonly node: TransformNode;
  readonly restY: number;
  readonly restTurn: number;
  readonly totalSeconds: number;
  readonly pose: (node: TransformNode, restY: number, progress: number) => void;
  seconds: number;
}

function dance(node: TransformNode, restY: number, progress: number): void {
  node.position.y = restY + Math.abs(Math.sin(progress * DANCE_HOPS * Math.PI)) * DANCE_HEIGHT;
  node.rotation.y = progress * 4 * Math.PI;
}

function pop(node: TransformNode, restY: number, progress: number): void {
  node.position.y = restY + Math.sin(progress * Math.PI) * POP_HEIGHT;
}

/** Two somersaults and a turn, high in the air, and back onto the feet. */
function fling(node: TransformNode, restY: number, progress: number): void {
  node.position.y = restY + 4 * progress * (1 - progress) * FLING_HEIGHT;
  node.rotation.x = progress * 4 * Math.PI;
}

/** Above the highest part of a character, relative to the feet. */
function topOf(parts: readonly ModelPart[]): Vec3 {
  const top = { x: 0, y: 0, z: 0 };
  for (const { at, size } of parts) {
    const y = at.y + size.y / 2;
    if (y > top.y) {
      Object.assign(top, { x: at.x, y, z: at.z });
    }
  }
  return { ...top, y: top.y + ABOVE_HEAD };
}

interface DrawnProp extends Prop {
  readonly track: PoseTrack;
}

export interface DrawnArea extends PlayArea {
  readonly props: readonly DrawnProp[];
}

interface Character {
  readonly node: TransformNode;
  readonly top: Readonly<Vec3>;
}

/** The nodes of one play area. */
interface AreaNodes {
  readonly statics: readonly AbstractMesh[];
  readonly props: readonly { readonly node: TransformNode; readonly track: PoseTrack }[];
  readonly landmarks: ReadonlyMap<string, TransformNode>;
  readonly popUps: ReadonlyMap<string, TransformNode>;
  /** Landmarks that are alive. */
  readonly characters: ReadonlyMap<string, Character>;
}

/** Draws the play areas that are there: solids, loose objects, landmarks and gadgets. */
export class PlaygroundView {
  readonly #world: WorldView;
  readonly #areas = new Map<DrawnArea, AreaNodes>();
  readonly #moments = new Map<TransformNode, Moment>();
  #seconds = 0;

  constructor(world: WorldView) {
    this.#world = world;
  }

  /** Makes a landmark hop and turn. */
  celebrate(landmarkId: string): void {
    for (const { landmarks } of this.#areas.values()) {
      this.#begin(landmarks.get(landmarkId), DANCE_SECONDS, dance);
    }
  }

  /** Sends a character flying. */
  fling(landmarkId: string): void {
    for (const { landmarks } of this.#areas.values()) {
      this.#begin(landmarks.get(landmarkId), FLING_SECONDS, fling);
    }
  }

  /** Above the head of a character who is there. Follows flights, but not the somersaults in them. */
  headOf(landmarkId: string): Vec3 | undefined {
    for (const { characters } of this.#areas.values()) {
      const character = characters.get(landmarkId);
      if (character) {
        const { node, top } = character;
        const { x, y, z } = node.position;
        const sin = Math.sin(node.rotation.y);
        const cos = Math.cos(node.rotation.y);
        return { x: x + top.x * cos + top.z * sin, y: y + top.y, z: z - top.x * sin + top.z * cos };
      }
    }
    return undefined;
  }

  /** Shows a gadget firing. */
  popUp(gadgetId: string): void {
    for (const { popUps } of this.#areas.values()) {
      this.#begin(popUps.get(gadgetId), POP_SECONDS, pop);
    }
  }

  draw(areas: readonly DrawnArea[], alpha: number, seconds: number): void {
    this.#seconds += seconds;
    for (const area of this.#areas.keys()) {
      if (!areas.includes(area)) {
        this.#remove(area);
      }
    }
    for (const area of areas) {
      let nodes = this.#areas.get(area);
      if (!nodes) {
        nodes = this.#add(area);
        this.#areas.set(area, nodes);
      }
      for (const { node, track } of nodes.props) {
        applyPose(node, track.interpolate(alpha));
      }
      [...nodes.characters.values()].forEach(({ node }, index) => {
        const breath = BREATH * Math.sin(this.#seconds * BREATH_RATE + index * 2);
        node.scaling.set(1 - breath, 1 + breath, 1 - breath);
      });
    }
    for (const moment of this.#moments.values()) {
      const { node, restY, totalSeconds, pose } = moment;
      moment.seconds += seconds;
      if (moment.seconds < totalSeconds) {
        pose(node, restY, moment.seconds / totalSeconds);
      } else {
        node.position.y = restY;
        node.rotation.set(0, moment.restTurn, 0);
        this.#moments.delete(node);
      }
    }
  }

  #add({ statics, props, landmarks, gadgets, encounters = [] }: DrawnArea): AreaNodes {
    const world = this.#world;
    const place = (
      { id, at, heading = 0 }: Landmark,
      node: TransformNode,
    ): [string, TransformNode] => {
      node.position.set(at.x, at.y, at.z);
      node.rotation.y = heading;
      return [id, node];
    };
    const landmarkNodes = new Map(
      [...landmarks, ...gadgets].map((item) => place(item, world.addModel(item.parts))),
    );
    return {
      characters: new Map(
        encounters
          .flatMap(({ cast }) => cast)
          .flatMap(({ landmarkId }): [string, Character][] => {
            const node = landmarkNodes.get(landmarkId);
            const parts = landmarks.find(({ id }) => id === landmarkId)?.parts;
            return node && parts ? [[landmarkId, { node, top: topOf(parts) }]] : [];
          }),
      ),
      statics: statics.map(({ body, color }) => {
        const pose = createPose();
        Object.assign(pose.position, body.position);
        Object.assign(pose.rotation, body.rotation);
        const mesh = world.add(body.shape, color);
        applyPose(mesh, pose);
        return mesh;
      }),
      props: props.map(({ body, parts, track }) => {
        const { shape } = body;
        const halfHeight = shape.kind === 'box' ? shape.size.y / 2 : shape.radius;
        return { track, node: world.addModel(parts, halfHeight) };
      }),
      landmarks: landmarkNodes,
      popUps: new Map(gadgets.map((gadget) => place(gadget, world.addModel(gadget.popUp)))),
    };
  }

  #remove(area: DrawnArea): void {
    const nodes = this.#areas.get(area);
    if (nodes) {
      const { statics, props, landmarks, popUps } = nodes;
      for (const node of [
        ...statics,
        ...props.map((prop) => prop.node),
        ...landmarks.values(),
        ...popUps.values(),
      ]) {
        this.#moments.delete(node);
        node.dispose();
      }
      this.#areas.delete(area);
    }
  }

  #begin(node: TransformNode | undefined, totalSeconds: number, pose: Moment['pose']): void {
    if (node) {
      // Starting over must not mistake the middle of a hop for the ground.
      const { restY, restTurn } = this.#moments.get(node) ?? {
        restY: node.position.y,
        restTurn: node.rotation.y,
      };
      this.#moments.set(node, { node, restY, restTurn, totalSeconds, pose, seconds: 0 });
    }
  }
}
