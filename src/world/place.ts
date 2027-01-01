import type { RidePose } from '../player/safePoseHistory';
import type { Outing } from '../people/outing';
import { HUDSON_AREAS } from './hudson';
import type { PlayArea } from './playArea';
import { EASTER_EGGS, GADGETS, LANDMARKS, PROPS } from './playground';
import { HUDSON_OUTINGS } from './townsfolk';
import { createProps, createStaticObjects, SPAWN } from './testBlock';

/**
 * What a session is played on and with. Everything here is placed by hand; the ground of a
 * generated map comes from src/geography and is not part of it.
 */
export interface Place {
  readonly spawn: RidePose;
  /** Falling below this height counts as falling out of the world. */
  readonly fallLimitY: number;
  readonly areas: readonly PlayArea[];
  /** Who is out and about. */
  readonly outings?: readonly Outing[];
}

export function createTestBlock(looseProps: number): Place {
  return {
    spawn: SPAWN,
    fallLimitY: -10,
    areas: [
      {
        id: 'test-block',
        statics: createStaticObjects(),
        props: [...createProps(looseProps), ...PROPS],
        landmarks: LANDMARKS,
        gadgets: GADGETS,
        eggs: EASTER_EGGS,
      },
    ],
  };
}

/** Play areas by map. */
const AREAS: Readonly<Record<string, readonly PlayArea[]>> = { hudson: HUDSON_AREAS };
const OUTINGS: Readonly<Record<string, readonly Outing[]>> = { hudson: HUDSON_OUTINGS };

export function createMapPlace(options: {
  readonly mapId: string;
  readonly spawn: RidePose;
  readonly lowestGround: number;
}): Place {
  const { mapId, spawn, lowestGround } = options;
  return {
    spawn,
    fallLimitY: lowestGround - 10,
    areas: AREAS[mapId] ?? [],
    outings: OUTINGS[mapId] ?? [],
  };
}
