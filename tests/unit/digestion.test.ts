import { expect, it } from 'vitest';
import { Digestion } from '../../src/player/digestion';

const create = (): Digestion => new Digestion({ seconds: 1, stepSeconds: 0.1 });
const run = (digestion: Digestion, steps: number, canGo = true): number =>
  Array.from({ length: steps }, () => digestion.step(canGo)).filter(Boolean).length;

it('takes its time, once for each thing that was eaten', () => {
  const digestion = create();
  expect(run(digestion, 30)).toBe(0);
  digestion.eat();
  expect(run(digestion, 5)).toBe(0);
  digestion.eat();
  expect(run(digestion, 4)).toBe(0);
  expect(run(digestion, 1)).toBe(1);
  expect(run(digestion, 4)).toBe(0);
  expect(run(digestion, 30)).toBe(1);
});

it('waits for a rider who is tumbling', () => {
  const digestion = create();
  digestion.eat();
  expect(run(digestion, 30, false)).toBe(0);
  expect(run(digestion, 1)).toBe(1);
});
