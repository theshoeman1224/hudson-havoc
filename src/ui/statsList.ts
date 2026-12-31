import type { GameReport } from '../game/rideGame';

export type StatRow = readonly [label: string, value: string];

export function statRows(report: GameReport): StatRow[] {
  const { frame, work, step, slowShare, renderSize } = report;
  const fps = frame.mean > 0 ? 1000 / frame.mean : 0;
  return [
    ['FPS', fps.toFixed(0)],
    ['Frame p95', `${frame.p95.toFixed(1)} ms`],
    ['Below 30 FPS', `${(slowShare * 100).toFixed(1)}% of frames`],
    ['CPU mean / p95', `${work.mean.toFixed(1)} / ${work.p95.toFixed(1)} ms`],
    ['Physics mean / p95', `${step.mean.toFixed(1)} / ${step.p95.toFixed(1)} ms`],
    ['Props', String(report.props)],
    ['Resolution', renderSize.join(' × ')],
    ['GPU', report.renderer],
  ];
}

export function renderRows(list: HTMLDListElement, rows: readonly StatRow[]): void {
  list.replaceChildren(
    ...rows.flatMap(([label, value]) => {
      const term = document.createElement('dt');
      term.textContent = label;
      const detail = document.createElement('dd');
      detail.textContent = value;
      return [term, detail];
    }),
  );
}
