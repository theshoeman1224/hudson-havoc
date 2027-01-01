"""Reads OpenStreetMap data (Overpass JSON with inline geometry) into plain features."""

from dataclasses import dataclass
from typing import Any

from .geometry import Point, Polygon, clean_ring, crosses_itself, join_hole
from .projection import LocalProjection

# Carriageway widths in meters, used unless the data has a plausible width.
ROAD_WIDTHS = {
    "motorway": 12.0,
    "trunk": 11.0,
    "primary": 10.0,
    "secondary": 9.0,
    "tertiary": 8.0,
    "unclassified": 7.0,
    "residential": 7.0,
    "living_street": 6.0,
    "service": 4.5,
}
# Slip roads are narrow versions of their street.
_LINK_WIDTH = 6.0
ROAD_WIDTHS |= {f"{kind}_link": _LINK_WIDTH for kind in ("motorway", "trunk", "primary", "secondary", "tertiary")}
PATH_WIDTHS = {"footway": 2.0, "path": 2.0, "cycleway": 3.0, "pedestrian": 4.0}
STOREY_HEIGHT = 3.2


@dataclass(frozen=True)
class Road:
    id: int
    kind: str  # "road" or "path"
    line: list[Point]
    width: float
    # Has houses along it, unlike a path or a driveway.
    is_street: bool = False
    # The value of the tag in the source data.
    highway: str = ""
    # 1 along the line, -1 against it, 0 for both ways.
    oneway: int = 0
    is_bridge: bool = False


@dataclass(frozen=True)
class Roof:
    """A pitched roof. The ridge runs at `middle` meters to the left of the origin."""

    ridge: float
    # Direction of the ridge in radians, counterclockwise from east.
    along: float
    middle: float


@dataclass(frozen=True)
class Building:
    id: int
    ring: Polygon
    # Up to the eaves, if there is a pitched roof.
    height: float
    roof: Roof | None = None
    roof_color: str | None = None
    # Open on all sides, like above fuel pumps.
    is_canopy: bool = False


@dataclass(frozen=True)
class Area:
    id: int
    kind: str  # "parking" or "water"
    ring: Polygon


@dataclass(frozen=True)
class Features:
    roads: list[Road]
    buildings: list[Building]
    areas: list[Area]
    # What was left out, and why.
    skipped: list[str]


def _number(text: str | None) -> float | None:
    try:
        return float((text or "").replace(" m", "").strip())
    except ValueError:
        return None


def _building_height(tags: dict[str, str], ring_id: int) -> float:
    height = _number(tags.get("height"))
    if height and 2 <= height <= 80:
        return height
    levels = _number(tags.get("building:levels"))
    if levels and 1 <= levels <= 25:
        return levels * STOREY_HEIGHT + 1
    if tags.get("building") in ("garage", "shed", "carport", "garages"):
        return 3.2
    # Unknown: one or two storeys, always the same for the same building.
    return 5.2 if ring_id % 3 == 0 else 7.4


def _oneway(tags: dict[str, str]) -> int:
    value = tags.get("oneway", "no")
    if value == "-1":
        return -1
    is_circle = tags.get("junction") in ("roundabout", "circular")
    return 1 if value in ("yes", "1", "true") or is_circle or tags.get("highway") == "motorway" else 0


def _area_kind(tags: dict[str, str]) -> str | None:
    if tags.get("amenity") == "parking" and tags.get("parking", "surface") == "surface":
        return "parking"
    return "water" if tags.get("natural") == "water" else None


def _joined_ring(relation: dict[str, Any], projection: LocalProjection) -> Polygon:
    """One outline for a building with courtyards, or nothing if it is more complicated."""
    rings: dict[str, list[Polygon]] = {"outer": [], "inner": []}
    for member in relation.get("members", []):
        points = [projection.to_local(node["lat"], node["lon"]) for node in member["geometry"]]
        ring = clean_ring(points)
        if member["role"] not in rings or not ring or points[0] != points[-1] or crosses_itself(ring):
            return []
        rings[member["role"]].append(ring)
    if len(rings["outer"]) != 1:
        return []
    joined = rings["outer"][0]
    for hole in rings["inner"]:
        joined = join_hole(joined, hole)
    return joined


def read_features(data: dict[str, Any], projection: LocalProjection) -> Features:
    result = Features([], [], [], [])
    # Sorted, so that the order of a download never changes the output.
    ways = sorted(
        (element for element in data["elements"] if element["type"] == "way"),
        key=lambda element: element["id"],
    )
    for way in ways:
        way_id, tags = way["id"], way.get("tags", {})
        points = [projection.to_local(node["lat"], node["lon"]) for node in way.get("geometry", [])]
        if tags.get("highway"):
            _read_highway(result, way_id, tags, points)
        else:
            _read_outline(result, way_id, tags, points)
    for element in data["elements"]:
        if element["type"] == "relation":
            ring = _joined_ring(element, projection)
            tags = element.get("tags", {})
            if ring and tags.get("building", "no") != "no":
                height = _building_height(tags, element["id"])
                result.buildings.append(Building(element["id"], ring, height))
            else:
                result.skipped.append(f"relation {element['id']}: this multipolygon is not supported")
    result.skipped.sort()
    return result


def _read_highway(result: Features, way_id: int, tags: dict[str, str], points: list[Point]) -> None:
    highway = tags["highway"]
    width = ROAD_WIDTHS.get(highway) or PATH_WIDTHS.get(highway)
    hidden = tags.get("tunnel", "no") != "no" or tags.get("covered", "no") != "no"
    if width is None or hidden or len(points) < 2 or tags.get("area") == "yes":
        result.skipped.append(f"way {way_id}: highway={highway} is not drawn")
        return
    tagged = _number(tags.get("width"))
    if tagged and 1.5 <= tagged <= 30:
        width = tagged
    kind = "road" if highway in ROAD_WIDTHS else "path"
    is_street = kind == "road" and highway != "service"
    result.roads.append(
        Road(
            way_id,
            kind,
            points,
            width,
            is_street,
            highway,
            _oneway(tags),
            is_bridge=tags.get("bridge", "no") != "no",
        )
    )


def _read_outline(result: Features, way_id: int, tags: dict[str, str], points: list[Point]) -> None:
    ring = clean_ring(points)
    kind = _area_kind(tags)
    is_building = tags.get("building", "no") != "no"
    if (is_building or kind) and crosses_itself(ring):
        result.skipped.append(f"way {way_id}: the outline crosses itself")
        return
    if is_building:
        if ring:
            is_canopy = tags["building"] in ("roof", "carport")
            height = _building_height(tags, way_id)
            result.buildings.append(Building(way_id, ring, height, is_canopy=is_canopy))
        else:
            result.skipped.append(f"way {way_id}: building without an area")
    elif kind and ring:
        result.areas.append(Area(way_id, kind, ring))
