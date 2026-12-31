import { copyPose, createPose, type Pose } from '../core/pose';

/** An object must stay this still, for this many steps, before it counts as standing in place. */
const STILL_DISTANCE = 0.02;
const STILL_TURN = 0.02;
const STILL_STEPS = 30;
/** Moving or turning this far from its place counts as toppled. */
const TOPPLED_DISTANCE = 0.4;
const TOPPLED_TURN = Math.PI / 4;

function distanceBetween(a: Pose, b: Pose): number {
  const { x, y, z } = a.position;
  return Math.hypot(x - b.position.x, y - b.position.y, z - b.position.z);
}

/** Angle of the shortest rotation between two poses, in radians. */
function turnBetween(a: Pose, b: Pose): number {
  const p = a.rotation;
  const q = b.rotation;
  return 2 * Math.acos(Math.min(Math.abs(p.x * q.x + p.y * q.y + p.z * q.z + p.w * q.w), 1));
}

/**
 * Notices once when a loose object leaves its place. It looks at poses, not at contacts, so
 * touching, leaning and pushing again never count twice, and chain reactions do count.
 */
export class ToppleWatch {
  readonly #place = createPose();
  #stillSteps = 0;
  #toppled = false;

  constructor(start: Pose) {
    copyPose(start, this.#place);
  }

  /** Call once per step. Returns true in the one step in which the object topples. */
  step(pose: Pose): boolean {
    if (this.#toppled) {
      return false;
    }
    const distance = distanceBetween(pose, this.#place);
    const turn = turnBetween(pose, this.#place);
    if (this.#stillSteps < STILL_STEPS) {
      // Objects drop a little when the session starts; that is not the player's doing.
      if (distance > STILL_DISTANCE || turn > STILL_TURN) {
        copyPose(pose, this.#place);
        this.#stillSteps = 0;
      } else {
        this.#stillSteps += 1;
      }
      return false;
    }
    this.#toppled = distance > TOPPLED_DISTANCE || turn > TOPPLED_TURN;
    return this.#toppled;
  }
}
