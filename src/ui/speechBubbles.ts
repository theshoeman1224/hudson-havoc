import type { GameEvent } from '../core/gameEvent';
import type { Locate } from '../game/rideGame';
import { layoutBubbles, type ScreenBox } from './speechLayout';

/** Time to read a remark while riding. */
const REMARK_MS = 5000;
/** Distance from the edges of the screen, in pixels. */
const MARGIN = 8;
/** The tail starts this far inside the bubble, in pixels, where the corners are not round. */
const TAIL_INSET = 24;
/** Size of the tail in styles.css before it is stretched towards the speaker, in pixels. */
const TAIL_LENGTH = 20;

interface Bubble {
  readonly speakerId: string;
  readonly element: HTMLElement;
  readonly tail: HTMLElement;
}

function boxOf(element: HTMLElement): ScreenBox {
  return element.getBoundingClientRect();
}

/** What characters say, in bubbles that stay above their heads. */
export class SpeechBubbles {
  readonly element = document.createElement('div');
  /** Parts of the screen to keep clear. */
  readonly #obstacles: readonly HTMLElement[];
  #bubbles: Bubble[] = [];
  #step = -1;
  #timer: ReturnType<typeof setTimeout> | undefined;

  constructor(obstacles: readonly HTMLElement[]) {
    this.#obstacles = obstacles;
    this.element.className = 'speech';
    this.element.setAttribute('role', 'status');
  }

  /** Remarks of the same moment are shown together. */
  show({ step, speakerId, name, text, wasHit }: Extract<GameEvent, { type: 'spoke' }>): void {
    if (step !== this.#step) {
      this.clear();
      this.#step = step;
      this.#timer = setTimeout(() => {
        this.clear();
      }, REMARK_MS);
    }
    const element = document.createElement('div');
    element.className = wasHit ? 'speech-bubble is-loud' : 'speech-bubble';
    // Shown by `place`, once it is known where the speaker is.
    element.style.visibility = 'hidden';
    const tail = document.createElement('span');
    tail.className = 'speech-tail';
    const line = document.createElement('p');
    // The tail shows who is talking; people who cannot see it get the name.
    const speaker = document.createElement('span');
    speaker.className = 'speech-name';
    speaker.textContent = `${name}: `;
    line.append(speaker, text);
    element.append(tail, line);
    this.element.append(element);
    this.#bubbles.push({ speakerId, element, tail });
  }

  clear(): void {
    clearTimeout(this.#timer);
    this.#step = -1;
    this.#bubbles = [];
    this.element.replaceChildren();
  }

  /** Call after every drawn frame, so that the bubbles follow their speakers. */
  place(locate: Locate): void {
    if (this.#bubbles.length === 0 || this.element.hidden) {
      return;
    }
    const { clientWidth, clientHeight } = this.element;
    const present = this.#bubbles.flatMap((bubble) => {
      const at = locate(bubble.speakerId);
      bubble.element.style.visibility = at ? '' : 'hidden';
      if (!at) {
        return [];
      }
      const { offsetWidth: width, offsetHeight: height } = bubble.element;
      const speaker = { x: at.x * clientWidth, y: at.y * clientHeight };
      return [{ bubble, request: { speaker, width, height } }];
    });
    const screen = {
      left: MARGIN,
      top: MARGIN,
      width: clientWidth - 2 * MARGIN,
      height: clientHeight - 2 * MARGIN,
    };
    const obstacles = this.#obstacles.filter(({ hidden }) => !hidden).map(boxOf);
    const places = layoutBubbles(
      present.map(({ request }) => request),
      screen,
      obstacles,
    );
    present.forEach(({ bubble, request: { width, height } }, index) => {
      const place = places[index];
      if (!place) {
        return;
      }
      const { left, top, tip } = place;
      bubble.element.style.translate = `${left}px ${top}px`;
      // From behind the text to the speaker, so that it can leave the bubble on any side.
      const inset = Math.min(TAIL_INSET, width / 2);
      const fromX = Math.max(inset, Math.min(width - inset, tip.x - left));
      const fromY = height / 2;
      const slant = (tip.x - left - fromX) / TAIL_LENGTH;
      const stretch = (tip.y - top - fromY) / TAIL_LENGTH;
      bubble.tail.style.transform = `translate(${fromX}px, ${fromY}px) matrix(1, 0, ${slant}, ${stretch}, 0, 0)`;
    });
  }
}
