/**
 * Engine-spike settings. All values are proposed tuning values for M0 measurement, not
 * confirmed requirements.
 */
export const SIMULATION = {
  stepSeconds: 1 / 60,
  /** Below 12 FPS the simulation slows down instead of spiralling into more catch-up work. */
  maxStepsPerFrame: 5,
  gravity: { x: 0, y: -9.81, z: 0 },
} as const;

export interface SpikeSettings {
  /** Number of dynamic physics bodies to drop. */
  readonly bodies: number;
  /** Cap on rendered pixels per CSS pixel; high-density phones are fill-rate bound. */
  readonly maxPixelRatio: number;
}

export const DEFAULT_SPIKE_SETTINGS: SpikeSettings = { bodies: 60, maxPixelRatio: 1.5 };

function readNumber(raw: string | null, fallback: number, min: number, max: number): number {
  if (raw === null || raw.trim() === '') {
    return fallback;
  }
  const value = Number(raw);
  return Number.isFinite(value) ? Math.min(Math.max(value, min), max) : fallback;
}

/** Reads `?bodies=` and `?dpr=` overrides so one build can run every benchmark scenario. */
export function parseSpikeSettings(search: string): SpikeSettings {
  const params = new URLSearchParams(search);
  const defaults = DEFAULT_SPIKE_SETTINGS;
  return {
    bodies: Math.round(readNumber(params.get('bodies'), defaults.bodies, 1, 500)),
    maxPixelRatio: readNumber(params.get('dpr'), defaults.maxPixelRatio, 0.5, 3),
  };
}
