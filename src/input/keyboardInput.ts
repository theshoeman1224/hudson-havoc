import type { InputSnapshot } from './inputSnapshot';

type HeldAction = 'left' | 'right' | 'throttle' | 'brake';

/** Physical key positions, so WASD works on any keyboard layout. */
const HELD_KEYS: Readonly<Record<string, HeldAction>> = {
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  KeyW: 'throttle',
  ArrowUp: 'throttle',
  KeyS: 'brake',
  ArrowDown: 'brake',
};
const JUMP_KEY = 'Space';

function isFormControl(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('button, input, select, summary, a') !== null;
}

/** Turns keyboard events into input snapshots. Losing focus releases every key. */
export class KeyboardInput {
  readonly #held = new Set<string>();
  readonly #listeners = new AbortController();
  #jumpQueued = false;

  constructor(target: Window) {
    const { signal } = this.#listeners;
    target.addEventListener('keydown', this.#onKeyDown, { signal });
    target.addEventListener('keyup', this.#onKeyUp, { signal });
    target.addEventListener('blur', this.release, { signal });
    target.document.addEventListener('visibilitychange', this.release, { signal });
  }

  /** Reads the current intent. A jump press is reported once, even if already released. */
  consume(): InputSnapshot {
    const jumpPressed = this.#jumpQueued;
    this.#jumpQueued = false;
    return {
      steer: this.#value('right') - this.#value('left'),
      throttle: this.#value('throttle'),
      brake: this.#value('brake'),
      jumpPressed,
    };
  }

  readonly release = (): void => {
    this.#held.clear();
    this.#jumpQueued = false;
  };

  dispose(): void {
    this.#listeners.abort();
    this.release();
  }

  #value(action: HeldAction): number {
    for (const code of this.#held) {
      if (HELD_KEYS[code] === action) {
        return 1;
      }
    }
    return 0;
  }

  readonly #onKeyDown = (event: KeyboardEvent): void => {
    const isGameKey = event.code === JUMP_KEY || event.code in HELD_KEYS;
    if (!isGameKey || event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    if (event.code === JUMP_KEY) {
      // Space must keep activating a focused button.
      if (isFormControl(event.target)) {
        return;
      }
      this.#jumpQueued ||= !event.repeat;
    } else {
      this.#held.add(event.code);
    }
    event.preventDefault();
  };

  readonly #onKeyUp = (event: KeyboardEvent): void => {
    this.#held.delete(event.code);
  };
}
