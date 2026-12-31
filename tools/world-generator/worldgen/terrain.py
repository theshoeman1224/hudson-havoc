"""One height grid for the whole map, so that neighboring chunks always share their edge."""

from collections import defaultdict
from math import ceil, floor, hypot
from typing import Callable

from .geometry import Point, distance_to_segment
from .osm import Road

_SAMPLE_SPACING = 4.0
# Heights are averaged along roads within this distance, which also smooths junctions.
_SMOOTH_RADIUS = 14.0
# The ground is level across a road up to this far beyond its edge, then blends into the slope.
_SHOULDER = 1.5
_BLEND = 8.0
_BUCKET = 32.0


class RoadIndex:
    """Finds roads near a point without looking at all of them."""

    def __init__(self, roads: list[Road], reach: float) -> None:
        self._reach = reach
        self._segments: dict[tuple[int, int], list[tuple[Point, Point, float]]] = defaultdict(list)
        for road in roads:
            for a, b in zip(road.line, road.line[1:]):
                margin = reach + road.width / 2
                for column in _buckets(min(a[0], b[0]) - margin, max(a[0], b[0]) + margin):
                    for row in _buckets(min(a[1], b[1]) - margin, max(a[1], b[1]) + margin):
                        self._segments[column, row].append((a, b, road.width / 2))

    def distance_to_edge(self, point: Point) -> float | None:
        """Meters to the nearest road edge, negative on a road, or None beyond the reach."""
        key = floor(point[0] / _BUCKET), floor(point[1] / _BUCKET)
        distances = [
            distance_to_segment(point, a, b) - half for a, b, half in self._segments.get(key, [])
        ]
        nearest = min(distances, default=None)
        return nearest if nearest is not None and nearest <= self._reach else None


def _buckets(low: float, high: float) -> range:
    return range(floor(low / _BUCKET), floor(high / _BUCKET) + 1)


class Terrain:
    """Heights at multiples of `step`; each cell is split from its southwest to northeast corner."""

    def __init__(self, step: float, natural: Callable[[float, float], float], roads: list[Road]) -> None:
        self.step = step
        self._natural = natural
        self._index = RoadIndex(roads, _SHOULDER + _BLEND)
        self._samples: dict[tuple[int, int], list[tuple[float, float]]] = defaultdict(list)
        self._sample_heights: dict[tuple[float, float], float] = {}
        self._cache: dict[tuple[int, int], int] = {}
        for road in roads:
            for (ax, az), (bx, bz) in zip(road.line, road.line[1:]):
                count = max(ceil(hypot(bx - ax, bz - az) / _SAMPLE_SPACING), 1)
                for index in range(count + 1):
                    share = index / count
                    x, z = ax + (bx - ax) * share, az + (bz - az) * share
                    self._samples[floor(x / _BUCKET), floor(z / _BUCKET)].append((x, z))

    def corner_cm(self, column: int, row: int) -> int:
        """Height of a grid point in whole centimeters, exactly as it is stored."""
        key = column, row
        if key not in self._cache:
            self._cache[key] = round(self._graded(column * self.step, row * self.step) * 100)
        return self._cache[key]

    def height_at(self, x: float, z: float) -> float:
        """Height of the drawn and ridden surface, in meters."""
        column, row = floor(x / self.step), floor(z / self.step)
        dx, dz = x / self.step - column, z / self.step - row
        southwest = self.corner_cm(column, row)
        northeast = self.corner_cm(column + 1, row + 1)
        if dx >= dz:
            southeast = self.corner_cm(column + 1, row)
            height = southwest + (southeast - southwest) * dx + (northeast - southeast) * dz
        else:
            northwest = self.corner_cm(column, row + 1)
            height = southwest + (northwest - southwest) * dz + (northeast - northwest) * dx
        return height / 100

    def _graded(self, x: float, z: float) -> float:
        natural = self._natural(x, z)
        edge = self._index.distance_to_edge((x, z))
        if edge is None:
            return natural
        total = weights = 0.0
        # Wide roads: look far enough to find samples on the center line.
        reach = _SMOOTH_RADIUS + max(edge, 0)
        for column in _buckets(x - reach, x + reach):
            for row in _buckets(z - reach, z + reach):
                for px, pz in self._samples.get((column, row), []):
                    weight = max(1 - hypot(px - x, pz - z) / reach, 0) ** 2
                    if weight > 0:
                        total += weight * self._sample_height(px, pz)
                        weights += weight
        if weights == 0:
            return natural
        share = min(max(1 - (edge - _SHOULDER) / _BLEND, 0), 1)
        share = share * share * (3 - 2 * share)
        return natural + (total / weights - natural) * share

    def _sample_height(self, x: float, z: float) -> float:
        if (x, z) not in self._sample_heights:
            self._sample_heights[x, z] = self._natural(x, z)
        return self._sample_heights[x, z]
