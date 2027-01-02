"""The outside of buildings, from their outline and what is known about the roof."""

from collections.abc import Callable
from math import cos, hypot, sin

from .geometry import Point, clean_ring, clip_convex, distance_to_ring, is_inside, triangulate
from .osm import Building, Roof

Corner = tuple[float, float, float]
Triangle = tuple[Corner, Corner, Corner]
_FOUNDATION = 1.5
_FAR = 1000.0
_SLAB = 0.9
_POST = 0.2
_POST_INSET = 1.6


def base_of(building: Building, ground_at: Callable[[float, float], float]) -> float:
    """Heights of a building count from the middle of the ground around it."""
    ground = [ground_at(x, z) for x, z in building.ring]
    return (min(ground) + max(ground)) / 2


def shell_of(building: Building, ground_at: Callable[[float, float], float]) -> list[Triangle]:
    if building.is_canopy:
        return _canopy(building, ground_at)
    ring, roof = building.ring, building.roof
    base = base_of(building, ground_at)
    bottom = min(ground_at(x, z) for x, z in ring) - _FOUNDATION
    # On a slope, even the highest corner of the ground stays below the roof.
    lowest = max(ground_at(x, z) for x, z in ring) + 1.8
    along = (cos(roof.along), sin(roof.along)) if roof else (1.0, 0.0)

    def across(point: Point) -> float:
        return point[1] * along[0] - point[0] * along[1] - (roof.middle if roof else 0)

    half = max(abs(across(point)) for point in ring)

    def top(point: Point) -> float:
        height = building.height
        if roof:
            height += (roof.ridge - building.height) * (1 - abs(across(point)) / half)
        return max(base + height, lowest)

    triangles: list[Triangle] = []
    for a, b in zip(ring, ring[1:] + ring[:1]):
        if is_seam(ring, a, b):
            continue
        points = [a, b]
        if roof and across(a) * across(b) < 0:
            share = across(a) / (across(a) - across(b))
            points.insert(1, (a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share))
        for c, d in zip(points, points[1:]):
            low, right = (c[0], bottom, c[1]), (d[0], bottom, d[1])
            high = d[0], top(d), d[1]
            triangles += [(low, right, high), (low, high, (c[0], top(c), c[1]))]
    triangles.extend(_roof_triangles(ring, roof, along, top))
    return triangles


def _roof_triangles(
    ring: list[Point], roof: Roof | None, along: Point, top: Callable[[Point], float]
) -> list[Triangle]:
    triangles: list[Triangle] = []
    halves = [[(-_FAR, 0.0), (_FAR, 0.0), (_FAR, _FAR), (-_FAR, _FAR)], [(-_FAR, -_FAR), (_FAR, -_FAR), (_FAR, 0.0), (-_FAR, 0.0)]]
    sides = []
    if roof:
        middle = -along[1] * roof.middle, along[0] * roof.middle
        sides = [
            [
                (middle[0] + u * along[0] - v * along[1], middle[1] + u * along[1] + v * along[0])
                for u, v in side
            ]
            for side in halves
        ]
    for indices in triangulate(ring):
        piece = [ring[index] for index in indices]
        parts = [piece]
        if sides:
            parts = [clean_ring(clip_convex(piece, side)) for side in sides]
        for part in parts:
            corners = [(x, top((x, z)), z) for x, z in part]
            triangles += [
                (corners[0], corners[i], corners[i + 1]) for i in range(1, len(corners) - 1)
            ]
    return triangles


def is_seam(ring: list[Point], a: Point, b: Point) -> bool:
    """Whether an edge only joins a courtyard to the outline: it runs both ways."""
    return any(c == b and d == a for c, d in zip(ring, ring[1:] + ring[:1]))


def _canopy(building: Building, ground_at: Callable[[float, float], float]) -> list[Triangle]:
    """A slab on posts, open on all sides."""
    ring = building.ring
    top = base_of(building, ground_at) + building.height
    triangles = _prism(ring, top - _SLAB, top)
    under = [(x, top - _SLAB, z) for x, z in ring]
    triangles += [(under[c], under[b], under[a]) for a, b, c in triangulate(ring)]
    center = sum(x for x, _ in ring) / len(ring), sum(z for _, z in ring) / len(ring)
    for x, z in ring:
        distance = hypot(center[0] - x, center[1] - z)
        share = _POST_INSET * 1.4 / distance
        post = x + (center[0] - x) * share, z + (center[1] - z) * share
        if distance > 2 * _POST_INSET and is_inside(post, ring) and distance_to_ring(post, ring) > 0.5:
            triangles += _prism(_square(post, _POST), ground_at(*post) - 0.3, top - _SLAB)
    return triangles + _pumps(ring, center, ground_at)


def _pumps(
    ring: list[Point], center: Point, ground_at: Callable[[float, float], float]
) -> list[Triangle]:
    a, b = max(
        zip(ring, ring[1:] + ring[:1]), key=lambda edge: hypot(edge[1][0] - edge[0][0], edge[1][1] - edge[0][1])
    )
    length = hypot(b[0] - a[0], b[1] - a[1])
    if length < 9:
        return []
    u = (b[0] - a[0]) / length, (b[1] - a[1]) / length
    triangles: list[Triangle] = []
    for share in (-0.22, 0.22):
        x, z = center[0] + u[0] * length * share, center[1] + u[1] * length * share
        ground = ground_at(x, z)
        # Across the canopy: a low island with a pump on it.
        for along, across, high in ((0.6, 1.5, 0.15), (0.3, 0.5, 1.7)):
            corners = [(-along, -across), (along, -across), (along, across), (-along, across)]
            island = [(x + p * u[0] - q * u[1], z + p * u[1] + q * u[0]) for p, q in corners]
            triangles += _prism(island, ground - 0.3, ground + high)
    return triangles


def _square(point: Point, half: float) -> list[Point]:
    x, z = point
    return [(x - half, z - half), (x + half, z - half), (x + half, z + half), (x - half, z + half)]


def _prism(ring: list[Point], low: float, high: float) -> list[Triangle]:
    triangles: list[Triangle] = []
    for (ax, az), (bx, bz) in zip(ring, ring[1:] + ring[:1]):
        triangles += [
            ((ax, low, az), (bx, low, bz), (bx, high, bz)),
            ((ax, low, az), (bx, high, bz), (ax, high, az)),
        ]
    for a, b, c in triangulate(ring):
        triangles.append(tuple((ring[i][0], high, ring[i][1]) for i in (a, b, c)))
    return triangles
