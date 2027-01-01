import type { InputSnapshot } from './inputSnapshot';
import type { InputSource } from './inputSource';
import { pedalFromTravel, steerFromTravel, type Pedal, type StickConfig } from './thumbStick';

function createPart(name: string, label = ''): HTMLDivElement {
  const element = document.createElement('div');
  element.className = `touch-part touch-${name}`;
  element.dataset.control = name;
  element.textContent = label;
  return element;
}

function limit(value: number, size: number): number {
  return Math.min(Math.max(value, -size), size);
}

/**
 * One stick under one thumb steers, goes (up) and brakes (down). The other thumb taps anywhere
 * around the Jump button. The style sheet decides which side each is on. Each finger is tracked by its own pointer id, so both work together.
 */
export class TouchControls implements InputSource {
  readonly #root: HTMLElement;
  readonly #config: StickConfig;
  readonly #rideArea = createPart('ride');
  readonly #stick = createPart('stick');
  readonly #knob = createPart('knob');
  readonly #labels: Readonly<Record<Pedal, HTMLElement>> = {
    throttle: createPart('go-label', 'Go'),
    brake: createPart('brake-label', 'Brake'),
  };
  readonly #jumpArea = createPart('jump');
  readonly #jumpButton = createPart('jump-button', 'Jump');
  readonly #listeners = new AbortController();
  readonly #jumpPointers = new Set<number>();
  #thumb: { readonly pointer: number; readonly x: number; readonly y: number } | undefined;
  #steer = 0;
  #pedal: Pedal | undefined;
  #jumpQueued = false;

  constructor(root: HTMLElement, config: StickConfig) {
    this.#root = root;
    this.#config = config;
    this.#stick.append(this.#labels.throttle, this.#labels.brake, this.#knob);
    this.#rideArea.append(this.#stick);
    this.#jumpArea.append(this.#jumpButton);
    // Keyboard and other assistive input use the regular keys, not these touch targets.
    root.setAttribute('aria-hidden', 'true');
    root.replaceChildren(this.#rideArea, this.#jumpArea);

    const { signal } = this.#listeners;
    this.#rideArea.addEventListener('pointerdown', this.#startRiding, { signal });
    this.#jumpArea.addEventListener('pointerdown', this.#startJump, { signal });
    root.addEventListener('pointermove', this.#move, { signal });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      root.addEventListener(type, this.#end, { signal });
    }
    // Stops iOS text selection, magnifier and double-tap zoom on held controls.
    root.addEventListener(
      'touchstart',
      (event) => {
        event.preventDefault();
      },
      { signal, passive: false },
    );
    root.addEventListener(
      'contextmenu',
      (event) => {
        event.preventDefault();
      },
      { signal },
    );
  }

  consume(): InputSnapshot {
    const jumpPressed = this.#jumpQueued;
    this.#jumpQueued = false;
    return {
      steer: this.#steer,
      throttle: this.#pedal === 'throttle' ? 1 : 0,
      brake: this.#pedal === 'brake' ? 1 : 0,
      jumpPressed,
    };
  }

  /** Fingers still on the screen are ignored until they are lifted and placed again. */
  release(): void {
    this.#stopRiding();
    this.#jumpQueued = false;
    this.#jumpPointers.clear();
    this.#showJump();
  }

  dispose(): void {
    this.#listeners.abort();
    this.release();
    this.#root.replaceChildren();
  }

  /** Touch pointers are captured by the browser already; a mouse is not. */
  #capture(event: PointerEvent): void {
    if (event.pointerType === 'mouse' && event.target instanceof Element) {
      event.target.setPointerCapture(event.pointerId);
    }
  }

  readonly #startRiding = (event: PointerEvent): void => {
    if (this.#thumb) {
      return;
    }
    this.#capture(event);
    this.#thumb = { pointer: event.pointerId, x: event.clientX, y: event.clientY };
    // The stick appears under the thumb, wherever it lands.
    const area = this.#rideArea.getBoundingClientRect();
    this.#stick.style.left = `${event.clientX - area.left}px`;
    this.#stick.style.top = `${event.clientY - area.top}px`;
    this.#stick.classList.add('is-active');
  };

  readonly #startJump = (event: PointerEvent): void => {
    this.#capture(event);
    this.#jumpPointers.add(event.pointerId);
    this.#jumpQueued = true;
    this.#showJump();
  };

  readonly #move = (event: PointerEvent): void => {
    if (event.pointerId !== this.#thumb?.pointer) {
      return;
    }
    const x = event.clientX - this.#thumb.x;
    const y = event.clientY - this.#thumb.y;
    const { radius } = this.#config;
    this.#steer = steerFromTravel(x, this.#config);
    this.#setPedal(pedalFromTravel(y, this.#pedal, this.#config));
    this.#knob.style.transform = `translate(${limit(x, radius)}px, ${limit(y, radius)}px)`;
  };

  readonly #end = (event: PointerEvent): void => {
    if (event.pointerId === this.#thumb?.pointer) {
      this.#stopRiding();
    }
    this.#jumpPointers.delete(event.pointerId);
    this.#showJump();
  };

  #stopRiding(): void {
    this.#thumb = undefined;
    this.#steer = 0;
    this.#setPedal(undefined);
    this.#knob.style.transform = '';
    this.#stick.classList.remove('is-active');
    this.#stick.style.left = '';
    this.#stick.style.top = '';
  }

  #setPedal(pedal: Pedal | undefined): void {
    this.#pedal = pedal;
    this.#labels.throttle.classList.toggle('is-active', pedal === 'throttle');
    this.#labels.brake.classList.toggle('is-active', pedal === 'brake');
  }

  #showJump(): void {
    this.#jumpButton.classList.toggle('is-active', this.#jumpPointers.size > 0);
  }
}
