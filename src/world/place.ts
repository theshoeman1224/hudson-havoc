import type { EasterEgg } from '../easter-eggs/easterEgg';
import type { RidePose } from '../player/safePoseHistory';
import { HUDSON_SCENERY } from './hudson';
import type { Prop } from './model';
import { EASTER_EGGS, GADGETS, LANDMARKS, PROPS, type Gadget, type Landmark } from './playground';
import { createProps, createStaticObjects, SPAWN, type WorldObject } from './testBlock';

/**
 * What a session is played on and with. Everything here is placed by hand; the ground of a
 * generated map comes from src/geography and is not part of it.
 */
export interface Place {
  readonly spawn: RidePose;
  /** Falling below this height counts as falling out of the world. */
  readonly fallLimitY: number;
  readonly statics: readonly WorldObject[];
  readonly props: readonly Prop[];
  readonly landmarks: readonly Landmark[];
  readonly gadgets: readonly Gadget[];
  readonly eggs: readonly EasterEgg[];
}

export function createTestBlock(looseProps: number): Place {
  return {
    spawn: SPAWN,
    fallLimitY: -10,
    statics: createStaticObjects(),
    props: [...createProps(looseProps), ...PROPS],
    landmarks: LANDMARKS,
    gadgets: GADGETS,
    eggs: EASTER_EGGS,
  };
}

/** Scenery placed by hand, by map. Its heights are measured from the ground. */
const SCENERY: Readonly<Record<string, readonly Landmark[]>> = { 'hudson-pilot': HUDSON_SCENERY };

/** A generated map. Gameplay objects for it follow in a later milestone. */
export function createMapPlace(options: {
  readonly mapId: string;
  readonly spawn: RidePose;
  readonly lowestGround: number;
  /** Scenery stands on the ground, wherever that is. */
  readonly heightAt: (x: number, z: number) => number;
}): Place {
  const { mapId, spawn, lowestGround, heightAt } = options;
  return {
    spawn,
    fallLimitY: lowestGround - 10,
    statics: [],
    props: [],
    landmarks: (SCENERY[mapId] ?? []).map((landmark) => {
      const { x, y, z } = landmark.at;
      return { ...landmark, at: { x, y: y + heightAt(x, z), z } };
    }),
    gadgets: [],
    eggs: [],
  };
}
