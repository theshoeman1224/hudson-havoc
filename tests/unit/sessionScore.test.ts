import { describe, expect, it } from 'vitest';
import { SCORE } from '../../src/config/gameConfig';
import type { GameEvent, TrickId } from '../../src/core/gameEvent';
import { SessionScore } from '../../src/scoring/sessionScore';

type EventData = GameEvent extends infer E
  ? E extends GameEvent
    ? Omit<E, 'id' | 'step'>
    : never
  : never;

/** Fixed events with rising ids. Each entry is the step it happens at and what happens. */
function fixture(entries: readonly (readonly [step: number, data: EventData])[]): GameEvent[] {
  return entries.map(([step, data], index) => ({ ...data, id: index + 1, step }));
}

const land = (tricks: readonly TrickId[] = [], airSeconds = 1): EventData => ({
  type: 'landed',
  airSeconds,
  tricks,
});
const topple = (objectId: string): EventData => ({ type: 'toppled', objectId });
const find = (eggId: string): EventData => ({ type: 'discovered', eggId, points: 250 });
const CRASH: EventData = { type: 'crashed', cause: 'impact', impactSpeed: 9 };

function play(events: readonly GameEvent[]): { score: SessionScore; earned: number[] } {
  const score = new SessionScore(SCORE);
  const earned = events.map((event) => score.handle(event)?.points ?? 0);
  return { score, earned };
}

describe('SessionScore', () => {
  it('starts at zero without a combo', () => {
    const score = new SessionScore(SCORE);
    expect(score.points).toBe(0);
    expect(score.combo(0)).toEqual({ multiplier: 1, left: 0 });
  });

  it('pays for tricks, objects, gadgets and discoveries', () => {
    const far = SCORE.comboSteps + 1;
    const { score, earned } = play(
      fixture([
        [0, land()],
        [far, land(['spin'])],
        [2 * far, topple('cone-1')],
        [3 * far, { type: 'launched', objectId: 'toaster-1' }],
        [4 * far, find('egg')],
      ]),
    );
    expect(earned).toEqual([0, 100, 10, 10, 250]);
    expect(score.points).toBe(370);
    expect(score.tricksLanded).toBe(1);
  });

  it('pays for every person sent flying: 1,000 for kids and 250 for adults', () => {
    const bonk = (personId: string, person: 'kid' | 'adult'): EventData => ({
      type: 'bonked',
      personId,
      person,
    });
    const { score, earned } = play(
      fixture([
        [0, bonk('a', 'adult')],
        [0, bonk('b', 'kid')],
        [400, bonk('b', 'kid')],
        [410, topple('cone-1')],
        [420, bonk('a', 'adult')],
      ]),
    );
    // A whole family is one kind of action; anything else builds the usual combo.
    expect(earned).toEqual([250, 1000, 1000, 20, 500]);
    expect(score.bestMultiplier).toBe(2);
  });

  it('pays nothing for jumps without tricks, starting a trick, bumps or crashes', () => {
    const { earned } = play(
      fixture([
        [1, { type: 'jumped' }],
        [2, { type: 'trick', trick: 'backflip' }],
        [3, land([], 3)],
        [4, { type: 'bumped', into: 'prop', impulse: 90 }],
        [5, CRASH],
        [6, { type: 'recovered' }],
      ]),
    );
    expect(earned).toEqual([0, 0, 0, 0, 0, 0]);
  });

  it('raises the multiplier with every different action, but not with repeats', () => {
    const { score, earned } = play(
      fixture([
        [0, land(['spin'])],
        [60, land(['spin'])],
        [120, land(['backflip'])],
        [180, topple('cone-1')],
        [181, topple('cone-2')],
      ]),
    );
    expect(earned).toEqual([100, 100, 200, 30, 30]);
    expect(score.combo(181)).toEqual({ multiplier: 3, left: 1 });
  });

  it('counts several tricks of one landing towards the same multiplier', () => {
    expect(play(fixture([[0, land(['spin', 'backflip'])]])).earned).toEqual([2 * 200]);
  });

  it('neither raises nor prolongs a combo with a plain jump', () => {
    const { score, earned } = play(
      fixture([
        [0, land(['spin'])],
        [SCORE.comboSteps, land()],
      ]),
    );
    expect(earned).toEqual([100, 0]);
    expect(score.combo(SCORE.comboSteps)).toEqual({ multiplier: 1, left: 0 });
    expect(score.bestMultiplier).toBe(1);
  });

  it('limits the multiplier', () => {
    const { score } = play(
      fixture([
        [0, land(['spin', 'backflip', 'tailwhip'])],
        [2, topple('cone-1')],
        [3, { type: 'launched', objectId: 'toaster-1' }],
        [4, find('egg')],
      ]),
    );
    expect(score.combo(4).multiplier).toBe(SCORE.maxMultiplier);
    expect(score.bestMultiplier).toBe(SCORE.maxMultiplier);
  });

  it('keeps a combo up to and including its last step', () => {
    const second = (step: number): number | undefined =>
      play(
        fixture([
          [100, land(['spin'])],
          [step, topple('cone-1')],
        ]),
      ).earned[1];
    expect(second(100 + SCORE.comboSteps)).toBe(20);
    expect(second(101 + SCORE.comboSteps)).toBe(10);
  });

  it('counts the combo time down and then drops the combo', () => {
    const { score } = play(
      fixture([
        [0, land(['spin'])],
        [0, topple('cone-1')],
      ]),
    );
    expect(score.combo(SCORE.comboSteps / 2)).toEqual({ multiplier: 2, left: 0.5 });
    expect(score.combo(SCORE.comboSteps + 1)).toEqual({ multiplier: 1, left: 0 });
  });

  it('ends the combo but keeps the points after a crash', () => {
    const { score, earned } = play(
      fixture([
        [0, land(['spin'])],
        [10, topple('cone-1')],
        [20, CRASH],
        [30, topple('cone-2')],
      ]),
    );
    expect(earned).toEqual([100, 20, 0, 10]);
    expect(score.points).toBe(130);
    expect(score.bestMultiplier).toBe(2);
  });

  it('pays once per event, object, gadget and discovery', () => {
    const score = new SessionScore(SCORE);
    const [event] = fixture([[0, land(['spin'])]]);
    if (!event) throw new Error('empty fixture');
    expect(score.handle(event)?.points).toBe(100);
    expect(score.handle(event)).toBeUndefined();

    const { earned } = play(
      fixture([
        [0, topple('cone-1')],
        [1, topple('cone-1')],
        [2, { type: 'launched', objectId: 'toaster-1' }],
        [900, { type: 'launched', objectId: 'toaster-1' }],
        [1800, find('egg')],
        [2700, find('egg')],
      ]),
    );
    expect(earned).toEqual([10, 0, 20, 0, 250, 0]);
  });

  it('gives the same result for the same events, and a new session starts over', () => {
    const events = fixture([
      [0, land(['tailwhip'])],
      [50, topple('cone-1')],
      [400, land()],
    ]);
    expect(play(events).earned).toEqual(play(events).earned);
    expect(play([]).score.points).toBe(0);
  });
});
