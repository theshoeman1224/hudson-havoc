import { isValidRegion, type Region } from '../core/region';

export type EggTrigger =
  /** Ride into the region. */
  | { readonly kind: 'reach'; readonly region: Region }
  /** Knock over every listed object, in any order. */
  | { readonly kind: 'topple-all'; readonly objectIds: readonly string[] }
  /** Fly through the region and land that flight with at least one trick. */
  | { readonly kind: 'trick-over'; readonly region: Region };

/** A hidden joke. Each can be found once per session. */
export interface EasterEgg {
  /** Never reuse or change an id. */
  readonly id: string;
  readonly name: string;
  /** Shown after a ride in which it was not found. */
  readonly hint: string;
  readonly points: number;
  readonly trigger: EggTrigger;
  /** The model that dances when the egg is found. */
  readonly landmarkId?: string;
}

export interface EggReferences {
  readonly objectIds: ReadonlySet<string>;
  readonly landmarkIds: ReadonlySet<string>;
}

/** Rejects definitions that could never be found or would break a session. */
export function assertValidEggs(eggs: readonly EasterEgg[], known: EggReferences): void {
  const seen = new Set<string>();
  for (const { id, name, hint, points, trigger, landmarkId } of eggs) {
    const fail = (problem: string): never => {
      throw new Error(`Easter egg "${id}": ${problem}`);
    };
    if (id === '' || seen.has(id)) {
      fail('the id must be unique and not empty');
    }
    seen.add(id);
    if (name === '' || hint === '') {
      fail('the name and hint must not be empty');
    }
    if (!Number.isInteger(points) || points <= 0) {
      fail('points must be a positive whole number');
    }
    if (landmarkId !== undefined && !known.landmarkIds.has(landmarkId)) {
      fail(`unknown landmark "${landmarkId}"`);
    }
    assertValidTrigger(trigger, known.objectIds, fail);
  }
}

function assertValidTrigger(
  trigger: EggTrigger,
  objectIds: ReadonlySet<string>,
  fail: (problem: string) => never,
): void {
  if (trigger.kind === 'topple-all') {
    if (trigger.objectIds.length === 0) {
      fail('no objects to topple');
    }
    for (const objectId of trigger.objectIds) {
      if (!objectIds.has(objectId)) {
        fail(`unknown object "${objectId}"`);
      }
    }
  } else if (!isValidRegion(trigger.region)) {
    fail('the region must have a finite position and a positive size');
  }
}
