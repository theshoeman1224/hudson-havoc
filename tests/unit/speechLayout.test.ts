import { describe, expect, it } from 'vitest';
import { layoutBubbles, type BubbleRequest } from '../../src/ui/speechLayout';

const SCREEN = { left: 8, top: 8, width: 784, height: 384 };
const SCORE = { left: 8, top: 8, width: 200, height: 70 };

function bubble(x: number, y: number, width = 200, height = 60): BubbleRequest {
  return { speaker: { x, y }, width, height };
}

describe('layoutBubbles', () => {
  it('puts a bubble in the middle above its speaker, and ends the tail there', () => {
    const [place] = layoutBubbles([bubble(400, 200)], SCREEN, []);
    expect(place?.left).toBe(300);
    expect((place?.top ?? 0) + 60).toBeLessThan(200);
    expect(place?.tip).toEqual({ x: 400, y: 200 });
  });

  it('keeps neighbors apart, in the order in which they stand', () => {
    const [dog, lady] = layoutBubbles([bubble(420, 200), bubble(380, 200)], SCREEN, []);
    if (!dog || !lady) throw new Error('A bubble is missing');
    expect(lady.left + 200).toBeLessThan(dog.left);
    expect(lady.tip.x).toBe(380);
    expect(dog.tip.x).toBe(420);
  });

  it.each([-1e6, -50, 60, 740, 850, 1e6])('stacks them with both speakers at x = %d', (x) => {
    for (const y of [-5000, 30, 200, 5000]) {
      const places = layoutBubbles([bubble(x, y), bubble(x + 5, y)], SCREEN, [SCORE]);
      const [first, second] = places;
      if (!first || !second) throw new Error('A bubble is missing');
      expect(second.top + 60).toBeLessThan(first.top);
      // Its tail ends before the bubble below.
      expect(second.tip.y).toBeGreaterThan(second.top + 60);
      expect(second.tip.y).toBeLessThan(first.top);
      for (const { left, top, tip } of places) {
        expect(left).toBeGreaterThanOrEqual(8);
        expect(left).toBeLessThanOrEqual(792 - 200);
        expect(top).toBeGreaterThanOrEqual(x < 400 ? 78 : 8);
        // Above the thumbs.
        expect(top + 60).toBeLessThan(260);
        expect(tip.x).toBeGreaterThanOrEqual(8);
        expect(tip.x).toBeLessThanOrEqual(792);
      }
    }
  });

  it('keeps clear of the score, but only where the score is', () => {
    const [under, beside] = layoutBubbles([bubble(110, 90), bubble(500, 90)], SCREEN, [SCORE]);
    expect(under?.top).toBeGreaterThan(78);
    expect(beside?.top).toBeLessThan(40);
  });

  it('points up at somebody who flies off the top', () => {
    const [place] = layoutBubbles([bubble(400, -900)], SCREEN, []);
    expect(place?.tip).toEqual({ x: 400, y: 8 });
    expect(place?.top).toBeGreaterThan(20);
  });
});
