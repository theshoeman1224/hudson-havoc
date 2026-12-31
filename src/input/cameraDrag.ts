/** Camera movement requested since the last read. */
export interface CameraLook {
  /** Radians; positive looks further right. */
  readonly yaw: number;
  /** Radians; positive raises the camera. */
  readonly pitch: number;
  /** True while a finger or mouse button is still down. */
  readonly held: boolean;
}

/** Turns dragging on the canvas into camera movement. Extra fingers are ignored. */
export class CameraDrag {
  readonly #listeners = new AbortController();
  readonly #radiansPerPixel: number;
  #pointer: { readonly id: number; x: number; y: number } | undefined;
  #yaw = 0;
  #pitch = 0;

  constructor(canvas: HTMLCanvasElement, radiansPerPixel: number) {
    this.#radiansPerPixel = radiansPerPixel;
    const { signal } = this.#listeners;
    canvas.addEventListener(
      'pointerdown',
      (event) => {
        if (this.#pointer) {
          return;
        }
        if (event.pointerType === 'mouse') {
          canvas.setPointerCapture(event.pointerId);
        }
        this.#pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
      },
      { signal },
    );
    canvas.addEventListener('pointermove', this.#move, { signal });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      canvas.addEventListener(
        type,
        (event) => {
          if (event.pointerId === this.#pointer?.id) {
            this.#pointer = undefined;
          }
        },
        { signal },
      );
    }
  }

  consume(): CameraLook {
    const look = { yaw: this.#yaw, pitch: this.#pitch, held: this.#pointer !== undefined };
    this.#yaw = 0;
    this.#pitch = 0;
    return look;
  }

  release(): void {
    this.#pointer = undefined;
    this.#yaw = 0;
    this.#pitch = 0;
  }

  dispose(): void {
    this.#listeners.abort();
    this.release();
  }

  readonly #move = (event: PointerEvent): void => {
    const pointer = this.#pointer;
    if (event.pointerId !== pointer?.id) {
      return;
    }
    this.#yaw += (event.clientX - pointer.x) * this.#radiansPerPixel;
    this.#pitch += (event.clientY - pointer.y) * this.#radiansPerPixel;
    pointer.x = event.clientX;
    pointer.y = event.clientY;
  };
}
