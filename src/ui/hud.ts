import type { GameEvent } from '../core/gameEvent';
import type { GameReport } from '../game/rideGame';
import { renderRows, statRows } from './statsList';

const KMH_PER_MPS = 3.6;

/** Bumps are heard, not announced; there can be many at once. */
function describe(event: GameEvent): string | undefined {
  switch (event.type) {
    case 'jumped':
      return 'Boing!';
    case 'landed':
      return `Landed: ${event.airSeconds.toFixed(1)} s of air`;
    case 'bumped':
      return undefined;
    case 'crashed':
      return event.cause === 'impact' ? 'Wipeout!' : 'Oops!';
    case 'recovered':
      return 'Back on the scooter';
  }
}

/** Speed, latest event, optional measurements and the pause button. */
export class Hud {
  readonly #info = document.createElement('div');
  readonly #speed = document.createElement('output');
  readonly #event = document.createElement('p');
  readonly #stats = document.createElement('dl');
  readonly #pause = document.createElement('button');

  constructor(root: HTMLElement, onPause: () => void) {
    this.#info.className = 'hud';
    this.#speed.setAttribute('aria-label', 'Speed');
    this.#event.setAttribute('role', 'status');
    this.#stats.hidden = true;
    this.#info.append(this.#speed, this.#event, this.#stats);
    this.#pause.type = 'button';
    this.#pause.className = 'pause-button';
    this.#pause.setAttribute('aria-label', 'Pause');
    this.#pause.textContent = 'II';
    this.#pause.addEventListener('click', () => {
      // Hand the keyboard back to the game, or Space would press the button again.
      this.#pause.blur();
      onPause();
    });
    root.append(this.#info, this.#pause);
  }

  setVisible(visible: boolean): void {
    this.#info.hidden = !visible;
    this.#pause.hidden = !visible;
  }

  setStatsVisible(visible: boolean): void {
    this.#stats.hidden = !visible;
  }

  showMessage(message: string): void {
    this.#event.textContent = message;
  }

  showEvent(event: GameEvent): void {
    const message = describe(event);
    if (message !== undefined) {
      this.showMessage(message);
    }
  }

  showReport(report: GameReport): void {
    this.#speed.textContent = `${Math.abs(report.rider.speed * KMH_PER_MPS).toFixed(0)} km/h`;
    if (!this.#stats.hidden) {
      renderRows(this.#stats, statRows(report));
    }
  }
}
