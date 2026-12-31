import {
  CHARACTER_IDS,
  CHARACTER_LABELS,
  COSTUME_IDS,
  COSTUME_LABELS,
  type Appearance,
} from '../config/costumes';
import './wardrobe.css';

/** The paused rider picker. The sprite uses the order in config/costumes, see tools/wardrobe.ts. */
export class Wardrobe {
  readonly panel = document.createElement('div');
  readonly button = document.createElement('button');
  readonly #figure = document.createElement('div');
  readonly #turn = document.createElement('button');
  readonly #selection = document.createElement('span');
  #appearance: Appearance;
  #back = false;

  constructor(settings: Appearance, onChange: () => void, onDone: () => void) {
    this.#appearance = { character: settings.character, costume: settings.costume };
    this.button.type = 'button';
    this.button.className = 'open-wardrobe';
    this.button.append('Rider & outfit', this.#selection);
    this.panel.className = 'wardrobe';
    this.panel.hidden = true;
    const stage = document.createElement('div');
    stage.className = 'wardrobe-stage';
    this.#figure.className = 'wardrobe-figure';
    this.#figure.setAttribute('role', 'img');
    this.#turn.type = 'button';
    this.#turn.addEventListener('click', () => {
      this.#back = !this.#back;
      this.#update();
    });
    stage.append(this.#figure, this.#turn);

    const controls = document.createElement('div');
    controls.className = 'wardrobe-controls';
    const status = document.createElement('div');
    status.className = 'wardrobe-status';
    status.textContent = 'Paused';
    const title = document.createElement('h1');
    title.id = 'wardrobe-title';
    title.textContent = 'Rider & outfit';
    const riders = this.#group('Character');
    for (const [index, character] of CHARACTER_IDS.entries()) {
      const portrait = document.createElement('span');
      portrait.className = 'portrait';
      portrait.style.setProperty('--column', String(index * 2));
      riders.append(
        this.#choice('character', character, CHARACTER_LABELS[character], portrait, () => {
          this.#appearance = { ...this.#appearance, character };
        }),
      );
    }
    const outfits = this.#group('Outfit');
    for (const costume of COSTUME_IDS) {
      const icon = document.createElement('span');
      icon.className = 'outfit-icon ' + costume;
      outfits.append(
        this.#choice('costume', costume, COSTUME_LABELS[costume], icon, () => {
          this.#appearance = { ...this.#appearance, costume };
        }),
      );
    }
    controls.addEventListener('change', () => {
      this.#update();
      onChange();
    });
    const done = document.createElement('button');
    done.type = 'button';
    done.className = 'primary';
    done.textContent = 'Done';
    done.addEventListener('click', onDone);
    controls.append(status, title, riders, outfits, done);
    this.panel.append(stage, controls);
    this.#update();
  }

  get appearance(): Appearance {
    return this.#appearance;
  }

  open(): void {
    this.#back = false;
    this.#update();
    this.panel.hidden = false;
    this.panel.querySelector<HTMLInputElement>('input:checked')?.focus();
  }

  #update(): void {
    const { character, costume } = this.#appearance;
    const label = CHARACTER_LABELS[character] + ' · ' + COSTUME_LABELS[costume];
    this.#selection.textContent = label;
    this.#figure.setAttribute('aria-label', label + (this.#back ? ', back' : ', front'));
    this.#figure.classList.toggle('back', this.#back);
    this.panel.style.setProperty('--row', String(COSTUME_IDS.indexOf(costume)));
    this.#figure.style.setProperty(
      '--column',
      String(CHARACTER_IDS.indexOf(character) * 2 + Number(this.#back)),
    );
    this.panel.classList.toggle('mascot', costume === 'pickle' || costume === 'hot-dog');
    this.#turn.textContent = this.#back ? 'Show front' : 'Show back';
  }

  #group(text: string): HTMLFieldSetElement {
    const group = document.createElement('fieldset');
    const legend = document.createElement('legend');
    legend.textContent = text;
    group.append(legend);
    return group;
  }

  #choice(
    name: keyof Appearance,
    id: string,
    text: string,
    icon: HTMLElement,
    select: () => void,
  ): HTMLLabelElement {
    const label = document.createElement('label');
    const radio = document.createElement('input');
    Object.assign(radio, {
      type: 'radio',
      name,
      value: id,
      checked: this.#appearance[name] === id,
      autocomplete: 'off',
    });
    radio.addEventListener('change', select);
    label.append(radio, icon, text);
    return label;
  }
}
