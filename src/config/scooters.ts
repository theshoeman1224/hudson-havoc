import type { HandlingConfig } from '../scooter/handling';
import { HANDLING, SIMULATION } from './gameConfig';

export const SCOOTER_IDS = ['classic', 'hornet', 'redline', 'moonshot', 'quackzilla'] as const;
export type ScooterId = (typeof SCOOTER_IDS)[number];

interface Scooter {
  readonly name: string;
  readonly role: string;
  readonly handling: HandlingConfig;
}

/** Proposed tuning. Scale steering together at low speed, at full speed and in the air. */
function tune(
  acceleration: number,
  maxSpeed: number,
  steering: number,
  jumpSpeed: number,
): HandlingConfig {
  return {
    ...HANDLING,
    acceleration,
    maxSpeed,
    turnRateSlow: HANDLING.turnRateSlow * steering,
    turnRateFast: HANDLING.turnRateFast * steering,
    airTurnRate: HANDLING.airTurnRate * steering,
    jumpSpeed,
  };
}

export const SCOOTERS: Readonly<Record<ScooterId, Scooter>> = {
  classic: { name: 'Classic', role: 'All-rounder', handling: HANDLING },
  hornet: { name: 'Hornet', role: 'Quick turns', handling: tune(15, 12, 1.4, 8.4) },
  redline: { name: 'Redline', role: 'Top speed', handling: tune(7, 20, 0.8, 7.8) },
  moonshot: { name: 'Moonshot', role: 'Big air', handling: tune(8, 13, 1.1, 13.2) },
  quackzilla: {
    name: 'Quackzilla',
    role: 'Overpowered',
    handling: tune(27, 150 / 3.6, 1.5, Math.sqrt(-2 * SIMULATION.gravity.y * 5)),
  },
};

/** Ideal rise on flat ground, before contact and integration error. Ramps add lift. */
export function jumpHeight({ jumpSpeed }: HandlingConfig): number {
  return jumpSpeed ** 2 / (-2 * SIMULATION.gravity.y);
}
