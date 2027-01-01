import type { EasterEgg } from '../easter-eggs/easterEgg';
import type { SessionSummary } from '../game/sandbox';
import type { ActionKind, Award } from '../scoring/sessionScore';
import type { StatRow } from './statsList';
import { TRICK_HELP } from './trickGuide';

const KIND_LABELS: Readonly<Record<Exclude<ActionKind, 'discovery'>, string>> = {
  tailwhip: TRICK_HELP.tailwhip.name,
  spin: TRICK_HELP.spin.name,
  backflip: TRICK_HELP.backflip.name,
  frontflip: TRICK_HELP.frontflip.name,
  topple: 'Knocked over',
  gadget: 'Toasted',
};

/** Always the same grouping, whatever the language of the browser. */
export function formatPoints(points: number): string {
  return points.toLocaleString('en-US');
}

function nameOf(eggId: string, eggs: readonly EasterEgg[]): string {
  return eggs.find(({ id }) => id === eggId)?.name ?? eggId;
}

export function awardTitle({ kinds, eggId }: Award, eggs: readonly EasterEgg[]): string {
  return kinds
    .map((kind) => (kind === 'discovery' ? nameOf(eggId ?? '', eggs) : KIND_LABELS[kind]))
    .join(' + ');
}

/** One line for the pause menu. */
export function sessionLine({ points, found }: SessionSummary, eggs: readonly EasterEgg[]): string {
  const score = `Score ${formatPoints(points)}`;
  return eggs.length === 0 ? score : `${score} · ${found.length} of ${eggs.length} discoveries`;
}

/** The result of a ride. Discoveries that were missed show their hint only. */
export function sessionRows(
  { points, bestMultiplier, tricksLanded, found }: SessionSummary,
  eggs: readonly EasterEgg[],
): StatRow[] {
  return [
    ['Score', formatPoints(points)],
    ['Best combo', `×${bestMultiplier}`],
    ['Tricks landed', String(tricksLanded)],
    ...eggs.map(({ id, name, hint }): StatRow =>
      found.includes(id) ? ['Found', name] : ['Not found', hint],
    ),
  ];
}
