import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { createPose } from '../core/pose';
import type { PoseTrack } from '../core/poseTrack';
import type { Prop } from '../world/model';
import type { PlayArea } from '../world/playArea';
import type { Landmark } from '../world/playground';
import { applyPose, type WorldView } from './worldView';

const DANCE_SECONDS = 1.6;
const DANCE_HOPS = 4;
const DANCE_HEIGHT = 0.7;
const POP_SECONDS = 0.9;
const POP_HEIGHT = 1.5;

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

interface DrawnProp extends Prop {
  readonly track: PoseTrack;
}

export interface DrawnArea extends PlayArea {
  readonly props: readonly DrawnProp[];
}

/** The nodes of one play area. */
interface AreaNodes {
  readonly statics: readonly AbstractMesh[];
  readonly props: readonly { readonly node: TransformNode; readonly track: PoseTrack }[];
  readonly landmarks: ReadonlyMap<string, TransformNode>;
  readonly popUps: ReadonlyMap<string, TransformNode>;
}

/** Draws the play areas that are there: solids, loose objects, landmarks and gadgets. */
export class PlaygroundView {
  readonly #world: WorldView;
  readonly #areas = new Map<DrawnArea, AreaNodes>();
  readonly #moments = new Map<TransformNode, Moment>();

  constructor(world: WorldView) {
    this.#world = world;
  }

  /** Makes a landmark hop and turn. */
  celebrate(landmarkId: string): void {
    for (const { landmarks } of this.#areas.values()) {
      this.#begin(landmarks.get(landmarkId), DANCE_SECONDS, dance);
    }
  }

  /** Shows a gadget firing. */
  popUp(gadgetId: string): void {
    for (const { popUps } of this.#areas.values()) {
      this.#begin(popUps.get(gadgetId), POP_SECONDS, pop);
    }
  }

  draw(areas: readonly DrawnArea[], alpha: number, seconds: number): void {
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
    }
    for (const moment of this.#moments.values()) {
      const { node, restY, totalSeconds, pose } = moment;
      moment.seconds += seconds;
      if (moment.seconds < totalSeconds) {
        pose(node, restY, moment.seconds / totalSeconds);
      } else {
        node.position.y = restY;
        node.rotation.y = moment.restTurn;
        this.#moments.delete(node);
      }
    }
  }

  #add({ statics, props, landmarks, gadgets }: DrawnArea): AreaNodes {
    const world = this.#world;
    const place = (
      { id, at, heading = 0 }: Landmark,
      node: TransformNode,
    ): [string, TransformNode] => {
      node.position.set(at.x, at.y, at.z);
      node.rotation.y = heading;
      return [id, node];
    };
    return {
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
      landmarks: new Map(
        [...landmarks, ...gadgets].map((item) => place(item, world.addModel(item.parts))),
      ),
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
