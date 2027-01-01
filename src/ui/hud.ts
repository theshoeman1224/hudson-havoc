import type { GameEvent } from '../core/gameEvent';
import type { EasterEgg } from '../easter-eggs/easterEgg';
import type { Credit } from '../geography/mapData';
import type { GameReport } from '../game/rideGame';
import type { SessionSummary } from '../game/sandbox';
import type { Award } from '../scoring/sessionScore';
import { awardTitle, formatPoints } from './sessionText';
import { renderRows, statRows } from './statsList';

const KMH_PER_MPS = 3.6;
/** Objects toppling within this time of each other share one message. */
const SHARED_AWARD_MS = 900;
/** Time to read a remark while riding. */
const REMARK_MS = 5000;

/** Points have their own message; bumps are heard, not announced. */
function describe(event: GameEvent): string | undefined {
  switch (event.type) {
    case 'jumped':
      return 'Boing!';
    case 'landed':
      return `Landed: ${event.airSeconds.toFixed(1)} s of air`;
    case 'crashed':
      if (event.cause === 'bailed') {
        return 'Landed mid-trick!';
      }
      return event.cause === 'impact' ? 'Wipeout!' : 'Oops!';
    case 'recovered':
      return 'Back on the scooter';
    case 'launched':
      return 'Pop! Up you go';
    case 'honked':
      return 'Beep beep!';
    case 'discovered':
      return 'You found a secret!';
    default:
      return undefined;
  }
}

function createElement<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text = '',
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

/** Score, combo, speed, latest event, optional measurements and the pause button. */
export class Hud {
  readonly #info = createElement('div', 'hud');
  readonly #score = createElement('output', 'hud-score');
  readonly #speed = createElement('output', 'hud-speed');
  readonly #combo = createElement('div', 'hud-combo');
  readonly #multiplier = createElement('span', '');
  readonly #comboLeft = createElement('span', 'hud-combo-left');
  readonly #event = document.createElement('p');
  readonly #stats = document.createElement('dl');
  readonly #pause = createElement('button', 'pause-button', 'II');
  readonly #sound = createElement('button', 'sound-button', '🔇');
  readonly #award = createElement('div', 'award');
  readonly #speech = createElement('div', 'speech');
  #speechStep = -1;
  #speechTimer: ReturnType<typeof setTimeout> | undefined;
  readonly #credits = createElement('p', 'credits');
  #eggs: readonly EasterEgg[] = [];
  #toppled = { points: 0, at: -Infinity };

  constructor(root: HTMLElement, onPause: () => void, onSound: () => void) {
    this.#score.setAttribute('aria-label', 'Score');
    this.#speed.setAttribute('aria-label', 'Speed');
    // Outputs announce every change by default, which would never stop here.
    this.#score.setAttribute('aria-live', 'off');
    this.#speed.setAttribute('aria-live', 'off');
    this.#event.setAttribute('role', 'status');
    this.#combo.append(this.#multiplier, this.#comboLeft);
    this.#combo.hidden = true;
    this.#stats.hidden = true;
    this.#info.append(this.#score, this.#speed, this.#combo, this.#event, this.#stats);
    this.#pause.type = 'button';
    this.#pause.setAttribute('aria-label', 'Pause');
    this.#pause.addEventListener('click', () => {
      // Hand the keyboard back to the game, or Space would press the button again.
      this.#pause.blur();
      onPause();
    });
    this.#sound.type = 'button';
    this.#sound.setAttribute('aria-label', 'Turn on sound');
    this.#sound.hidden = true;
    this.#sound.addEventListener('click', () => {
      this.#sound.blur();
      onSound();
    });
    this.#speech.setAttribute('role', 'status');
    root.append(this.#info, this.#award, this.#speech, this.#credits, this.#pause, this.#sound);
  }

  /** Clears what the last session left on screen. */
  reset(): void {
    this.setPlace([], []);
    this.#award.replaceChildren();
    this.#endSpeech();
    this.#toppled = { points: 0, at: -Infinity };
  }

  setPlace(eggs: readonly EasterEgg[], credits: readonly Credit[]): void {
    this.#eggs = eggs;
    this.#credits.textContent = credits.map(({ text }) => text).join(' · ');
  }

  setVisible(visible: boolean): void {
    this.#credits.hidden = !visible;
    this.#info.hidden = !visible;
    this.#award.hidden = !visible;
    this.#speech.hidden = !visible;
    this.#pause.hidden = !visible;
  }

  /** Offers to turn on the sound while the browser still blocks it. */
  setSoundBlocked(blocked: boolean): void {
    this.#sound.hidden = !blocked;
  }

  setStatsVisible(visible: boolean): void {
    this.#stats.hidden = !visible;
  }

  showMessage(message: string): void {
    this.#event.textContent = message;
  }

  showEvent(event: GameEvent): void {
    if (event.type === 'spoke') {
      this.#showRemark(event);
    }
    const message = describe(event);
    if (message !== undefined) {
      this.showMessage(message);
    }
  }

  /** Remarks of the same moment are shown together. */
  #showRemark({ step, name, text, wasHit }: Extract<GameEvent, { type: 'spoke' }>): void {
    if (step !== this.#speechStep) {
      this.#endSpeech();
      this.#speechStep = step;
      this.#speechTimer = setTimeout(() => {
        this.#endSpeech();
      }, REMARK_MS);
    }
    const line = createElement('p', wasHit ? 'speech-line is-loud' : 'speech-line');
    line.append(createElement('strong', '', `${name}: `), text);
    this.#speech.append(line);
  }

  #endSpeech(): void {
    clearTimeout(this.#speechTimer);
    this.#speechStep = -1;
    this.#speech.replaceChildren();
  }

  showAward(award: Award, summary: SessionSummary): void {
    let { points } = award;
    if (award.kinds.includes('topple')) {
      const now = performance.now();
      if (now - this.#toppled.at < SHARED_AWARD_MS) {
        points += this.#toppled.points;
      }
      this.#toppled = { points, at: now };
    }
    // A new element starts the animation again.
    const popUp = createElement('div', 'award-text');
    popUp.append(
      createElement('span', 'award-title', awardTitle(award, this.#eggs)),
      createElement('span', 'award-points', `+${formatPoints(points)}`),
    );
    this.#award.replaceChildren(popUp);
    this.#showSession(summary);
  }

  showReport(report: GameReport): void {
    this.#showSession(report.session);
    this.#speed.textContent = `${Math.abs(report.rider.speed * KMH_PER_MPS).toFixed(0)} km/h`;
    if (!this.#stats.hidden) {
      renderRows(this.#stats, statRows(report));
    }
  }

  #showSession({ points, multiplier, comboLeft }: SessionSummary): void {
    this.#score.textContent = formatPoints(points);
    this.#combo.hidden = multiplier < 2;
    this.#multiplier.textContent = `Combo ×${multiplier}`;
    this.#comboLeft.style.transform = `scaleX(${comboLeft})`;
  }
}
