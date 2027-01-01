import './ui/styles.css';
import { GameApp } from './app/gameApp';
import { parseUrlOptions } from './config/gameConfig';
import { enableOfflinePlay } from './platform/offlineSupport';

function requireElement<T extends HTMLElement>(id: string, type: new () => T): T {
  const element = document.getElementById(id);
  if (!(element instanceof type)) {
    throw new TypeError(`Missing or invalid #${id} in index.html`);
  }
  return element;
}

const options = parseUrlOptions(window.location.search);
const app = new GameApp(
  requireElement('game-canvas', HTMLCanvasElement),
  requireElement('ui-root', HTMLDivElement),
  options,
);
await app.start(options.testSeconds);
await enableOfflinePlay();
