"""Plane geometry on (x, z) points. Counterclockwise seen from above, with north up, is positive."""

from math import cos, hypot, pi, sin

Point = tuple[float, float]
Polygon = list[Point]
_EPSILON = 1e-9


def signed_area(polygon: Polygon) -> float:
    total = 0.0
    for (ax, az), (bx, bz) in zip(polygon, polygon[1:] + polygon[:1]):
        total += ax * bz - bx * az
    return total / 2


def cross(o: Point, a: Point, b: Point) -> float:
    return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])


def clean_ring(points: list[Point], tolerance: float = 0.05) -> Polygon:
    """Drops repeated and needless points, and turns the ring counterclockwise."""
    ring: Polygon = []
    for point in points:
        if not ring or hypot(point[0] - ring[-1][0], point[1] - ring[-1][1]) > tolerance:
            ring.append(point)
    while len(ring) > 1 and hypot(ring[0][0] - ring[-1][0], ring[0][1] - ring[-1][1]) <= tolerance:
        ring.pop()
    changed = True
    while changed and len(ring) > 3:
        changed = False
        for index, point in enumerate(ring):
            before, after = ring[index - 1], ring[(index + 1) % len(ring)]
            width = hypot(after[0] - before[0], after[1] - before[1])
            if abs(cross(before, point, after)) <= tolerance * max(width, tolerance):
                del ring[index]
                changed = True
                break
    if len(ring) < 3:
        return []
    return ring if signed_area(ring) > 0 else ring[::-1]


def clip_convex(subject: Polygon, clip: Polygon) -> Polygon:
    """The part of a convex polygon inside another one (Sutherland-Hodgman)."""
    result = subject
    for a, b in zip(clip, clip[1:] + clip[:1]):
        if not result:
            return []
        source, result = result, []
        for index, point in enumerate(source):
            previous = source[index - 1]
            side, previous_side = cross(a, b, point), cross(a, b, previous)
            if (side >= 0) != (previous_side >= 0):
                share = previous_side / (previous_side - side)
                result.append(
                    (
                        previous[0] + (point[0] - previous[0]) * share,
                        previous[1] + (point[1] - previous[1]) * share,
                    )
                )
            if side >= 0:
                result.append(point)
    return result if len(result) >= 3 and signed_area(result) > _EPSILON else []


def is_inside(point: Point, polygon: Polygon) -> bool:
    x, z = point
    inside = False
    for (ax, az), (bx, bz) in zip(polygon, polygon[1:] + polygon[:1]):
        if (az > z) != (bz > z) and x < (bx - ax) * (z - az) / (bz - az) + ax:
            inside = not inside
    return inside


def distance_to_segment(point: Point, a: Point, b: Point) -> float:
    dx, dz = b[0] - a[0], b[1] - a[1]
    length2 = dx * dx + dz * dz
    share = 0.0
    if length2 > 0:
        share = ((point[0] - a[0]) * dx + (point[1] - a[1]) * dz) / length2
        share = min(max(share, 0.0), 1.0)
    return hypot(point[0] - a[0] - share * dx, point[1] - a[1] - share * dz)


def distance_to_ring(point: Point, polygon: Polygon) -> float:
    return min(distance_to_segment(point, a, b) for a, b in zip(polygon, polygon[1:] + polygon[:1]))


def crosses_itself(polygon: Polygon) -> bool:
    edges = list(zip(polygon, polygon[1:] + polygon[:1]))
    for index, (a, b) in enumerate(edges):
        for other in range(index + 2, len(edges)):
            if index == 0 and other == len(edges) - 1:
                continue  # Neighbors that share the first corner.
            c, d = edges[other]
            if (cross(a, b, c) > 0) != (cross(a, b, d) > 0) and (cross(c, d, a) > 0) != (
                cross(c, d, b) > 0
            ):
                return True
    return False


def triangulate(polygon: Polygon) -> list[tuple[int, int, int]]:
    """Cuts a simple counterclockwise polygon into triangles (ear clipping)."""
    left = list(range(len(polygon)))
    triangles: list[tuple[int, int, int]] = []
    while len(left) > 3:
        for position, index in enumerate(left):
            before, after = left[position - 1], left[(position + 1) % len(left)]
            a, b, c = polygon[before], polygon[index], polygon[after]
            if cross(a, b, c) <= _EPSILON:
                continue
            blocked = any(
                cross(a, b, polygon[other]) >= 0
                and cross(b, c, polygon[other]) >= 0
                and cross(c, a, polygon[other]) >= 0
                for other in left
                # A seam to a hole passes the same corners twice.
                if other not in (before, index, after) and polygon[other] not in (a, b, c)
            )
            if not blocked:
                triangles.append((before, index, after))
                del left[position]
                break
        else:
            raise ValueError("not a simple polygon")
    triangles.append((left[0], left[1], left[2]))
    return triangles


def join_hole(outer: Polygon, hole: Polygon) -> Polygon:
    """One outline around a ring with a hole: a seam leads to the hole and back."""
    hole = hole[::-1] if signed_area(hole) > 0 else hole
    pairs = sorted(
        (hypot(a[0] - b[0], a[1] - b[1]), i, j) for i, a in enumerate(outer) for j, b in enumerate(hole)
    )
    edges = [*zip(outer, outer[1:] + outer[:1]), *zip(hole, hole[1:] + hole[:1])]
    for _, i, j in pairs:
        a, b = outer[i], hole[j]
        is_free = not any(
            (cross(a, b, c) > 0) != (cross(a, b, d) > 0) and (cross(c, d, a) > 0) != (cross(c, d, b) > 0)
            for c, d in edges
            if a not in (c, d) and b not in (c, d)
        )
        if is_free:
            return outer[: i + 1] + hole[j:] + hole[: j + 1] + outer[i:]
    raise ValueError("no way to the hole")


def road_pieces(line: list[Point], width: float, sides: int = 12) -> list[Polygon]:
    """Convex pieces that cover a line with round corners and ends."""
    half = width / 2
    pieces: list[Polygon] = []
    for (ax, az), (bx, bz) in zip(line, line[1:]):
        length = hypot(bx - ax, bz - az)
        if length < _EPSILON:
            continue
        nx, nz = -(bz - az) / length * half, (bx - ax) / length * half
        pieces.append([(ax - nx, az - nz), (bx - nx, bz - nz), (bx + nx, bz + nz), (ax + nx, az + nz)])
    for x, z in line:
        pieces.append(
            [
                (x + cos(2 * pi * side / sides) * half, z + sin(2 * pi * side / sides) * half)
                for side in range(sides)
            ]
        )
    return pieces
