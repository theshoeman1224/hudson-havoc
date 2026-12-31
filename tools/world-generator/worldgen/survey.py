"""Replaces guesses with measurements from survey/measure.py."""

from dataclasses import replace
from math import hypot
from typing import Any

from .geometry import Point, Polygon, clean_ring
from .osm import Area, Building, Features, Road, Roof


def apply_survey(features: Features, survey: dict[str, Any]) -> Features:
    roads = [_measured_road(road, survey["streets"].get(str(road.id))) for road in features.roads]
    buildings = []
    for building in features.buildings:
        found = survey["buildings"].get(str(building.id), {})
        if found.get("gone"):
            features.skipped.append(f"way {building.id}: the building no longer stands")
            continue
        dx, dz = found.get("move", (0, 0))
        moved = replace(building, ring=[(x + dx, z + dz) for x, z in building.ring])
        buildings.append(_measured_building(moved, found))
    for index, extra in enumerate(survey["extraBuildings"]):
        ring = clean_ring([(x, z) for x, z in extra["ring"]])
        buildings.append(_measured_building(Building(_EXTRA_BUILDING - index, ring, 0), extra))
    pavement = [
        Area(_PAVEMENT - index, "parking", [(x, z) for x, z in ring])
        for index, ring in enumerate(survey["pavement"])
    ]
    return replace(features, roads=roads, buildings=buildings, areas=features.areas + pavement)


# Ids of things that OpenStreetMap does not have, out of the way of those in map.json.
_EXTRA_BUILDING = -100_000
_PAVEMENT = -200_000


def _measured_building(building: Building, found: dict[str, Any]) -> Building:
    if "height" not in found:
        return building
    roof = None
    if "ridge" in found and not building.is_canopy:
        roof = Roof(found["ridge"], found["along"], found["middle"])
    return replace(building, height=found["height"], roof=roof, roof_color=found.get("color"))


def _measured_road(road: Road, found: dict[str, float] | None) -> Road:
    if not found:
        return road
    return replace(road, line=shifted(road.line, found["offset"]), width=found["width"])


def shifted(line: list[Point], left: float) -> list[Point]:
    """The line, moved to its left by some meters."""
    result: Polygon = []
    for index, (x, z) in enumerate(line):
        before, after = line[max(index - 1, 0)], line[min(index + 1, len(line) - 1)]
        dx, dz = after[0] - before[0], after[1] - before[1]
        length = hypot(dx, dz) or 1
        result.append((x - dz / length * left, z + dx / length * left))
    return result
