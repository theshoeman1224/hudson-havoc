import { Garage } from './garage';
import { TrickGuide } from './trickGuide';
import { Wardrobe } from './wardrobe';
import { ABOUT_PAGE } from '../config/gameConfig';
import type { Credit } from '../geography/mapData';
import { isPhoneApp } from '../platform/phoneApp';
import {
  QUALITY_LEVELS,
  TRAFFIC_LEVELS,
  type LocalSettings,
  type Quality,
  type TrafficLevel,
} from '../platform/localSettings';
import { renderRows, type StatRow } from './statsList';

export type MenuView =
  /** Without a session line there is no ride to end, e.g. during a performance test. */
  | { readonly kind: 'paused'; readonly session?: string }
  | { readonly kind: 'ended'; readonly rows: readonly StatRow[] }
  | { readonly kind: 'loading' }
  | { readonly kind: 'graphics-lost' }
  | { readonly kind: 'error'; readonly reason: string }
  | { readonly kind: 'results'; readonly rows: readonly StatRow[] };

const RESTART_LABELS: Partial<Record<MenuView['kind'], string>> = {
  results: 'Back to the game',
  ended: 'New ride',
};

export interface MenuActions {
  readonly resume: () => void;
  readonly restart: () => void;
  readonly endRide: () => void;
  readonly runTest: () => void;
  /** Starts a new ride on the test block or the map, whichever is not in use. */
  readonly changePlace: () => void;
  readonly changeSettings: (settings: LocalSettings) => void;
  /** Plays a sample after the volume changed. */
  readonly previewSound: () => void;
  readonly usesTouch: () => boolean;
}

const QUALITY_LABELS: Readonly<Record<Quality, string>> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
};

const TRAFFIC_LABELS: Readonly<Record<TrafficLevel, string>> = {
  off: 'Off',
  light: 'Light',
  normal: 'Normal',
  busy: 'Busy',
};

const KEYBOARD_HELP =
  'WASD or arrows to ride, Space to jump, drag to look around. Press Space again in the air for a trick.';
function describeTouch(swapSides: boolean): string {
  const [stick, jump] = swapSides ? ['Right', 'left'] : ['Left', 'right'];
  return `${stick} thumb: push up to go, pull down to brake, lean to steer. Tap with the ${jump} one to jump. Drag higher up to look around.`;
}

function createButton(label: string, onClick: () => void, className = ''): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.textContent = label;
  button.addEventListener('click', onClick);
  return button;
}

/** The one modal dialog: pause menu, loading, errors and test results. */
export class Menu {
  readonly #dialog = document.createElement('dialog');
  readonly #main = document.createElement('div');
  readonly #wardrobe: Wardrobe;
  readonly #garage: Garage;
  readonly #tricks: TrickGuide;
  readonly #title = document.createElement('h1');
  readonly #text = document.createElement('p');
  readonly #session = document.createElement('p');
  readonly #results = document.createElement('dl');
  readonly #settings = document.createElement('form');
  readonly #traffic = document.createElement('label');
  readonly #swap: HTMLLabelElement;
  readonly #buttons = document.createElement('div');
  readonly #resume: HTMLButtonElement;
  readonly #restart: HTMLButtonElement;
  readonly #end: HTMLButtonElement;
  readonly #test: HTMLButtonElement;
  readonly #place: HTMLButtonElement;
  readonly #credits = document.createElement('p');
  readonly #actions: MenuActions;
  #view: MenuView = { kind: 'loading' };

  constructor(root: HTMLElement, settings: LocalSettings, actions: MenuActions) {
    this.#actions = actions;
    this.#resume = createButton('Resume', actions.resume, 'primary');
    // Keep Resume first for keyboard users.
    this.#resume.autofocus = true;
    this.#restart = createButton('Restart', actions.restart);
    this.#end = createButton('End ride', actions.endRide);
    this.#test = createButton('Performance test', actions.runTest);
    this.#place = createButton('', actions.changePlace);
    this.#credits.className = 'menu-credits';
    this.setPlace(false, []);
    this.#wardrobe = new Wardrobe(
      settings,
      () => {
        this.#changeSettings(settings);
      },
      () => this.goBack(),
    );
    this.#wardrobe.button.addEventListener('click', () => {
      this.#main.hidden = true;
      this.#dialog.className = 'choosing';
      this.#dialog.setAttribute('aria-labelledby', 'wardrobe-title');
      this.#wardrobe.open();
    });
    this.#garage = new Garage(
      settings.scooter,
      () => {
        this.#changeSettings(settings);
      },
      () => this.goBack(),
    );
    this.#garage.button.addEventListener('click', () => {
      this.#main.hidden = true;
      this.#dialog.className = 'choosing garage-dialog';
      this.#dialog.setAttribute('aria-labelledby', 'garage-title');
      this.#garage.open();
    });
    this.#tricks = new TrickGuide(() => this.goBack());
    this.#tricks.button.addEventListener('click', () => {
      this.#main.hidden = true;
      this.#dialog.setAttribute('aria-labelledby', 'tricks-title');
      this.#tricks.open(actions.usesTouch());
    });
    this.#swap = this.#createOption(
      'checkbox',
      'swap',
      'on',
      'Swap stick and Jump',
      settings.swapSides,
    );
    this.#buildSettings(settings);
    this.#dialog.className = 'menu';
    this.#dialog.setAttribute('aria-labelledby', 'menu-title');
    this.#title.id = 'menu-title';
    this.#buttons.className = 'menu-buttons';
    this.#buttons.append(this.#resume, this.#restart, this.#end, this.#place, this.#test);
    this.#session.className = 'menu-session';
    const header = document.createElement('header');
    header.append(this.#title, this.#session);
    this.#main.append(
      header,
      this.#text,
      this.#results,
      this.#settings,
      this.#buttons,
      this.#credits,
    );
    this.#dialog.append(this.#main, this.#wardrobe.panel, this.#garage.panel, this.#tricks.panel);
    // Leave arrow keys to the radio buttons and slider while paused.
    this.#dialog.addEventListener('keydown', (event) => {
      event.stopPropagation();
    });
    // Escape closes a dialog by itself; route it through the game state instead.
    this.#dialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      if (!this.goBack() && this.#view.kind === 'paused') {
        actions.resume();
      }
    });
    root.append(this.#dialog);
  }

  show(view: MenuView): void {
    this.goBack();
    this.#view = view;
    const { title, text } = this.#describe(view);
    this.#title.textContent = title;
    this.#text.textContent = text;
    this.#text.hidden = text === '';
    const session = view.kind === 'paused' ? view.session : undefined;
    this.#session.textContent = session ?? '';
    this.#session.hidden = session === undefined;
    this.#end.hidden = session === undefined;
    const rows = 'rows' in view ? view.rows : [];
    renderRows(this.#results, rows);
    this.#results.hidden = rows.length === 0;
    this.#garage.button.hidden = session === undefined;
    this.#swap.hidden = !this.#actions.usesTouch();
    this.#settings.hidden = view.kind !== 'paused';
    this.#resume.hidden = view.kind !== 'paused';
    this.#restart.hidden = view.kind === 'loading';
    this.#restart.textContent = RESTART_LABELS[view.kind] ?? 'Restart';
    this.#place.hidden = view.kind !== 'paused' && view.kind !== 'error';
    this.#restart.classList.toggle('primary', view.kind === 'ended');
    this.#test.hidden = view.kind !== 'paused' && view.kind !== 'results';
    this.#test.textContent = view.kind === 'results' ? 'Run again' : 'Performance test';
    if (!this.#dialog.open) {
      this.#dialog.showModal();
    }
  }

  /** Names the other place on the button, and the sources of the current one. */
  setPlace(isMap: boolean, credits: readonly Credit[]): void {
    this.#place.textContent = isMap ? 'Test block' : 'Hudson';
    // The test block has no streets for it.
    this.#traffic.hidden = !isMap;
    const about = {
      text: 'Privacy & licenses',
      url: isPhoneApp() ? ABOUT_PAGE.app : ABOUT_PAGE.web,
    };
    this.#credits.replaceChildren(
      ...[...credits, about].flatMap(({ text, url }, index) => {
        const link = document.createElement('a');
        Object.assign(link, { href: url, target: '_blank', rel: 'noopener', textContent: text });
        return index === 0 ? [link] : [' · ', link];
      }),
    );
  }

  /** Leaves a page inside the menu. Returns false on the first page. */
  goBack(): boolean {
    const page = [this.#wardrobe, this.#garage, this.#tricks].find(({ panel }) => !panel.hidden);
    if (!page) return false;
    page.panel.hidden = true;
    this.#main.hidden = false;
    this.#dialog.className = 'menu';
    this.#dialog.setAttribute('aria-labelledby', 'menu-title');
    page.button.focus();
    return true;
  }

  hide(): void {
    this.#dialog.close();
    // Safari leaves the focus in the closed dialog for a moment, which would swallow the first key.
    if (
      document.activeElement instanceof HTMLElement &&
      this.#dialog.contains(document.activeElement)
    ) {
      document.activeElement.blur();
    }
  }

  #describe(view: MenuView): { title: string; text: string } {
    switch (view.kind) {
      case 'paused':
        return {
          title: 'Paused',
          text: this.#actions.usesTouch()
            ? describeTouch(new FormData(this.#settings).has('swap'))
            : KEYBOARD_HELP,
        };
      case 'ended':
        return { title: 'Ride over', text: '' };
      case 'loading':
        return { title: 'Loading…', text: '' };
      case 'graphics-lost':
        return {
          title: 'Graphics interrupted',
          text: 'Your device paused the graphics. Waiting for them to come back. If nothing happens, restart.',
        };
      case 'error':
        return { title: 'Could not start', text: view.reason };
      case 'results':
        return { title: 'Performance test', text: '' };
    }
  }

  #buildSettings(settings: LocalSettings): void {
    const quality = this.#createGroup('Graphics quality');
    for (const level of QUALITY_LEVELS) {
      quality.append(
        this.#createOption(
          'radio',
          'quality',
          level,
          QUALITY_LABELS[level],
          level === settings.quality,
        ),
      );
    }
    const traffic = document.createElement('select');
    traffic.name = 'traffic';
    traffic.append(
      ...TRAFFIC_LEVELS.map((level) => {
        const isChosen = level === settings.traffic;
        return new Option(TRAFFIC_LABELS[level], level, isChosen, isChosen);
      }),
    );
    this.#traffic.append('Traffic', traffic);
    const sound = this.#createGroup('Sound');
    sound.className = 'sound-settings';
    const volume = this.#createOption('range', 'volume', String(settings.volume), 'Volume', false);
    sound.append(volume, this.#createOption('checkbox', 'muted', 'on', 'Mute', settings.muted));
    sound.addEventListener('change', this.#actions.previewSound);
    const pages = document.createElement('div');
    pages.className = 'menu-pages';
    pages.append(this.#wardrobe.button, this.#garage.button, this.#tricks.button);
    this.#settings.append(
      pages,
      quality,
      this.#traffic,
      sound,
      this.#swap,
      this.#createOption('checkbox', 'stats', 'on', 'Show performance numbers', settings.showStats),
    );
    this.#settings.addEventListener('input', () => {
      this.#changeSettings(settings);
      this.#text.textContent = this.#describe(this.#view).text;
    });
  }

  #changeSettings(settings: LocalSettings): void {
    const data = new FormData(this.#settings);
    this.#actions.changeSettings({
      quality: QUALITY_LEVELS.find((level) => level === data.get('quality')) ?? settings.quality,
      traffic: TRAFFIC_LEVELS.find((level) => level === data.get('traffic')) ?? settings.traffic,
      showStats: data.has('stats'),
      ...this.#wardrobe.appearance,
      scooter: this.#garage.scooter,
      volume: Number(data.get('volume')),
      muted: data.has('muted'),
      swapSides: data.has('swap'),
    });
  }

  #createGroup(title: string): HTMLFieldSetElement {
    const group = document.createElement('fieldset');
    const legend = document.createElement('legend');
    legend.textContent = title;
    group.append(legend);
    return group;
  }

  #createOption(
    type: 'radio' | 'checkbox' | 'range',
    name: string,
    value: string,
    text: string,
    checked: boolean,
  ): HTMLLabelElement {
    const input = document.createElement('input');
    Object.assign(input, { type, name, value, checked });
    // Without this, Firefox may restore an old choice after a reload.
    input.autocomplete = 'off';
    const label = document.createElement('label');
    // A slider reads better after its name, a tick box before it.
    label.append(...(type === 'range' ? [text, input] : [input, text]));
    return label;
  }
}
