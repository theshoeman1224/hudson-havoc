import type { Vec3 } from '../core/pose';
import type { Region } from '../core/region';
import type { EasterEgg } from '../easter-eggs/easterEgg';
import type { Prop } from './model';
import type { Encounter } from './encounter';
import type { Gadget, Landmark } from './playground';
import type { WorldObject } from './solids';

/**
 * Hand-placed things that belong together. On a generated map, an area appears once the ground
 * below all of it is loaded, and every height counts from the ground below that thing.
 */
export interface PlayArea {
  readonly id: string;
  readonly statics: readonly WorldObject[];
  readonly props: readonly Prop[];
  readonly landmarks: readonly Landmark[];
  readonly gadgets: readonly Gadget[];
  readonly eggs: readonly EasterEgg[];
  /** Characters to meet. They stand where their landmarks are. */
  readonly encounters?: readonly Encounter[];
}

interface Spot {
  readonly x: number;
  readonly z: number;
}

const footOf = ({ body, standsAt }: WorldObject): Spot => standsAt ?? body.position;

function regionOf({ trigger }: EasterEgg): Region | undefined {
  return trigger.kind === 'topple-all' ? undefined : trigger.region;
}

/** Every place where the area needs ground. */
export function spotsOf({ statics, props, landmarks, gadgets, eggs }: PlayArea): Spot[] {
  return [
    ...statics.map(footOf),
    ...props.map(({ body }) => body.position),
    ...[...landmarks, ...gadgets].map(({ at }) => at),
    ...eggs.flatMap((egg) => regionOf(egg)?.base ?? []),
  ];
}

/** The same area with heights in the world. */
export function onGround(area: PlayArea, heightAt: (x: number, z: number) => number): PlayArea {
  const lifted = (position: Readonly<Vec3>, sample: Spot = position): Vec3 => ({
    ...position,
    y: position.y + heightAt(sample.x, sample.z),
  });
  const liftedRegion = (region: Region): Region => ({ ...region, base: lifted(region.base) });
  return {
    ...area,
    statics: area.statics.map((item) => ({
      ...item,
      body: { ...item.body, position: lifted(item.body.position, footOf(item)) },
    })),
    props: area.props.map((prop) => ({
      ...prop,
      body: { ...prop.body, position: lifted(prop.body.position) },
    })),
    landmarks: area.landmarks.map((landmark) => ({ ...landmark, at: lifted(landmark.at) })),
    gadgets: area.gadgets.map((gadget) => ({
      ...gadget,
      at: lifted(gadget.at),
      pad: liftedRegion(gadget.pad),
    })),
    eggs: area.eggs.map((egg) => {
      const { trigger } = egg;
      return trigger.kind === 'topple-all'
        ? egg
        : { ...egg, trigger: { ...trigger, region: liftedRegion(trigger.region) } };
    }),
  };
}
