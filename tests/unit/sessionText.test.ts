import { describe, expect, it } from 'vitest';
import type { SessionSummary } from '../../src/game/sandbox';
import { awardTitle, sessionLine, sessionRows } from '../../src/ui/sessionText';
import { EASTER_EGGS } from '../../src/world/playground';

const [first, second] = EASTER_EGGS;
const SUMMARY: SessionSummary = {
  points: 12345,
  multiplier: 1,
  comboLeft: 0,
  bestMultiplier: 4,
  tricksLanded: 7,
  found: [first?.id ?? ''],
};

describe('session texts', () => {
  it('names what earned the points', () => {
    expect(awardTitle({ kinds: ['spin', 'backflip'], multiplier: 2, points: 450 }, [])).toBe(
      '360 spin + Backflip',
    );
    const eggId = first?.id ?? '';
    expect(
      awardTitle({ kinds: ['discovery'], eggId, multiplier: 1, points: 250 }, EASTER_EGGS),
    ).toBe(first?.name);
    const award = { kinds: ['person'], person: 'kid', multiplier: 1, points: 1000 } as const;
    expect(awardTitle(award, [])).toBe('Kid airborne');
    expect(awardTitle(award, [], 3)).toBe('3 people airborne');
  });

  it('sums up the session', () => {
    expect(sessionLine(SUMMARY, EASTER_EGGS)).toBe('Score 12,345 · 1 of 4 discoveries');
  });

  it('names found discoveries and only hints at the others', () => {
    const text = JSON.stringify(sessionRows(SUMMARY, EASTER_EGGS));
    expect(text).toContain(first?.name);
    expect(text).not.toContain(first?.hint);
    expect(text).toContain(second?.hint);
    expect(text).not.toContain(second?.name);
  });
});
