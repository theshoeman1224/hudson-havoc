/** Things that were eaten and want out again. */
export class Digestion {
  readonly #delaySteps: number;
  /** Steps left for each, oldest first. */
  #waiting: number[] = [];

  constructor(options: { readonly seconds: number; readonly stepSeconds: number }) {
    this.#delaySteps = Math.round(options.seconds / options.stepSeconds);
  }

  eat(): void {
    this.#waiting.push(this.#delaySteps);
  }

  /** Call once per step. Returns whether it is time, which can wait until `canGo`. */
  step(canGo: boolean): boolean {
    this.#waiting = this.#waiting.map((left) => left - 1);
    if (!canGo || (this.#waiting[0] ?? 1) > 0) {
      return false;
    }
    this.#waiting.shift();
    return true;
  }
}
