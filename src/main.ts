import './ui/styles.css';
import { parseSettings } from './config/gameConfig';
import { startRideGame, type RideGame } from './game/rideGame';
import { GamePanel } from './ui/gamePanel';

const REPORT_INTERVAL_MS = 200;
/** User-timing mark read by tools/benchmark.mjs. */
const READY_MARK = 'game-ready';
const KEYBOARD_HINT = 'WASD or arrows to ride, Space to jump.';
const TOUCH_HINT = 'Needs a keyboard for now. Touch controls are the next milestone.';

function requireElement<T extends HTMLElement>(id: string, type: new () => T): T {
  const element = document.getElementById(id);
  if (!(element instanceof type)) {
    throw new Error(`Missing #${id} in index.html`);
  }
  return element;
}

const settings = parseSettings(window.location.search);
const canvas = requireElement('game-canvas', HTMLCanvasElement);
const hint = window.matchMedia('(any-pointer: fine)').matches ? KEYBOARD_HINT : TOUCH_HINT;
let game: RideGame | undefined;

async function start(): Promise<void> {
  panel.setState('loading', 'Loading…');
  game?.dispose();
  game = undefined;
  try {
    game = await startRideGame(canvas, settings, (event) => {
      panel.showEvent(event);
    });
    performance.mark(READY_MARK);
    panel.showReport(game.report());
    panel.setState('running', hint);
  } catch (error) {
    console.error(error);
    const reason = error instanceof Error ? error.message : 'Unknown error';
    panel.setState('error', `Could not start: ${reason}`);
  }
}

const panel = new GamePanel(requireElement('ui-root', HTMLDivElement), () => void start());

setInterval(() => {
  if (game) {
    panel.showReport(game.report());
  }
}, REPORT_INTERVAL_MS);

void start();
