"""Lines painted on the wide streets. Made up from their width, as the map data has no lines."""

from math import hypot

from .geometry import Point
from .osm import Road
from .survey import shifted

MARKED = ("primary", "secondary", "tertiary")
_LINE = 0.18
# Two lines side by side in the middle, a little bolder than real ones so that they stay visible far away.
_CENTER_LINE = 0.15
_CENTER_GAP = 0.17
_EDGE = 0.7
_NARROWEST = 7.5
_STEP = 3.0
_JUNCTION_GAP = 9.0
# Shorter pieces are lanes that part at a junction.
_SHORTEST = 45.0


def markings_of(roads: list[Road]) -> list[tuple[str, list[Point], float]]:
    """Layer, line and width of each stretch."""
    marked = [road for road in roads if _is_marked(road)]
    others = [road for road in roads if road.kind == "road" and road not in marked]
    junctions = _junctions(marked)
    mouths = [(road.line[end], road.width / 2 + 1.5) for road in others for end in (0, -1)]
    result = []
    for road in marked:
        half = road.width / 2
        center = (_CENTER_GAP + _CENTER_LINE) / 2
        lines = [("yellow", side * center, _CENTER_LINE) for side in (-1, 1)]
        lines += [("white", side * (half - _EDGE), _LINE) for side in (-1, 1)]
        for layer, offset, width in lines:
            gaps = [(point, _JUNCTION_GAP) for point in junctions]
            if layer == "white":
                gaps += [(point, reach + half) for point, reach in mouths if _is_beside(point, road, half)]
            for stretch in _stretches(shifted(road.line, offset), gaps):
                result.append((layer, stretch, width))
    return result


def _junctions(marked: list[Road]) -> list[Point]:
    # Lines stop where three or more ends meet.
    ends: dict[tuple[int, int], int] = {}
    for road in marked:
        for index, (x, z) in enumerate(road.line):
            key = round(x / 3), round(z / 3)
            ends[key] = ends.get(key, 0) + (1 if index in (0, len(road.line) - 1) else 2)
    return [(x * 3.0, z * 3.0) for (x, z), count in ends.items() if count >= 3]


def _is_marked(road: Road) -> bool:
    length = sum(hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(road.line, road.line[1:]))
    return road.highway in MARKED and road.width >= _NARROWEST and length >= _SHORTEST


def _is_beside(point: Point, road: Road, half: float) -> bool:
    return any(hypot(point[0] - x, point[1] - z) < half + 3 for x, z in _dense(road.line))


def _dense(line: list[Point]) -> list[Point]:
    points = [line[0]]
    for (ax, az), (bx, bz) in zip(line, line[1:]):
        count = max(round(hypot(bx - ax, bz - az) / _STEP), 1)
        points += [(ax + (bx - ax) * i / count, az + (bz - az) * i / count) for i in range(1, count + 1)]
    return points


def _stretches(line: list[Point], gaps: list[tuple[Point, float]]) -> list[list[Point]]:
    result: list[list[Point]] = [[]]
    for x, z in _dense(line):
        if any(hypot(x - gx, z - gz) < reach for (gx, gz), reach in gaps):
            result.append([])
        else:
            result[-1].append((x, z))
    return [_straightened(stretch) for stretch in result if len(stretch) > 1]


def _straightened(points: list[Point]) -> list[Point]:
    """Drops points in the middle of straight stretches."""
    kept = points[:1]
    for before, point, after in zip(points, points[1:], points[2:]):
        turn = (point[0] - before[0]) * (after[1] - point[1]) - (point[1] - before[1]) * (after[0] - point[0])
        if abs(turn) > 0.01:
            kept.append(point)
    return kept + points[-1:]
