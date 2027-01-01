import { SCORE } from '../config/gameConfig';
import type { TrickId } from '../core/gameEvent';

interface TrickHelp {
  readonly name: string;
  readonly looks: string;
  /** What to hold while jumping again in the air. */
  readonly keys: string;
  readonly stick: string;
}

/** Every trick has to be explained here, or the game does not compile. */
export const TRICK_HELP: Readonly<Record<TrickId, TrickHelp>> = {
  frontflip: {
    name: 'Front flip',
    looks: 'Head first over the handlebars',
    keys: 'Hold W or ↑',
    stick: 'Push the stick up',
  },
  backflip: {
    name: 'Backflip',
    looks: 'Heels over head, backwards',
    keys: 'Hold S or ↓',
    stick: 'Pull the stick down',
  },
  spin: {
    name: '360 spin',
    looks: 'A full turn, left or right',
    keys: 'Hold A, D, ← or →',
    stick: 'Push the stick left or right',
  },
  tailwhip: {
    name: 'Tailwhip',
    looks: 'The deck whips around below you',
    keys: 'Hold nothing',
    stick: 'Let go of the stick',
  },
};

const TIPS = [
  'Finish the trick before you land, or you wipe out.',
  'Ramps and giant toasters give you time for two tricks.',
  'Do different things in a row to multiply your points.',
];

function createElement<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text = '',
  className = '',
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.textContent = text;
  element.className = className;
  return element;
}

/** The page of the pause menu that lists all tricks and how to do them. */
export class TrickGuide {
  readonly panel = createElement('div', '', 'trick-guide');
  readonly button = createElement('button', 'Tricks', 'open-tricks');
  readonly #title = createElement('h1', 'Tricks');
  readonly #intro = createElement('p');
  readonly #list = createElement('ul');
  readonly #done = createElement('button', 'Back', 'primary');

  constructor(onDone: () => void) {
    this.button.type = 'button';
    this.#done.type = 'button';
    this.#done.addEventListener('click', onDone);
    this.#title.id = 'tricks-title';
    const tips = createElement('ul', '', 'trick-tips');
    tips.append(...TIPS.map((tip) => createElement('li', tip)));
    this.panel.hidden = true;
    this.#list.className = 'trick-list';
    this.panel.append(this.#title, this.#intro, this.#list, tips, this.#done);
  }

  open(usesTouch: boolean): void {
    this.#intro.textContent = usesTouch
      ? `Tap Jump, then tap it again in the air. The stick picks the trick. Each one is worth ${SCORE.trickPoints} points.`
      : `Press Space to jump, then Space again in the air. The key you hold picks the trick. Each one is worth ${SCORE.trickPoints} points.`;
    this.#list.replaceChildren(
      ...Object.values(TRICK_HELP).map(({ name, looks, keys, stick }) => {
        const item = createElement('li');
        item.append(
          createElement('strong', name),
          createElement('span', usesTouch ? stick : keys, 'trick-how'),
          createElement('small', looks),
        );
        return item;
      }),
    );
    this.panel.hidden = false;
    this.#done.focus();
  }
}
