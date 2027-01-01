import type { GameEvent } from '../core/gameEvent';
import type { EasterEgg } from '../easter-eggs/easterEgg';
import type { Credit } from '../geography/mapData';
import type { GameReport, Locate } from '../game/rideGame';
import type { SessionSummary } from '../game/sandbox';
import type { PickupKind } from '../pickups/pickup';
import type { Award } from '../scoring/sessionScore';
import { awardTitle, formatPoints } from './sessionText';
import { SpeechBubbles } from './speechBubbles';
import { renderRows, statRows } from './statsList';

const KMH_PER_MPS = 3.6;
/** Objects that fall, or people who take off, within this time of each other share one message. */
const SHARED_AWARD_MS = 900;
const SHARED_KINDS = ['topple', 'person'] as const;

interface SharedAward {
  readonly kind: (typeof SHARED_KINDS)[number] | undefined;
  readonly points: number;
  readonly count: number;
  readonly at: number;
}
const NOTHING_SHARED: SharedAward = { kind: undefined, points: 0, count: 0, at: -Infinity };

/** Points have their own message; bumps are heard, not announced. */
const PICKUP_MESSAGES: Readonly<Record<PickupKind, string>> = {
  gas: 'Full throttle!',
  beer: 'Cheers!',
  kiwi: 'Mmm, so much fiber…',
};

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
    case 'collected':
      return PICKUP_MESSAGES[event.pickup];
    case 'pooped':
      return 'Oh no. Plop!';
    case 'hiccuped':
      return '*Hic!*';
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
  readonly #speech = new SpeechBubbles([this.#info, this.#pause, this.#sound]);
  readonly #credits = createElement('p', 'credits');
  #eggs: readonly EasterEgg[] = [];
  #shared = NOTHING_SHARED;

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
    root.append(
      this.#speech.element,
      this.#info,
      this.#award,
      this.#credits,
      this.#pause,
      this.#sound,
    );
  }

  /** Clears what the last session left on screen. */
  reset(): void {
    this.setPlace([], []);
    this.#award.replaceChildren();
    this.#speech.clear();
    this.#shared = NOTHING_SHARED;
  }

  setPlace(eggs: readonly EasterEgg[], credits: readonly Credit[]): void {
    this.#eggs = eggs;
    this.#credits.textContent = credits.map(({ text }) => text).join(' · ');
  }

  setVisible(visible: boolean): void {
    this.#credits.hidden = !visible;
    this.#info.hidden = !visible;
    this.#award.hidden = !visible;
    this.#speech.element.hidden = !visible;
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
      this.#speech.show(event);
    }
    const message = describe(event);
    if (message !== undefined) {
      this.showMessage(message);
    }
  }

  /** Call after every drawn frame. */
  placeSpeech(locate: Locate): void {
    this.#speech.place(locate);
  }

  showAward(award: Award, summary: SessionSummary): void {
    let { points } = award;
    let count = 1;
    const kind = SHARED_KINDS.find((shared) => award.kinds.includes(shared));
    if (kind) {
      const now = performance.now();
      if (kind === this.#shared.kind && now - this.#shared.at < SHARED_AWARD_MS) {
        points += this.#shared.points;
        count += this.#shared.count;
      }
      this.#shared = { kind, points, count, at: now };
    }
    // A new element starts the animation again.
    const popUp = createElement('div', 'award-text');
    popUp.append(
      createElement('span', 'award-title', awardTitle(award, this.#eggs, count)),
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
