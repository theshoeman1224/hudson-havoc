"""An invented map around 10 N, 20 E, used by the Python and the TypeScript tests.

Run `python3 -m tests.fixture` in tools/world-generator to rebuild tests/fixtures/world.
"""

import json
import sys
import tempfile
from math import cos, sin
from pathlib import Path
from typing import Any

from worldgen.build import main
from worldgen.projection import LocalProjection

OUTPUT = Path(__file__).parents[3] / "tests/fixtures/world"
ORIGIN = {"lat": 10.0, "lon": 20.0}
PROJECTION = LocalProjection(ORIGIN["lat"], ORIGIN["lon"])

ADDED = {"id": -1, "tags": {"highway": "service", "width": "3"}, "line": [[6, 10], [6, 27]]}
CONFIG: dict[str, Any] = {
    "id": "fixture",
    "name": "Invented test map",
    "origin": ORIGIN,
    "chunkSize": 64,
    "terrainStep": 4,
    "area": {"west": -1, "south": -1, "columns": 3, "rows": 3},
    "seed": 7,
    "spawn": {"x": 30, "z": -50, "heading": 0},
    "inputs": {"osm": "osm.json", "elevation": "elevation.json"},
    "corrections": {"exclude": {"reason": "test", "ids": [99]}, "add": [ADDED]},
    "attribution": [{"text": "Invented data", "url": "https://example.com/"}],
    "sources": [{"name": "Invented data", "license": "none"}],
}


def way(way_id: int, tags: dict[str, str], points: list[tuple[float, float]]) -> dict[str, Any]:
    geometry = []
    for x, z in points:
        lat, lon = PROJECTION.to_geographic(x, z)
        geometry.append({"lat": lat, "lon": lon})
    return {"type": "way", "id": way_id, "tags": tags, "geometry": geometry}


def closed(points: list[tuple[float, float]]) -> list[tuple[float, float]]:
    return points + points[:1]


OSM: dict[str, Any] = {
    "elements": [
        way(1, {"highway": "residential"}, [(30, -200), (30, 10), (45, 60), (45, 200)]),
        way(2, {"highway": "tertiary"}, [(-200, 10), (30, 10), (200, 20)]),
        way(3, {"highway": "footway"}, [(-40, -40), (-10, 10)]),
        # An L-shaped building, clockwise on purpose, and a plain one.
        way(
            10,
            {"building": "yes", "building:levels": "3"},
            closed([(60, -40), (60, -20), (80, -20), (80, -30), (70, -30), (70, -40)]),
        ),
        way(11, {"building": "house", "height": "6 m"}, closed([(0, 30), (12, 30), (12, 40), (0, 40)])),
        way(20, {"amenity": "parking"}, closed([(55, 30), (85, 30), (85, 50), (55, 50)])),
        way(21, {"natural": "water"}, closed([(-50, 60), (-20, 55), (-15, 85), (-45, 95)])),
        way(99, {"building": "yes"}, closed([(28, -20), (34, -20), (34, -14), (28, -14)])),
    ]
}


def hills(x: float, z: float) -> float:
    return 50 + 6 * sin(x / 40) + 5 * cos(z / 30) + x * 0.02


def elevation(reach: float = 160, count: int = 81) -> dict[str, Any]:
    south, west = PROJECTION.to_geographic(-reach, -reach)
    north, east = PROJECTION.to_geographic(reach, reach)
    lat_step, lon_step = (north - south) / (count - 1), (east - west) / (count - 1)
    rows = [
        [
            round(hills(*PROJECTION.to_local(south + row * lat_step, west + column * lon_step)), 3)
            for column in range(count)
        ]
        for row in range(count)
    ]
    return {"south": south, "west": west, "latStep": lat_step, "lonStep": lon_step, "rows": rows}


def write_inputs(folder: Path, osm: dict[str, Any] = OSM, **changes: Any) -> Path:
    (folder / "osm.json").write_text(json.dumps(osm))
    (folder / "elevation.json").write_text(json.dumps(elevation()))
    path = folder / "map.json"
    path.write_text(json.dumps({**CONFIG, **changes}))
    return path


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as name:
        sys.exit(main([str(write_inputs(Path(name))), "--output", str(OUTPUT), *sys.argv[1:]]))
