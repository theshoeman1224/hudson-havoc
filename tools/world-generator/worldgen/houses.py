"""Houses modeled by hand on top of their outline. Chosen by id under `houses` in map.json."""

from collections.abc import Callable
from dataclasses import dataclass
from math import hypot

from .facades import Opening
from .geometry import Point
from .osm import Building

Corner = tuple[float, float, float]
Triangle = tuple[Corner, Corner, Corner]

_FOUNDATION = 1.5
_FLOOR = 2.7
_EAVES = 5.4
_RIDGE = 8.2
_ROOF_OVERHANG = 0.35
# The upper floor stands out over the front door.
_JETTY = 0.4
_WINDOW = (1.05, 1.5)
_DOOR = (1.0, 2.1)
_DOOR_SHARE = 0.505
_STEP = (1.8, 0.9, 0.2)
_BOARD = 0.45


@dataclass(frozen=True)
class House:
    triangles: list[Triangle]
    openings: list[Opening]


def garrison(
    building: Building,
    ground_at: Callable[[float, float], float],
    street_distance: Callable[[Point], float | None],
) -> House:
    """Two storeys, the upper one standing out, below a pitched roof with its ridge along the street."""
    ring = building.ring
    if len(ring) != 4:
        raise ValueError(f"way {building.id}: this model needs an outline with four corners")

    def to_street(index: int) -> float:
        a, b = ring[index], ring[(index + 1) % 4]
        distance = street_distance(((a[0] + b[0]) / 2, (a[1] + b[1]) / 2))
        return 1e6 if distance is None else distance

    front = min(range(4), key=to_street)
    # Seen from the street: left and right front corner, then the right rear one.
    left, right, rear = (ring[(front + index) % 4] for index in range(3))
    width, depth = _distance(left, right), _distance(right, rear)
    u = (right[0] - left[0]) / width, (right[1] - left[1]) / width
    v = -u[1], u[0]
    floor = max(ground_at(x, z) for x, z in ring)
    bottom = min(ground_at(x, z) for x, z in ring) - _FOUNDATION

    def at(along: float, up: float, inwards: float) -> Corner:
        return (
            left[0] + u[0] * along + v[0] * inwards,
            floor + up,
            left[1] + u[1] * along + v[1] * inwards,
        )

    triangles: list[Triangle] = []

    def quad(a: Corner, b: Corner, c: Corner, d: Corner) -> None:
        """Corners run counterclockwise, seen from outside."""
        triangles.extend([(a, b, c), (a, c, d)])

    def box(u0: float, u1: float, y0: float, y1: float, v0: float, v1: float, back: bool = True) -> None:
        """The walls of a box; the back one can be left out."""
        quad(at(u0, y0, v0), at(u1, y0, v0), at(u1, y1, v0), at(u0, y1, v0))
        quad(at(u1, y0, v0), at(u1, y0, v1), at(u1, y1, v1), at(u1, y1, v0))
        if back:
            quad(at(u1, y0, v1), at(u0, y0, v1), at(u0, y1, v1), at(u1, y1, v1))
        quad(at(u0, y0, v1), at(u0, y0, v0), at(u0, y1, v0), at(u0, y1, v1))

    box(0, width, bottom - floor, _FLOOR, 0, depth)
    box(0, width, _FLOOR, _EAVES, -_JETTY, depth)
    quad(at(0, _FLOOR, 0), at(width, _FLOOR, 0), at(width, _FLOOR, -_JETTY), at(0, _FLOOR, -_JETTY))

    middle = (depth - _JETTY) / 2
    for along, turned in ((0.0, True), (width, False)):
        low, high, ridge = at(along, _EAVES, -_JETTY), at(along, _EAVES, depth), at(along, _RIDGE, middle)
        triangles.append((high, low, ridge) if turned else (low, high, ridge))
    pitch = (_RIDGE - _EAVES) / (middle + _JETTY)
    over = _ROOF_OVERHANG
    edge = _EAVES - over * pitch
    for eave, reverse in ((-_JETTY - over, False), (depth + over, True)):
        corners = [at(-over, edge, eave), at(width + over, edge, eave)]
        corners += [at(width + over, _RIDGE, middle), at(-over, _RIDGE, middle)]
        if reverse:
            corners.reverse()
        a, b, c, d = corners
        quad(a, b, c, d)
        # The underside of the overhang.
        quad(d, c, b, a)

    step_width, step_depth, step_height = _STEP
    door = _DOOR_SHARE * width
    door_ground = ground_at(*_flat(at(door, 0, 0))) - floor
    u0, u1, v0 = door - step_width / 2, door + step_width / 2, -step_depth
    box(u0, u1, door_ground - 0.5, step_height, v0, 0, back=False)
    top = [at(u, step_height, v) for u, v in ((u0, v0), (u1, v0), (u1, 0), (u0, 0))]
    quad(*top)

    openings = _garrison_panels(at, u, v, width, depth)
    return House(triangles, openings)


def _garrison_panels(
    at: Callable[[float, float, float], Corner], u: Point, v: Point, width: float, depth: float
) -> list[Opening]:
    openings: list[Opening] = []

    def panel(kind: str, share: float, up: float, size: tuple[float, float], side: str, out: float = 0) -> None:
        along, wall, normal = {
            "front": (share * width, -out, (-v[0], -v[1])),
            "back": (share * width, depth + out, v),
            "left": (-out, share * depth, (-u[0], -u[1])),
            "right": (width + out, share * depth, u),
        }[side]
        x, y, z = at(along, up, wall)
        openings.append(Opening(kind, x, y, z, normal, *size))

    for share in (0.18, 0.345, 0.67, 0.835):
        panel("window", share, _FLOOR + 0.75, _WINDOW, "front", _JETTY)
        panel("window", share, 0.75, _WINDOW, "front")
    panel("white-door", _DOOR_SHARE, _STEP[2], _DOOR, "front")
    # Sides and back are guesses.
    for up in (0.75, _FLOOR + 0.75):
        for share in (0.25, 0.75):
            panel("window", share, up, _WINDOW, "left")
            panel("window", share, up, _WINDOW, "right")
        for share in (0.2, 0.5, 0.8):
            panel("window", share, up, _WINDOW, "back")
    for storey, out in ((0, 0.0), (1, _JETTY)):
        base = storey * _FLOOR
        for index in range(int(_FLOOR / _BOARD)):
            up = base + index * _BOARD
            panel("siding", 0.5, up, (width, 0.03), "front", out)
            for side, length in (("left", depth), ("right", depth), ("back", width)):
                panel("siding", 0.5, up, (length, 0.03), side)
    panel("trim", 0.5, _FLOOR, (width, 0.16), "front", _JETTY)
    panel("trim", 0.5, _EAVES - 0.2, (width, 0.2), "front", _JETTY)
    for corner in (0.08 / width, 1 - 0.08 / width):
        panel("trim", corner, 0, (0.16, _FLOOR), "front")
        panel("trim", corner, _FLOOR, (0.16, _FLOOR), "front", _JETTY)
    return openings


def _distance(a: Point, b: Point) -> float:
    return hypot(b[0] - a[0], b[1] - a[1])


def _flat(corner: Corner) -> Point:
    return corner[0], corner[2]


MODELS = {"garrison": garrison}
