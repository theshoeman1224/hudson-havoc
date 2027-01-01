import { describe, expect, it } from 'vitest';
import { ChaseCamera } from '../../src/camera/chaseCamera';
import { CHASE_CAMERA } from '../../src/config/gameConfig';

const ORIGIN = { x: 0, y: 0, z: 0 };
const clear = (): number => 1;

function gap(camera: ChaseCamera): number {
  const { position, target } = camera;
  return Math.hypot(position.x - target.x, position.z - target.z);
}

describe('ChaseCamera', () => {
  it('snaps behind and above the rider', () => {
    const camera = new ChaseCamera(CHASE_CAMERA);
    camera.snap(ORIGIN, Math.PI / 2);
    expect(camera.position.x).toBeCloseTo(-CHASE_CAMERA.distance);
    expect(camera.position.y).toBeCloseTo(CHASE_CAMERA.height);
    expect(camera.position.z).toBeCloseTo(0);
  });

  it('settles identically at different frame rates', () => {
    const follow = (fps: number): ChaseCamera => {
      const camera = new ChaseCamera(CHASE_CAMERA);
      camera.snap(ORIGIN, 0);
      for (let frame = 0; frame < fps / 2; frame += 1) {
        camera.update({ x: 3, y: 0, z: 4 }, 1, 1 / fps, clear);
      }
      return camera;
    };
    const slow = follow(30).position;
    const fast = follow(120).position;
    expect(slow.x).toBeCloseTo(fast.x);
    expect(slow.z).toBeCloseTo(fast.z);
  });

  it('turns the short way across the half-turn boundary', () => {
    const camera = new ChaseCamera(CHASE_CAMERA);
    camera.snap(ORIGIN, Math.PI - 0.1);
    camera.update(ORIGIN, -Math.PI + 0.1, 0.05, clear);
    // The short way keeps the camera on the -Z heading, i.e. in front of +Z.
    expect(camera.position.z).toBeGreaterThan(CHASE_CAMERA.distance * 0.98);
  });

  it('moves in at once when blocked and backs off gradually', () => {
    const camera = new ChaseCamera(CHASE_CAMERA);
    camera.snap(ORIGIN, 0);
    camera.update(ORIGIN, 0, 1 / 60, () => 0.5);
    expect(gap(camera)).toBeCloseTo(CHASE_CAMERA.distance * 0.45);
    camera.update(ORIGIN, 0, 1 / 60, clear);
    expect(gap(camera)).toBeLessThan(CHASE_CAMERA.distance * 0.55);
    for (let frame = 0; frame < 180; frame += 1) {
      camera.update(ORIGIN, 0, 1 / 60, clear);
    }
    expect(gap(camera)).toBeCloseTo(CHASE_CAMERA.distance);
  });

  it('never gets closer than the minimum distance', () => {
    const camera = new ChaseCamera(CHASE_CAMERA);
    camera.snap(ORIGIN, 0);
    camera.update(ORIGIN, 0, 1 / 60, () => 0);
    expect(gap(camera)).toBeCloseTo(CHASE_CAMERA.minDistance);
  });

  it('looks around while held, then swings back behind the rider', () => {
    const camera = new ChaseCamera(CHASE_CAMERA);
    camera.snap(ORIGIN, 0);
    const frame = 1 / 60;
    const drag = (yaw: number, held: boolean): void => {
      camera.look({ yaw, pitch: 0, held }, frame);
      camera.update(ORIGIN, 0, frame, clear);
    };
    drag(1, true);
    for (let i = 0; i < 180; i += 1) drag(0, true);
    // Looking right moves the camera to the rider's left.
    expect(camera.position.x).toBeCloseTo(-Math.sin(1) * CHASE_CAMERA.distance);
    for (let i = 0; i < 240; i += 1) drag(0, false);
    expect(camera.position.x).toBeCloseTo(0, 1);
  });

  it('keeps the camera above the ground and below straight down', () => {
    const camera = new ChaseCamera(CHASE_CAMERA);
    camera.snap(ORIGIN, 0);
    camera.look({ yaw: 0, pitch: -10, held: true }, 1 / 60);
    camera.update(ORIGIN, 0, 1 / 60, clear);
    expect(camera.position.y).toBeGreaterThan(CHASE_CAMERA.targetHeight);
    camera.look({ yaw: 0, pitch: 20, held: true }, 1 / 60);
    camera.update(ORIGIN, 0, 1 / 60, clear);
    expect(gap(camera)).toBeGreaterThan(1);
  });

  it('widens the view and moves closer with speed, and returns to normal', () => {
    const camera = new ChaseCamera(CHASE_CAMERA);
    const ride = (pace: number): void => {
      for (let frame = 0; frame < 240; frame += 1) {
        camera.update(ORIGIN, 0, 1 / 60, clear, pace);
      }
    };
    camera.snap(ORIGIN, 0);
    expect(camera.fov).toBe(CHASE_CAMERA.fov);
    ride(1);
    expect(camera.fov).toBeCloseTo(CHASE_CAMERA.fastFov, 3);
    expect(gap(camera)).toBeCloseTo(CHASE_CAMERA.distance * CHASE_CAMERA.fastReach, 1);
    // Downhill can be faster than top speed.
    ride(1.4);
    expect(camera.fov).toBeCloseTo(CHASE_CAMERA.fastFov, 3);
    ride(0);
    expect(camera.fov).toBeCloseTo(CHASE_CAMERA.fov, 3);
    expect(gap(camera)).toBeCloseTo(CHASE_CAMERA.distance, 1);
  });

  it('never changes the view without a pace, as for reduced motion', () => {
    const camera = new ChaseCamera(CHASE_CAMERA);
    camera.snap(ORIGIN, 0);
    camera.update({ x: 0, y: 0, z: 14 }, 0, 1, clear);
    expect(camera.fov).toBe(CHASE_CAMERA.fov);
  });
});
