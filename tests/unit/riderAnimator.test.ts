import { describe, expect, it } from 'vitest';
import { RiderAnimator, SKELETON, type RidingMotion } from '../../src/player/riderAnimator';

const STILL: RidingMotion = { speed: 0, turnRate: 0, grounded: true, verticalSpeed: 0, tuck: 0 };

function ride(
  animator: RiderAnimator,
  motion: Partial<RidingMotion>,
  seconds: number,
  fps = 60,
): number[] {
  return Array.from({ length: Math.round(seconds * fps) }, () => {
    animator.ride({ ...STILL, ...motion }, 1 / fps);
    return animator.pose.crouch;
  });
}

describe('RiderAnimator', () => {
  it('turns the bars and leans the body towards the turn, in both directions', () => {
    for (const side of [-1, 1]) {
      const animator = new RiderAnimator();
      ride(animator, { speed: 8, turnRate: side * 1.5 }, 1);
      expect(animator.pose.barTurn * side).toBeGreaterThan(0.2);
      expect(animator.pose.roll * side).toBeGreaterThan(0.05);
      // Turning right moves the left hand forwards and the right hand back.
      const [left, right] = animator.pose.hands;
      expect((left.z - right.z) * side).toBeGreaterThan(0.05);
    }
  });

  it('keeps both hands on the grips whatever the angle', () => {
    const animator = new RiderAnimator();
    ride(animator, { speed: 10, turnRate: 3 }, 1);
    for (const hand of animator.pose.hands) {
      const fromColumn = Math.hypot(hand.x, hand.z - SKELETON.columnZ);
      expect(fromColumn).toBeCloseTo(Math.hypot(SKELETON.gripX, SKELETON.gripZ));
    }
  });

  it('crouches deeper after a hard landing than after a soft one, then stands up again', () => {
    const land = (verticalSpeed: number): number[] => {
      const animator = new RiderAnimator();
      ride(animator, { grounded: false, verticalSpeed }, 0.5);
      return ride(animator, {}, 3);
    };
    const hard = land(-8);
    expect(Math.max(...hard)).toBeGreaterThan(Math.max(...land(-2)) + 0.03);
    expect(hard.at(-1)).toBeLessThan(0.04);
  });

  it('springs up from a crouch after a crash', () => {
    const animator = new RiderAnimator();
    animator.crash(1);
    const crouch = ride(animator, {}, 2);
    expect(crouch[0]).toBeGreaterThan(0.18);
    expect(crouch.at(-1)).toBeLessThan(0.04);
  });

  it('flails wildly at first and goes limp later', () => {
    const swing = (from: number): number => {
      const animator = new RiderAnimator();
      const heights = Array.from({ length: 40 }, (_, index) => {
        animator.crash(from + index * 0.01);
        return animator.pose.hands[0].y;
      });
      return Math.max(...heights) - Math.min(...heights);
    };
    expect(swing(0)).toBeGreaterThan(0.6);
    expect(swing(1.2)).toBeLessThan(swing(0) * 0.6);
  });

  it('looks the same at any frame rate', () => {
    const at = (fps: number): number => {
      const animator = new RiderAnimator();
      ride(animator, { speed: 8, turnRate: 1 }, 1, fps);
      return animator.pose.roll;
    };
    expect(at(30)).toBeCloseTo(at(120), 2);
  });

  it('does not move while paused, and stays in range after a long stall', () => {
    const animator = new RiderAnimator();
    ride(animator, { speed: 5 }, 0.5);
    const before = structuredClone(animator.pose);
    animator.ride({ ...STILL, speed: 5 }, 0);
    expect(animator.pose).toEqual(before);
    animator.ride({ ...STILL, speed: -5, turnRate: 9 }, 30);
    expect(Math.abs(animator.pose.pitch)).toBeLessThan(0.4);
    expect(Math.abs(animator.pose.roll)).toBeLessThan(0.3);
  });
});
