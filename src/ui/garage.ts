import { HANDLING } from '../config/gameConfig';
import { jumpHeight, SCOOTER_IDS, SCOOTERS, type ScooterId } from '../config/scooters';
import './garage.css';

function stats(id: ScooterId) {
  const { handling } = SCOOTERS[id];
  return [
    { label: 'Acceleration', value: handling.acceleration, unit: ' m/s²' },
    { label: 'Top speed', value: Math.round(handling.maxSpeed * 3.6), unit: ' km/h' },
    {
      label: 'Handling',
      value: Math.round((100 * handling.turnRateFast) / HANDLING.turnRateFast),
      unit: '%',
    },
    { label: 'Jump height', value: Number(jumpHeight(handling).toFixed(2)), unit: ' m' },
  ];
}

function span(text: string, className = ''): HTMLSpanElement {
  const element = document.createElement('span');
  element.className = className;
  element.textContent = text;
  return element;
}

/** Each radio spans a whole column of the comparison, or a row on a narrow phone. */
export class Garage {
  readonly panel = document.createElement('div');
  readonly button = document.createElement('button');
  #scooter: ScooterId;

  constructor(current: ScooterId, onChange: () => void, onDone: () => void) {
    this.#scooter = current;
    this.button.type = 'button';
    this.button.className = 'open-garage';
    this.button.textContent = 'Scooters';
    this.panel.className = 'garage';
    this.panel.hidden = true;
    const header = document.createElement('header');
    const title = document.createElement('h1');
    title.id = 'garage-title';
    title.textContent = 'Scooters';
    const done = document.createElement('button');
    done.type = 'button';
    done.className = 'primary';
    done.textContent = 'Done';
    done.addEventListener('click', onDone);
    header.append(title, done);

    const lineup = document.createElement('div');
    lineup.className = 'lineup';
    const headings = span('', 'scooter-headings');
    headings.setAttribute('aria-hidden', 'true');
    for (const { label } of stats(current)) headings.append(span(label));
    lineup.append(headings);
    const best = stats('quackzilla'); // Intentionally tops every stat.
    for (const [index, id] of SCOOTER_IDS.entries()) {
      const { name, role } = SCOOTERS[id];
      const choice = document.createElement('label');
      choice.className = 'scooter ' + id;
      const radio = document.createElement('input');
      Object.assign(radio, {
        type: 'radio',
        name: 'scooter',
        value: id,
        checked: id === current,
        autocomplete: 'off',
      });
      radio.addEventListener('change', () => {
        this.#scooter = id;
        onChange();
      });
      const art = span('', 'scooter-art');
      art.style.setProperty('--slot', String((index / (SCOOTER_IDS.length - 1)) * 100) + '%');
      const title = span(name, 'scooter-name');
      title.append(' ', span(role));
      choice.append(radio, art, title);
      for (const [i, { label, value, unit }] of stats(id).entries()) {
        const stat = span('', 'scooter-stat');
        const caption = span(label);
        const amount = span(String(value) + unit);
        stat.append(caption, amount);
        stat.style.setProperty('--fill', String((100 * value) / (best[i]?.value ?? value)) + '%');
        choice.append(stat);
      }
      lineup.append(choice);
    }
    // WebKit stops at the ends of a radio group. Keep the lineup circular on every browser.
    const radios = lineup.querySelectorAll('input');
    lineup.addEventListener('keydown', (event) => {
      const first = radios[0];
      const last = radios[radios.length - 1];
      if (!first || !last || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.target === first && (event.key === 'ArrowLeft' || event.key === 'ArrowUp')) {
        event.preventDefault();
        last.focus();
        last.click();
      } else if (
        event.target === last &&
        (event.key === 'ArrowRight' || event.key === 'ArrowDown')
      ) {
        event.preventDefault();
        first.focus();
        first.click();
      }
    });
    const note = document.createElement('p');
    note.textContent = 'Handling compares turn rates to Classic. Jump height assumes flat ground.';
    this.panel.append(header, lineup, note);
  }

  get scooter(): ScooterId {
    return this.#scooter;
  }

  open(): void {
    this.panel.hidden = false;
    this.panel.querySelector<HTMLInputElement>('input:checked')?.focus();
  }
}
