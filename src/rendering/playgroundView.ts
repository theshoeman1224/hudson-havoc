import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { PoseTrack } from '../core/poseTrack';
import type { Prop } from '../world/model';
import type { Gadget, Landmark } from '../world/playground';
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

export interface DrawnProp extends Prop {
  readonly track: PoseTrack;
}

/** Draws loose objects, landmarks and gadgets. Holds no game state. */
export class PlaygroundView {
  readonly #props: readonly { readonly node: TransformNode; readonly track: PoseTrack }[];
  readonly #landmarks: ReadonlyMap<string, TransformNode>;
  readonly #popUps: ReadonlyMap<string, TransformNode>;
  readonly #moments = new Map<TransformNode, Moment>();

  constructor(
    world: WorldView,
    props: readonly DrawnProp[],
    landmarks: readonly Landmark[],
    gadgets: readonly Gadget[],
  ) {
    this.#props = props.map(({ body, parts, track }) => {
      const { shape } = body;
      const halfHeight = shape.kind === 'box' ? shape.size.y / 2 : shape.radius;
      return { track, node: world.addModel(parts, halfHeight) };
    });
    const place = (
      { id, at, heading = 0 }: Landmark,
      node: TransformNode,
    ): [string, TransformNode] => {
      node.position.set(at.x, at.y, at.z);
      node.rotation.y = heading;
      return [id, node];
    };
    this.#landmarks = new Map(
      [...landmarks, ...gadgets].map((landmark) => place(landmark, world.addModel(landmark.parts))),
    );
    this.#popUps = new Map(gadgets.map((gadget) => place(gadget, world.addModel(gadget.popUp))));
  }

  /** Makes a landmark hop and turn. */
  celebrate(landmarkId: string): void {
    this.#begin(this.#landmarks.get(landmarkId), DANCE_SECONDS, dance);
  }

  /** Shows a gadget firing. */
  popUp(gadgetId: string): void {
    this.#begin(this.#popUps.get(gadgetId), POP_SECONDS, pop);
  }

  draw(alpha: number, seconds: number): void {
    for (const { node, track } of this.#props) {
      applyPose(node, track.interpolate(alpha));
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
