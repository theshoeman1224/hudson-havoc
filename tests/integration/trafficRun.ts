import { readFileSync } from 'node:fs';
import { SIMULATION, TRAFFIC } from '../../src/config/gameConfig';
import { createRandom } from '../../src/core/random';
import { FORMAT_VERSION } from '../../src/geography/mapData';
import { parseLaneGraph, type LaneGraph } from '../../src/traffic/laneGraph';
import { TrafficSimulation, type Vehicle } from '../../src/traffic/trafficSimulation';
import { VEHICLES } from '../../src/traffic/vehicles';

export function readLanes(root: string, mapId: string): LaneGraph {
  const read = (path: string): unknown =>
    JSON.parse(readFileSync(new URL(`../../${root}/${path}`, import.meta.url), 'utf8'));
  const { lanes } = read(`world/${mapId}/manifest.json`) as { lanes: string };
  return parseLaneGraph(read(`assets/world/${mapId}/${lanes}`), FORMAT_VERSION);
}

export function createTraffic(
  graph: LaneGraph,
  options: { limit?: number; seed?: number; isOpen?: (x: number, z: number) => boolean } = {},
): TrafficSimulation {
  return new TrafficSimulation({
    graph,
    config: TRAFFIC,
    limit: options.limit ?? 28,
    random: createRandom(options.seed ?? 1),
    stepSeconds: SIMULATION.stepSeconds,
    isOpen: options.isOpen ?? (() => true),
  });
}

type Corner = readonly [x: number, z: number];

function outline({ kind, track }: Vehicle, shrink: number): Corner[] {
  const { length, width, overhang, wheelbase } = VEHICLES[kind];
  const { position, rotation: q } = track.current;
  const heading = Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y));
  const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
  const front = overhang + wheelbase / 2 - shrink;
  const back = front + shrink * 2 - length;
  const side = width / 2 - shrink;
  return (
    [
      [front, side],
      [front, -side],
      [back, -side],
      [back, side],
    ] as const
  ).map(([along, across]) => [
    position.x + sin * along + cos * across,
    position.z + cos * along - sin * across,
  ]);
}

/** Whether two vehicles overlap by more than a scratch (separating axis test). */
export function overlap(a: Vehicle, b: Vehicle, shrink = 0.1): boolean {
  if (Math.abs(a.track.current.position.y - b.track.current.position.y) > 3) return false;
  const shapes = [outline(a, shrink), outline(b, shrink)] as const;
  return shapes.every((shape) =>
    shape.every(([x, z], index) => {
      const [u, w] = shape[(index + 1) % 4] ?? [0, 0];
      const axis = [w - z, x - u] as const;
      const [[minA, maxA], [minB, maxB]] = shapes.map((corners) => {
        const along = corners.map(([p, q]) => p * axis[0] + q * axis[1]);
        return [Math.min(...along), Math.max(...along)] as const;
      }) as unknown as readonly [readonly [number, number], readonly [number, number]];
      return maxA > minB && maxB > minA;
    }),
  );
}
