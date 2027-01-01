/** A spot on the screen in pixels, from the top left corner. */
export interface ScreenSpot {
  readonly x: number;
  readonly y: number;
}

export interface ScreenBox {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export interface BubbleRequest {
  /** Just above the head of the speaker. May be far outside the screen. */
  readonly speaker: ScreenSpot;
  readonly width: number;
  readonly height: number;
}

export interface BubblePlace {
  readonly left: number;
  readonly top: number;
  /** Where the tail ends: at the speaker, or as far towards them as the screen allows. */
  readonly tip: ScreenSpot;
}

/** Room between bubbles, and between a bubble and everything else, in pixels. */
const GAP = 8;
/** Distance from the speaker to the bubble above, in pixels. */
const TAIL = 22;
/** Tails that would reach further sideways than this look wrong, in pixels. */
const TAIL_REACH = 48;
/** Speakers further down than this share of the screen do not pull bubbles onto the controls. */
const LOWEST_TIP = 0.6;

interface Draft {
  readonly index: number;
  readonly order: number;
  readonly width: number;
  readonly height: number;
  tip: ScreenSpot;
  left: number;
  top: number;
}

function clamp(value: number, low: number, high: number): number {
  return Math.max(low, Math.min(high, value));
}

/** Moves bubbles sideways, in their order from left to right, until they are apart and on the screen. */
function spread(bubbles: readonly Draft[], left: number, right: number): void {
  // Neighbors that overlap give way equally.
  bubbles.slice(1).forEach((bubble, index) => {
    const before = bubbles[index] ?? bubble;
    const overlap = before.left + before.width + GAP - bubble.left;
    if (overlap > 0) {
      before.left -= overlap / 2;
      bubble.left += overlap / 2;
    }
  });
  let edge = left;
  for (const bubble of bubbles) {
    bubble.left = Math.max(bubble.left, edge);
    edge = bubble.left + bubble.width + GAP;
  }
  edge = right;
  for (const bubble of [...bubbles].reverse()) {
    bubble.left = Math.min(bubble.left, edge - bubble.width);
    edge = bubble.left - GAP;
  }
}

/** Puts the first bubble above its speaker, and each other one on top of the one before. */
function stack(bubbles: readonly Draft[], left: number, right: number): void {
  let below: Draft | undefined;
  for (const bubble of bubbles) {
    bubble.left = clamp(bubble.tip.x - bubble.width / 2, left, right - bubble.width);
    if (below) {
      bubble.top = below.top - TAIL - bubble.height;
      bubble.tip = { x: bubble.tip.x, y: below.top - GAP / 2 };
    }
    below = bubble;
  }
}

/**
 * Puts a bubble above each speaker. Bubbles stay apart, on the screen and clear of `obstacles` at the
 * top. They are next to each other, or on top of each other where that would pull them away from
 * their speakers, for example when everybody is out of view on the same side.
 */
export function layoutBubbles(
  requests: readonly BubbleRequest[],
  screen: ScreenBox,
  obstacles: readonly ScreenBox[],
): BubblePlace[] {
  const right = screen.left + screen.width;
  const bubbles = requests
    .map(({ speaker, width, height }, index): Draft => {
      const tip = {
        x: clamp(speaker.x, screen.left, right),
        y: clamp(speaker.y, screen.top, screen.top + screen.height * LOWEST_TIP),
      };
      const top = tip.y - TAIL - height;
      return { index, order: speaker.x, width, height, tip, top, left: tip.x - width / 2 };
    })
    .sort((a, b) => a.order - b.order);

  spread(bubbles, screen.left, right);
  const isStacked = bubbles.some(
    ({ left, width, tip }) => tip.x < left - TAIL_REACH || tip.x > left + width + TAIL_REACH,
  );
  if (isStacked) {
    bubbles.sort((a, b) => a.index - b.index);
    stack(bubbles, screen.left, right);
  }

  /** How far a bubble has to move down. Leaves room for a tail to somebody high above. */
  const lackOfRoom = ({ left, top, width }: Draft): number => {
    const lowest = obstacles
      .filter((box) => left < box.left + box.width + GAP && left + width + GAP > box.left)
      .map((box) => box.top + box.height + GAP);
    return Math.max(screen.top + TAIL, ...lowest) - top;
  };
  const shared = Math.max(0, ...bubbles.map(lackOfRoom));
  return bubbles
    .sort((a, b) => a.index - b.index)
    .map((bubble, index) => {
      const down = isStacked ? shared : Math.max(0, lackOfRoom(bubble));
      // The tail of a bubble on top of another one moves along.
      const { left, top, tip } = bubble;
      const y = isStacked && index > 0 ? tip.y + down : tip.y;
      return { left, top: top + down, tip: { x: tip.x, y } };
    });
}
