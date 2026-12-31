import './ui/styles.css';
import { parseSpikeSettings } from './config/spikeConfig';
import { startEngineSpike, type EngineSpike } from './spike/engineSpike';
import { SpikePanel } from './ui/spikePanel';

const REPORT_INTERVAL_MS = 500;
/** User-timing mark read by tools/benchmark.mjs. */
const READY_MARK = 'spike-ready';

function requireElement<T extends HTMLElement>(id: string, type: new () => T): T {
  const element = document.getElementById(id);
  if (!(element instanceof type)) {
    throw new Error(`Missing #${id} in index.html`);
  }
  return element;
}

const settings = parseSpikeSettings(window.location.search);
const canvas = requireElement('game-canvas', HTMLCanvasElement);
let spike: EngineSpike | undefined;

async function start(): Promise<void> {
  panel.setState('loading', 'Loading engine…');
  spike?.dispose();
  spike = undefined;
  try {
    spike = await startEngineSpike(canvas, settings);
    performance.mark(READY_MARK);
    panel.showReport(spike.report());
    panel.setState('running', 'M0 engine spike. Drag to orbit.');
  } catch (error) {
    console.error(error);
    const reason = error instanceof Error ? error.message : 'Unknown error';
    panel.setState('error', `Could not start: ${reason}`);
  }
}

const panel = new SpikePanel(requireElement('ui-root', HTMLDivElement), () => void start());

setInterval(() => {
  if (spike) {
    panel.showReport(spike.report());
  }
}, REPORT_INTERVAL_MS);

void start();
