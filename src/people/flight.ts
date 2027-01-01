import type { PersonKind } from './person';
import type { Posture } from './posture';

/** Ways to fly after meeting a scooter. Everybody is made of rubber and lands on their feet. */
export const FLIGHT_STYLES = {
  adult: ['pancake', 'helicopter', 'windmill'],
  kid: ['rocket', 'balloon', 'bounce'],
} as const satisfies Readonly<Record<PersonKind, readonly string[]>>;
export type FlightStyle = (typeof FLIGHT_STYLES)[PersonKind][number];

export interface Flight {
  readonly style: FlightStyle;
  /** How far the push carries them before they come back, in meters. */
  readonly reach: number;
  /** How much higher the ground is over there, in meters. */
  readonly rise: number;
  /** Time in the air, and time spent seeing stars afterwards. */
  readonly airSeconds: number;
  readonly dizzySeconds: number;
  /** Since the hit. */
  seconds: number;
}

const { PI, abs, cos, max, min, sin } = Math;
const TURN = 2 * PI;
/** From 0 to 1 between two moments of a flight. */
const phase = (progress: number, from: number, to: number): number =>
  min(max((progress - from) / (to - from), 0), 1);
const ease = (share: number): number => share * share * (3 - 2 * share);
/** Up and down again, like a ball. */
const arc = (share: number): number => 4 * share * (1 - share);

const MOVES: Readonly<Record<FlightStyle, (p: number, pose: Posture) => void>> = {
  /** Straight up like a corkscrew, a moment of doubt at the top, and down flapping. */
  rocket(p, pose) {
    const up = phase(p, 0, 0.4);
    const down = phase(p, 0.55, 1);
    pose.lift = 11 * (1 - (1 - up) ** 3) * (1 - down * down);
    pose.yaw = 5 * TURN * up + TURN * down;
    pose.tall = 1 + 0.45 * sin(PI * up) * (up < 1 ? 1 : 0);
    const flap = up < 1 ? 0 : sin(p * 90) * 1.1;
    pose.leftArm = pose.rightArm = up < 1 ? 3.1 : 1.6;
    pose.armsOut = up < 1 ? 0 : 1.2 + flap * 0.6;
    pose.leftLeg = flap;
    pose.rightLeg = -flap;
  },
  /** Puffs up, floats away, and then whizzes around while the air comes out. */
  balloon(p, pose) {
    const puff = ease(phase(p, 0, 0.25));
    const leak = phase(p, 0.55, 0.95);
    const air = puff * (1 - leak);
    pose.wide = 1 + 1.5 * air;
    pose.tall = 1 + 0.35 * air;
    pose.lift = 5.5 * ease(phase(p, 0.08, 0.5)) * (1 - ease(phase(p, 0.7, 1)));
    pose.armsOut = 1.5 * puff * (1 - leak);
    pose.legsOut = 0.7 * air;
    pose.roll = leak > 0 ? leak * 3 * TURN : sin(p * 22) * 0.25;
    pose.side = sin(leak * 5 * PI) * 2.4 * (1 - leak);
    pose.lift += abs(sin(leak * 4 * PI)) * 1.8 * (1 - leak);
  },
  /** A rubber ball: lower with every bounce, and flat whenever it touches the ground. */
  bounce(p, pose) {
    const bounces = [0, 0.34, 0.6, 0.8, 0.93, 1];
    const index = max(bounces.findIndex((start) => p < start) - 1, 0);
    const [from = 0, to = 1] = bounces.slice(index, index + 2);
    const share = phase(p, from, to);
    const height = 5.2 * 0.5 ** index;
    pose.lift = height * arc(share);
    // Starts and ends at the usual size.
    const squash = max(0, 1 - arc(share) * 3.5) * min(p * 25, (1 - p) * 25, 1);
    pose.tall = 1 - 0.55 * squash;
    pose.wide = 1 + 0.6 * squash;
    pose.pitch = index < 3 ? share * TURN * (3 - index) : 0;
    const tuck = index < 3 ? 1.7 * sin(PI * share) : 0;
    pose.leftLeg = pose.rightLeg = tuck;
    pose.leftArm = pose.rightArm = tuck;
  },
  /** Flat on the spot, a wobble, and off like a spring. */
  pancake(p, pose) {
    const flat = phase(p, 0, 0.05) * (1 - ease(phase(p, 0.3, 0.36)));
    const jump = phase(p, 0.32, 1);
    const wobble = sin(p * 130) * 0.05 * flat;
    pose.tall = 1 - 0.88 * flat + wobble + 0.6 * sin(PI * phase(p, 0.32, 0.5));
    pose.wide = 1 + 1.1 * flat - wobble - 0.3 * sin(PI * phase(p, 0.32, 0.5));
    pose.lift = 7 * arc(jump);
    pose.pitch = -2 * TURN * ease(phase(p, 0.45, 0.95));
    pose.armsOut = 1.4 * max(flat, sin(PI * jump));
    pose.legsOut = 0.6 * max(flat, sin(PI * jump));
  },
  /** Arms out, spins until it lifts off, hovers, and touches down gently. */
  helicopter(p, pose) {
    const hover = ease(phase(p, 0.05, 0.45)) * (1 - ease(phase(p, 0.7, 1)));
    pose.yaw = 9 * TURN * ease(p);
    pose.lift = 6 * hover + sin(p * 30) * 0.3 * hover;
    pose.armsOut = 1.57 * sin(PI * min(p * 4, 0.5)) * (1 - phase(p, 0.92, 1));
    pose.roll = sin(p * 18) * 0.3 * hover;
    pose.leftLeg = sin(p * 60) * 0.8 * hover;
    pose.rightLeg = -pose.leftLeg;
  },
  /** One cartwheel after the other, in big hops. */
  windmill(p, pose) {
    const hop = (p * 3) % 1;
    pose.lift = (p < 1 ? arc(hop) : 0) * 3.2 * (1 - p * 0.55);
    pose.roll = 4 * TURN * ease(p);
    const star = sin(PI * min(p * 6, 0.5)) * (1 - phase(p, 0.9, 1));
    pose.armsOut = 2.3 * star;
    pose.legsOut = 0.8 * star;
  },
};

/** Changes a standing body into one in flight, or one that sees stars. */
export function applyFlight(
  { style, reach, rise, airSeconds, dizzySeconds }: Flight,
  seconds: number,
  pose: Posture,
): void {
  const p = min(max(seconds / airSeconds, 0), 1);
  if (p < 1) {
    MOVES[style](p, pose);
    // Out with the push, and back to where they came from.
    pose.ahead = reach * sin(PI * p);
    pose.ground = rise * sin(PI * p);
    return;
  }
  const left = 1 - phase(seconds - airSeconds, 0, dizzySeconds);
  const sway = (seconds - airSeconds) * 7;
  pose.isDizzy = true;
  pose.roll = sin(sway) * 0.22 * left;
  pose.pitch = cos(sway) * 0.16 * left;
  pose.leftArm = sin(sway) * 0.5 * left;
  pose.rightArm = -pose.leftArm;
}
