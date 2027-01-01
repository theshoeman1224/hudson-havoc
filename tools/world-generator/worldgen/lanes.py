"""Works out where traffic drives: one lane per direction of every street, and the turns between them.

Who gives way is made up from the kind of street; signs and lights in the source data are ignored.
"""

from collections import defaultdict
from collections.abc import Callable
from dataclasses import dataclass, field
from math import acos, atan2, ceil, cos, degrees, dist, hypot, pi, sin, sqrt
from typing import Any

from .geometry import Point
from .osm import Road
from .survey import shifted

# From quiet to busy; traffic on the busier street goes first. Speeds in m/s, for fun and not for law.
_SPEEDS = {
    "living_street": 6.0,
    "residential": 8.0,
    "unclassified": 9.0,
    "tertiary": 10.0,
    "secondary": 11.0,
    "primary": 12.0,
    "trunk": 13.0,
    "motorway": 14.0,
}
_RANKS = {kind: rank for rank, kind in enumerate(_SPEEDS)}
_STEP = 2.0
# Lanes stop this far before the edge of the map, and cars turn around there.
_MAP_EDGE = 14.0
_DEAD_END = 7.0
# A lane shorter than this is only part of a larger junction.
_SHORTEST = 14.0
_CONFLICT = 2.5
# Largest gap between the halves of a divided street.
_DIVIDED = 16.0
_SIDE_ACCELERATION = 2.2
_SLOWEST = 2.5
# How far the stored line may be off, in meters.
_TOLERANCE = 0.05
_STRAIGHT, _U_TURN = 35.0, 150.0


@dataclass
class _Piece:
    """A street between two junctions, both given as nodes."""

    line: list[Point]
    ends: list[Any]
    width: float
    highway: str
    oneway: bool
    trims: list[float] = field(default_factory=lambda: [0.0, 0.0])


@dataclass
class _Lane:
    line: list[Point]
    speed: float
    rank: int
    # The junction it leads to, and the piece of street it belongs to.
    start: Any
    end: Any
    piece: int


@dataclass
class _Turn:
    line: list[Point]
    speed: float
    origin: int
    to: int
    angle: float
    priority: int = 0
    conflicts: list[int] = field(default_factory=list)


def lanes_of(
    source: list[Road], roads: list[Road], height_at: Callable[[float, float], float], contains: Any
) -> dict[str, Any]:
    """`source` has the streets as they were mapped, where junctions share points exactly; `roads`
    has the same ones where they are drawn."""
    pieces = _pieces(source, roads, contains)
    kept, find = _merge_junctions(pieces)
    lanes: list[_Lane] = []
    for index, piece in enumerate(kept):
        line = _rounded(_trimmed(piece.line, *piece.trims))
        offset = _offset(piece)
        highway = piece.highway.removesuffix("_link")
        speed, rank = _SPEEDS[highway], _RANKS[highway]
        start, end = map(find, piece.ends)
        lanes.append(_Lane(shifted(line, -offset), speed, rank, start, end, index))
        if not piece.oneway:
            lanes.append(_Lane(shifted(line[::-1], -offset), speed, rank, end, start, index))
    turns = _turns(lanes)
    # A one-way street into a lot leads nowhere for traffic. Without it, the one before may not either.
    while len(open_ended := {turn.origin for turn in turns}) < len(lanes):
        lanes = [lane for index, lane in enumerate(lanes) if index in open_ended]
        turns = _turns(lanes)
    leaving: dict[int, list[int]] = defaultdict(list)
    for index, turn in enumerate(turns):
        leaving[turn.origin].append(index)

    def stored(line: list[Point]) -> list[int]:
        points = _thinned([(x, height_at(x, z), z) for x, z in _dense(line)])
        return [round(value * 100) for point in points for value in point]

    return {
        "lanes": [
            {"points": stored(lane.line), "speed": round(lane.speed * 100), "turns": leaving[index]}
            for index, lane in enumerate(lanes)
        ],
        "turns": [
            {
                "points": stored(turn.line),
                "speed": round(turn.speed * 100),
                "to": turn.to,
                "priority": turn.priority,
                "conflicts": turn.conflicts,
            }
            for turn in turns
        ],
    }


def _merge_junctions(pieces: list[_Piece]) -> tuple[list[_Piece], Callable[[Any], Any]]:
    arms: dict[Any, int] = defaultdict(int)
    widths: dict[Any, float] = defaultdict(float)
    for piece in pieces:
        for end in piece.ends:
            arms[end] += 1
            widths[end] = max(widths[end], piece.width)

    def setback(end: Any) -> float:
        if arms[end] == 1:
            return _DEAD_END
        return 1.0 if arms[end] == 2 else widths[end] / 2 + 3

    # Junctions close to each other become one.
    leader: dict[Any, Any] = {}

    def find(end: Any) -> Any:
        while end in leader:
            end = leader[end]
        return end

    kept: list[_Piece] = []
    for piece in pieces:
        piece.trims = [setback(end) for end in piece.ends]
        if _length(piece.line) - sum(piece.trims) >= _SHORTEST:
            kept.append(piece)
            continue
        first, second = map(find, piece.ends)
        # A short dead end is dropped.
        if first != second and 1 not in (arms[piece.ends[0]], arms[piece.ends[1]]):
            leader[first] = second
    _divide(kept, find)
    return kept, find


def _pieces(source: list[Road], roads: list[Road], contains: Any) -> list[_Piece]:
    drawn = {road.id: road for road in roads}
    streets = [road for road in source if road.is_street and road.id in drawn]

    uses: dict[tuple[int, int], int] = defaultdict(int)
    for road in streets:
        for index, point in enumerate(road.line):
            # An end always splits; a street that goes on under another id gets a joint there.
            uses[_node_key(point)] += 2 if index in (0, len(road.line) - 1) else 1
    pieces = []
    for road in streets:
        there = drawn[road.id]
        if len(there.line) != len(road.line):
            raise ValueError(f"way {road.id}: the drawn street has other points than its source")
        cuts = [index for index, point in enumerate(road.line) if uses[_node_key(point)] >= 2]
        pieces.extend(_split_street(road, there, cuts, contains))
    return pieces


def _node_key(point: Point) -> tuple[int, int]:
    return round(point[0] * 100), round(point[1] * 100)


def _split_street(road: Road, drawn: Road, cuts: list[int], contains: Any) -> list[_Piece]:
    pieces = []
    for first, last in zip(cuts, cuts[1:]):
        line = drawn.line[first : last + 1]
        ends = [_node_key(road.line[first]), _node_key(road.line[last])]
        if road.oneway < 0:
            line, ends = line[::-1], ends[::-1]
        for part, starts, stops in _inside(line, contains):
            # Where the map ends there is no junction, so each such end gets a name of its own.
            names = [
                ends[0] if starts else ("edge", road.id, first, _node_key(part[0])),
                ends[1] if stops else ("edge", road.id, first, _node_key(part[-1])),
            ]
            pieces.append(_Piece(part, names, drawn.width, road.highway, road.oneway != 0))
    return pieces


def _inside(line: list[Point], contains: Any) -> list[tuple[list[Point], bool, bool]]:
    """The parts of a line on the map, and whether they include its start and its end."""
    if all(contains(x, z, _MAP_EDGE) for x, z in line):
        return [(line, True, True)]
    points = _dense(line)
    runs: list[tuple[list[Point], bool, bool]] = []
    current: list[Point] = []
    for index, (x, z) in enumerate(points):
        if contains(x, z, _MAP_EDGE):
            current.append((x, z))
        if current and (index == len(points) - 1 or not contains(x, z, _MAP_EDGE)):
            starts, stops = current[0] == points[0], current[-1] == points[-1]
            if len(current) > 1:
                runs.append((current, starts, stops))
            current = []
    return runs


def _divide(pieces: list[_Piece], find: Callable[[Any], Any]) -> None:
    """Two streets side by side between the same junctions are the halves of a divided one."""
    pairs: dict[frozenset[Any], list[_Piece]] = defaultdict(list)
    for piece in pieces:
        pairs[frozenset(map(find, piece.ends))].append(piece)
    for ends, pair in pairs.items():
        if len(ends) != 2 or len(pair) != 2 or any(piece.oneway for piece in pair):
            continue
        middles = [_dense(piece.line)[len(_dense(piece.line)) // 2] for piece in pair]
        if dist(*middles) > _DIVIDED:
            continue
        for piece, here, there in zip(pair, middles, middles[::-1]):
            a, b = piece.line[0], piece.line[-1]
            # Traffic keeps to the right, so the other half has to be on the left.
            if (b[0] - a[0]) * (there[1] - here[1]) - (b[1] - a[1]) * (there[0] - here[0]) < 0:
                piece.line, piece.ends, piece.trims = piece.line[::-1], piece.ends[::-1], piece.trims[::-1]
            piece.oneway = True


def _offset(piece: _Piece) -> float:
    if piece.oneway and piece.width < 7:
        return 0
    return min(max(piece.width / 4, 1.35), 3.75)


def _turns(lanes: list[_Lane]) -> list[_Turn]:
    arriving: dict[Any, list[int]] = defaultdict(list)
    departing: dict[Any, list[int]] = defaultdict(list)
    for index, lane in enumerate(lanes):
        arriving[lane.end].append(index)
        departing[lane.start].append(index)
    result: list[_Turn] = []
    for junction, incoming in arriving.items():
        first = len(result)
        for origin in incoming:
            options = [_turn(lanes, origin, to) for to in departing[junction]]
            onward = [t for t in options if lanes[t.to].piece != lanes[origin].piece and abs(t.angle) < _U_TURN]
            result += onward or [t for t in options if lanes[t.to].piece == lanes[origin].piece]
        here = result[first:]
        _give_way(lanes, here)
        _record_conflicts(here, first)
    return result


def _record_conflicts(here: list[_Turn], first: int) -> None:
    for a, turn in enumerate(here):
        for b, other in enumerate(here):
            if a != b and (turn.origin == other.origin or _is_close(turn.line, other.line)):
                turn.conflicts.append(first + b)


def _turn(lanes: list[_Lane], origin: int, to: int) -> _Turn:
    before, after = lanes[origin], lanes[to]
    start, end = before.line[-1], after.line[0]
    heading, leaving = _direction(before.line[-2], start), _direction(end, after.line[1])
    angle = degrees((leaving - heading + pi) % (2 * pi) - pi)
    gap = dist(start, end)
    # Turning around needs a wide loop; anything else a gentle curve.
    reach = _DEAD_END if abs(angle) >= _U_TURN else gap * 0.4
    controls = (
        start,
        (start[0] + cos(heading) * reach, start[1] + sin(heading) * reach),
        (end[0] - cos(leaving) * reach, end[1] - sin(leaving) * reach),
        end,
    )
    count = max(ceil((gap + reach) / 1.2), 4)
    line = [_bezier(controls, index / count) for index in range(count + 1)]
    limit = min(before.speed, after.speed)
    if abs(angle) >= _U_TURN:
        return _Turn(line, _SLOWEST, origin, to, angle)
    radius = gap / max(2 * sin(abs(angle) * pi / 360), 1e-6)
    return _Turn(line, min(max(sqrt(_SIDE_ACCELERATION * radius), _SLOWEST), limit), origin, to, angle)


def _give_way(lanes: list[_Lane], turns: list[_Turn]) -> None:
    """Lower numbers go first: the busier street before the other, and straight on before turning."""
    top = max((lanes[turn.origin].rank for turn in turns), default=0)
    goes_on = {turn.origin for turn in turns if abs(turn.angle) < _STRAIGHT}
    for turn in turns:
        is_side = lanes[turn.origin].rank < top or turn.origin not in goes_on
        # Angles grow to the left.
        if abs(turn.angle) < _STRAIGHT:
            kind = 0
        else:
            kind = 1 if turn.angle < 0 else 2
        turn.priority = (3 if is_side else 0) + kind


def _is_close(first: list[Point], second: list[Point]) -> bool:
    return any(hypot(ax - bx, az - bz) < _CONFLICT for ax, az in first for bx, bz in second)


def _bezier(controls: tuple[Point, Point, Point, Point], t: float) -> Point:
    weights = (1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t**3
    return (
        sum(w * point[0] for w, point in zip(weights, controls)),
        sum(w * point[1] for w, point in zip(weights, controls)),
    )


def _direction(a: Point, b: Point) -> float:
    return atan2(b[1] - a[1], b[0] - a[0])


def _length(line: list[Point]) -> float:
    return sum(dist(a, b) for a, b in zip(line, line[1:]))


def _dense(line: list[Point]) -> list[Point]:
    points = [line[0]]
    for a, b in zip(line, line[1:]):
        count = max(ceil(dist(a, b) / _STEP), 1)
        points += [
            (a[0] + (b[0] - a[0]) * i / count, a[1] + (b[1] - a[1]) * i / count) for i in range(1, count)
        ]
        points.append(b)
    return points


def _trimmed(line: list[Point], start: float, end: float) -> list[Point]:
    """The line without its first and last meters."""
    for amount in (start, end):
        left = amount
        while len(line) > 2 and dist(line[0], line[1]) <= left:
            left -= dist(line[0], line[1])
            line = line[1:]
        share = left / (dist(line[0], line[1]) or 1)
        a, b = line[0], line[1]
        line = [(a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share), *line[1:]][::-1]
    return line


def _rounded(line: list[Point]) -> list[Point]:
    """Cuts corners a little, so that nobody turns on the spot."""
    result = line[:1]
    for before, corner, after in zip(line, line[1:], line[2:]):
        a, b = dist(before, corner), dist(corner, after)
        if a < 0.1 or b < 0.1:
            continue
        into = (corner[0] - before[0]) / a, (corner[1] - before[1]) / a
        out = (after[0] - corner[0]) / b, (after[1] - corner[1]) / b
        turn = acos(min(max(into[0] * out[0] + into[1] * out[1], -1), 1))
        if turn < 0.05:
            result.append(corner)
            continue
        cut = min(a / 3, b / 3, 4)
        start = corner[0] - into[0] * cut, corner[1] - into[1] * cut
        end = corner[0] + out[0] * cut, corner[1] + out[1] * cut
        for step in range(5):
            t = step / 4
            result.append(
                (
                    (1 - t) ** 2 * start[0] + 2 * t * (1 - t) * corner[0] + t * t * end[0],
                    (1 - t) ** 2 * start[1] + 2 * t * (1 - t) * corner[1] + t * t * end[1],
                )
            )
    return result + line[-1:]


def _thinned(points: list[tuple[float, float, float]]) -> list[tuple[float, float, float]]:
    """Drops points that lie on the line between others (Douglas-Peucker)."""
    keep = {0, len(points) - 1}
    waiting = [(0, len(points) - 1)]
    while waiting:
        first, last = waiting.pop()
        a, b = points[first], points[last]
        span = dist(a, b) or 1.0
        worst, where = _TOLERANCE, None
        for index in range(first + 1, last):
            p = points[index]
            share = sum((p[i] - a[i]) * (b[i] - a[i]) for i in range(3)) / span**2
            share = min(max(share, 0.0), 1.0)
            off = dist(p, tuple(a[i] + (b[i] - a[i]) * share for i in range(3)))
            if off > worst:
                worst, where = off, index
        if where is not None:
            keep.add(where)
            waiting += [(first, where), (where, last)]
    return [points[index] for index in sorted(keep)]
