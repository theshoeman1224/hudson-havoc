import { SCOOTER_IDS, type ScooterId } from '../config/scooters';
import { CHARACTER_IDS, COSTUME_IDS, type Appearance } from '../config/costumes';

export const QUALITY_LEVELS = ['low', 'medium', 'high'] as const;
export type Quality = (typeof QUALITY_LEVELS)[number];
export const TRAFFIC_LEVELS = ['off', 'light', 'normal', 'busy'] as const;
export type TrafficLevel = (typeof TRAFFIC_LEVELS)[number];

/** Preferences kept between visits. Never holds scores or progress. */
export interface LocalSettings extends Appearance {
  readonly scooter: ScooterId;
  readonly quality: Quality;
  readonly traffic: TrafficLevel;
  readonly showStats: boolean;
  /** From 0 to 100. */
  readonly volume: number;
  readonly muted: boolean;
  /** Touch controls with the stick on the right and Jump on the left. */
  readonly swapSides: boolean;
}

export const DEFAULT_LOCAL_SETTINGS: LocalSettings = {
  scooter: 'classic',
  quality: 'medium',
  traffic: 'normal',
  showStats: false,
  character: 'man',
  costume: 'hot-dog',
  volume: 70,
  muted: false,
  swapSides: false,
};

const STORAGE_KEY = 'hudson-havoc.settings';
const VERSION = 1;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isVolume(value: unknown): value is number {
  return typeof value === 'number' && value >= 0 && value <= 100;
}

/** Reads stored text, falling back to defaults for anything missing, foreign or outdated. */
export function parseLocalSettings(raw: string | null): LocalSettings {
  let data: unknown;
  try {
    data = JSON.parse(raw ?? 'null');
  } catch {
    return DEFAULT_LOCAL_SETTINGS;
  }
  if (!isRecord(data) || data.version !== VERSION) {
    return DEFAULT_LOCAL_SETTINGS;
  }
  return {
    scooter: SCOOTER_IDS.find((id) => id === data.scooter) ?? DEFAULT_LOCAL_SETTINGS.scooter,
    quality:
      QUALITY_LEVELS.find((level) => level === data.quality) ?? DEFAULT_LOCAL_SETTINGS.quality,
    traffic:
      TRAFFIC_LEVELS.find((level) => level === data.traffic) ?? DEFAULT_LOCAL_SETTINGS.traffic,
    showStats:
      typeof data.showStats === 'boolean' ? data.showStats : DEFAULT_LOCAL_SETTINGS.showStats,
    character:
      CHARACTER_IDS.find((id) => id === data.character) ?? DEFAULT_LOCAL_SETTINGS.character,
    costume: COSTUME_IDS.find((id) => id === data.costume) ?? DEFAULT_LOCAL_SETTINGS.costume,
    volume: isVolume(data.volume) ? data.volume : DEFAULT_LOCAL_SETTINGS.volume,
    muted: typeof data.muted === 'boolean' ? data.muted : DEFAULT_LOCAL_SETTINGS.muted,
    swapSides:
      typeof data.swapSides === 'boolean' ? data.swapSides : DEFAULT_LOCAL_SETTINGS.swapSides,
  };
}

export function serializeLocalSettings(settings: LocalSettings): string {
  return JSON.stringify({ version: VERSION, ...settings });
}

/** Storage can be blocked, e.g. in private browsing; the game then just uses defaults. */
export function loadLocalSettings(): LocalSettings {
  try {
    return parseLocalSettings(localStorage.getItem(STORAGE_KEY));
  } catch {
    return DEFAULT_LOCAL_SETTINGS;
  }
}

export function saveLocalSettings(settings: LocalSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, serializeLocalSettings(settings));
  } catch {
    // The choice still applies for this visit.
  }
}
