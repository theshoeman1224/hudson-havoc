import type { SpikeReport } from '../spike/engineSpike';

export type SpikeState = 'loading' | 'running' | 'error';

/**
 * Status and measurement panel. State is mirrored into `data-*` attributes so that browser tests
 * and the benchmark read the same values a person sees, without a global debug object.
 */
export class SpikePanel {
  readonly #root: HTMLElement;
  readonly #message = document.createElement('p');
  readonly #stats = document.createElement('dl');
  readonly #button = document.createElement('button');
  #runs = 0;

  constructor(root: HTMLElement, onRestart: () => void) {
    this.#root = root;
    root.className = 'spike-panel';
    this.#message.setAttribute('role', 'status');
    this.#button.type = 'button';
    this.#button.textContent = 'Restart scene';
    this.#button.addEventListener('click', onRestart);
    root.replaceChildren(this.#message, this.#stats, this.#button);
  }

  setState(state: SpikeState, message: string): void {
    if (state === 'running') {
      this.#runs += 1;
      this.#root.dataset.runs = String(this.#runs);
    }
    this.#root.dataset.state = state;
    this.#message.textContent = message;
    this.#button.disabled = state === 'loading';
    this.#stats.hidden = state !== 'running';
  }

  showReport(report: SpikeReport): void {
    const { frame, work, physicsStep, heightRange, renderSize, native } = report;
    const fps = frame.mean > 0 ? 1000 / frame.mean : 0;
    this.#setRows([
      ['FPS', fps.toFixed(0)],
      ['Frame p95', `${frame.p95.toFixed(1)} ms`],
      ['CPU mean / p95', `${work.mean.toFixed(2)} / ${work.p95.toFixed(2)} ms`],
      ['Physics step', `${physicsStep.mean.toFixed(2)} / ${physicsStep.p95.toFixed(2)} ms`],
      ['Bodies', String(report.dynamicBodies)],
      ['Resolution', renderSize.join(' × ')],
      ['GPU', report.renderer],
    ]);
    Object.assign(this.#root.dataset, {
      steps: String(report.steps),
      lowest: heightRange[0].toFixed(3),
      highest: heightRange[1].toFixed(3),
      nativeBodies: String(native.bodies),
      nativeShapes: String(native.shapes),
      report: JSON.stringify(report),
    });
  }

  #setRows(rows: readonly (readonly [label: string, value: string])[]): void {
    this.#stats.replaceChildren(
      ...rows.flatMap(([label, value]) => {
        const term = document.createElement('dt');
        term.textContent = label;
        const detail = document.createElement('dd');
        detail.textContent = value;
        return [term, detail];
      }),
    );
  }
}
