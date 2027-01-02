"""Invented windows and doors. The map data only has outlines."""

from collections.abc import Callable
from dataclasses import dataclass
from math import hypot

from .geometry import Point, signed_area
from .osm import Building
from .shells import base_of, is_seam

# What an opening can be; the index is what the chunk stores.
KINDS = ("window", "door", "garage", "white-door", "trim", "siding")
_STOREY = 2.7
_WINDOW = (1.1, 1.3)
_DOOR = (1.0, 2.1)
_GARAGE = (2.4, 2.1)
_SILL = 1.0
_WINDOW_SPACING = 2.8
_CORNER_GAP = 0.4
# Anything smaller is a garage or a shed.
_HOUSE_AREA = 45.0


@dataclass(frozen=True)
class Opening:
    kind: str
    # Middle of the lower edge.
    x: float
    y: float
    z: float
    # Points out of the wall; its length is 1.
    normal: Point
    width: float
    height: float


@dataclass(frozen=True)
class _Wall:
    a: Point
    b: Point
    length: float
    normal: Point

    def at(self, share: float) -> Point:
        return (
            self.a[0] + (self.b[0] - self.a[0]) * share,
            self.a[1] + (self.b[1] - self.a[1]) * share,
        )


def _walls(building: Building) -> list[_Wall]:
    walls = []
    ring = building.ring
    for a, b in zip(ring, ring[1:] + ring[:1]):
        if is_seam(ring, a, b):
            continue
        length = hypot(b[0] - a[0], b[1] - a[1])
        # The ring is counterclockwise, so the outside is to the right.
        walls.append(_Wall(a, b, length, ((b[1] - a[1]) / length, (a[0] - b[0]) / length)))
    return walls


def openings_of(
    building: Building,
    ground_at: Callable[[float, float], float],
    street_distance: Callable[[Point], float | None],
) -> list[Opening]:
    if building.is_canopy:
        return []
    walls = _walls(building)
    floor = min(base_of(building, ground_at) + 0.3, max(ground_at(x, z) for x, z in building.ring))
    is_house = signed_area(building.ring) >= _HOUSE_AREA
    door_kind, door_size = ("door", _DOOR) if is_house else ("garage", _GARAGE)

    def to_street(wall: _Wall) -> tuple[float, float]:
        x, z = wall.at(0.5)
        distance = street_distance((x + wall.normal[0], z + wall.normal[1]))
        # Without a street nearby, the longest wall is the front.
        return (1e6 if distance is None else round(distance, 2), -wall.length)

    fronts = [wall for wall in walls if wall.length >= door_size[0] + 2 * _CORNER_GAP]
    front = min(fronts, key=to_street, default=None)
    # Windows end below the eaves; they may move down a little for that.
    highest = base_of(building, ground_at) + building.height - _WINDOW[1] - 0.2
    openings = []
    for wall in walls:
        count = int((wall.length - 2 * _CORNER_GAP) / _WINDOW_SPACING)
        if wall is front:
            # An odd number of places puts the door in the middle.
            count = max(count - (count + 1) % 2, 1)
            x, z = wall.at(0.5)
            openings.append(Opening(door_kind, x, ground_at(x, z), z, wall.normal, *door_size))
        if not is_house:
            continue
        openings.extend(_windows(wall, count, wall is front, floor, highest, building.height, ground_at))
    return openings


def _windows(
    wall: _Wall, count: int, is_front: bool, floor: float, highest: float, height: float,
    ground_at: Callable[[float, float], float],
) -> list[Opening]:
    openings = []
    for storey in range(max(int((height + 0.3) / _STOREY), 1)):
        for index in range(count):
            if is_front and storey == 0 and index == count // 2:
                continue
            x, z = wall.at((index + 0.5) / count)
            y = floor + storey * _STOREY + _SILL
            if y > highest + 0.7:
                continue
            y = min(y, highest)
            if y < ground_at(x, z) + 0.3:
                continue  # Below the ground of a slope.
            openings.append(Opening("window", x, y, z, wall.normal, *_WINDOW))
    return openings
