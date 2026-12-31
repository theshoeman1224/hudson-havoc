import type { GameEvent } from '../core/gameEvent';
import type { GameReport } from '../game/rideGame';

export type GameState = 'loading' | 'running' | 'error';

const KMH_PER_MPS = 3.6;

function describe(event: GameEvent): string {
  switch (event.type) {
    case 'jumped':
      return 'Boing!';
    case 'landed':
      return `Landed: ${event.airSeconds.toFixed(1)} s of air`;
    case 'crashed':
      return event.cause === 'impact' ? 'Wipeout!' : 'Oops!';
    case 'recovered':
      return 'Back on the scooter';
  }
}

/**
 * Status, speed and measurements. State is mirrored into `data-*` attributes so that browser
 * tests and the benchmark read the same values a person sees, without a global debug object.
 */
export class GamePanel {
  readonly #root: HTMLElement;
  readonly #message = document.createElement('p');
  readonly #speed = document.createElement('output');
  readonly #event = document.createElement('p');
  readonly #details = document.createElement('details');
  readonly #stats = document.createElement('dl');
  readonly #button = document.createElement('button');
  #runs = 0;

  constructor(root: HTMLElement, onRestart: () => void) {
    this.#root = root;
    root.className = 'game-panel';
    this.#message.setAttribute('role', 'status');
    this.#speed.setAttribute('aria-label', 'Speed');
    this.#event.className = 'game-event';
    const summary = document.createElement('summary');
    summary.textContent = 'Performance';
    this.#details.append(summary, this.#stats);
    this.#button.type = 'button';
    this.#button.textContent = 'Restart';
    this.#button.addEventListener('click', () => {
      // Hand the keyboard back to the game, or Space would press the button again.
      this.#button.blur();
      onRestart();
    });
    root.replaceChildren(this.#message, this.#speed, this.#event, this.#details, this.#button);
  }

  setState(state: GameState, message: string): void {
    if (state === 'running') {
      this.#runs += 1;
      this.#root.dataset.runs = String(this.#runs);
    }
    this.#root.dataset.state = state;
    this.#message.textContent = message;
    this.#event.textContent = '';
    this.#button.disabled = state === 'loading';
    for (const element of [this.#speed, this.#event, this.#details]) {
      element.hidden = state !== 'running';
    }
  }

  showEvent(event: GameEvent): void {
    this.#event.textContent = describe(event);
  }

  showReport(report: GameReport): void {
    const { frame, work, physicsStep, renderSize, native, rider } = report;
    this.#speed.textContent = `${Math.abs(rider.speed * KMH_PER_MPS).toFixed(0)} km/h`;
    const fps = frame.mean > 0 ? 1000 / frame.mean : 0;
    this.#setRows([
      ['FPS', fps.toFixed(0)],
      ['Frame p95', `${frame.p95.toFixed(1)} ms`],
      ['CPU mean / p95', `${work.mean.toFixed(2)} / ${work.p95.toFixed(2)} ms`],
      ['Physics step', `${physicsStep.mean.toFixed(2)} / ${physicsStep.p95.toFixed(2)} ms`],
      ['Props', String(report.props)],
      ['Resolution', renderSize.join(' × ')],
      ['GPU', report.renderer],
    ]);
    Object.assign(this.#root.dataset, {
      steps: String(report.steps),
      mode: rider.mode,
      grounded: String(rider.grounded),
      speed: rider.speed.toFixed(2),
      x: rider.foot.x.toFixed(2),
      y: rider.foot.y.toFixed(2),
      z: rider.foot.z.toFixed(2),
      ...report.eventCounts,
      nativeBodies: String(native.bodies),
      nativeShapes: String(native.shapes),
      report: JSON.stringify(report),
    });
  }

  #setRows(rows: readonly (readonly [label: string, value: string])[]): void {
    this.#stats.replaceChildren(
      ...rows.flatMap(([label, value]) => {
        const term = document.createElement('dt');
        term.textContent = label;
        const detail = document.createElement('dd');
        detail.textContent = value;
        return [term, detail];
      }),
    );
  }
}
