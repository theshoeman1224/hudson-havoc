"""Gets the inputs of a map: python3 -m worldgen.fetch <map.json> [--osm saved-answer.json]

This is the only part that uses the network. It is run by hand, rarely: the results are kept beside
the map, and neither the game nor the tests ever ask these services. The Overpass service allows
occasional manual queries only, so pass a saved answer with --osm where possible.
"""

import argparse
import json
import struct
import sys
import urllib.parse
import urllib.request
from dataclasses import dataclass
from typing import Any

from .chunks import MapArea
from .maps import download_folder, map_config, map_names
from .projection import LocalProjection

OVERPASS = "https://overpass-api.de/api/interpreter"
ELEVATION = "https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer"
_USER_AGENT = "map-import-script/1.0"
_MARGIN = 40.0
_SPACING = 4.0
# Everything else, such as names, addresses and contact details, stays out of the project.
_KEPT_TAGS = (
    "amenity",
    "area",
    "bridge",
    "building",
    "building:levels",
    "covered",
    "height",
    "highway",
    "natural",
    "oneway",
    "parking",
    "tunnel",
    "width",
)


@dataclass(frozen=True)
class Bounds:
    south: float
    west: float
    north: float
    east: float

    @staticmethod
    def around(area: MapArea, projection: LocalProjection, margin: float) -> "Bounds":
        size = area.chunk_size
        west, east = area.west * size - margin, (area.west + area.columns) * size + margin
        south, north = area.south * size - margin, (area.south + area.rows) * size + margin
        corners = [projection.to_geographic(x, z) for x in (west, east) for z in (south, north)]
        lats, lons = zip(*corners)
        return Bounds(*(round(v, 6) for v in (min(lats), min(lons), max(lats), max(lons))))

    def contains(self, lat: float, lon: float) -> bool:
        return self.south <= lat <= self.north and self.west <= lon <= self.east


def osm_query(bounds: Bounds) -> str:
    box = f"{bounds.south},{bounds.west},{bounds.north},{bounds.east}"
    kinds = "way[highway];way[building];way[natural=water];way[amenity=parking];"
    relations = "relation[building];relation[natural=water];"
    return f"[out:json][timeout:60][bbox:{box}];({kinds}{relations});out geom;"


def trim_osm(answer: dict[str, Any], bounds: Bounds) -> dict[str, Any]:
    """Keeps only what the generator reads, and only near the map."""
    elements = []
    for element in sorted(answer["elements"], key=lambda item: (item["type"], item["id"])):
        tags = {key: value for key, value in element.get("tags", {}).items() if key in _KEPT_TAGS}
        is_used = (
            "highway" in tags
            or "building" in tags
            or tags.get("natural") == "water"
            or tags.get("amenity") == "parking"
        )
        if not is_used:
            continue
        if element["type"] == "way":
            geometry = [{"lat": node["lat"], "lon": node["lon"]} for node in element["geometry"]]
            if any(bounds.contains(node["lat"], node["lon"]) for node in geometry):
                elements.append(
                    {"type": "way", "id": element["id"], "tags": tags, "geometry": geometry}
                )
        elif element["type"] == "relation":
            box = element["bounds"]
            is_near = (
                box["minlat"] <= bounds.north
                and box["maxlat"] >= bounds.south
                and box["minlon"] <= bounds.east
                and box["maxlon"] >= bounds.west
            )
            if is_near:
                members = [
                    {
                        "role": member["role"],
                        "geometry": [{"lat": n["lat"], "lon": n["lon"]} for n in member["geometry"] if n],
                    }
                    for member in element.get("members", [])
                    if member["type"] == "way" and member.get("geometry")
                ]
                elements.append(
                    {"type": "relation", "id": element["id"], "tags": tags, "members": members}
                )
    return {
        "copyright": "© OpenStreetMap contributors, Open Database License (ODbL) 1.0",
        "timestamp": answer["osm3s"]["timestamp_osm_base"],
        "elements": elements,
    }


def read_elevation(raw: bytes, bounds: Bounds, columns: int, rows: int) -> dict[str, Any]:
    """Reads little-endian floats, north to south; each is the height of a cell's center."""
    count = columns * rows
    # A bit mask of the missing cells may follow; those cells are caught by their value.
    if len(raw) < count * 4:
        raise ValueError(f"expected {count * 4} bytes of elevations, got {len(raw)}")
    values = struct.unpack(f"<{count}f", raw[: count * 4])
    lat_step = (bounds.north - bounds.south) / rows
    lon_step = (bounds.east - bounds.west) / columns
    return {
        "south": bounds.south + lat_step / 2,
        "west": bounds.west + lon_step / 2,
        "latStep": lat_step,
        "lonStep": lon_step,
        "rows": [
            [round(value, 2) for value in values[row * columns : (row + 1) * columns]]
            for row in reversed(range(rows))
        ],
    }


def _request(url: str, data: bytes | None = None) -> bytes:
    request = urllib.request.Request(url, data, {"User-Agent": _USER_AGENT})
    with urllib.request.urlopen(request, timeout=120) as response:
        return response.read()


def main(arguments: list[str]) -> int:
    parser = argparse.ArgumentParser(description="Gets the inputs of a map.")
    parser.add_argument("map", choices=map_names())
    parser.add_argument(
        "--saved", action="store_true", help="use overpass.json from the download folder of the map"
    )
    options = parser.parse_args(arguments)
    config_path = map_config(options.map)
    config = json.loads(config_path.read_text())
    folder, inputs = config_path.parent, config["inputs"]
    projection = LocalProjection(config["origin"]["lat"], config["origin"]["lon"])
    area = MapArea(config["chunkSize"], **config["area"])
    bounds = Bounds.around(area, projection, _MARGIN)

    if options.saved:
        answer = json.loads((download_folder(options.map) / "overpass.json").read_text())
    else:
        query = urllib.parse.urlencode({"data": osm_query(bounds)}).encode()
        answer = json.loads(_request(OVERPASS, query))
    trimmed = trim_osm(answer, bounds)
    lines = ",\n".join(
        json.dumps(element, separators=(",", ":"), ensure_ascii=False) for element in trimmed["elements"]
    )
    head = json.dumps({**trimmed, "elements": []}, indent=1, ensure_ascii=False)
    (folder / inputs["osm"]).write_text(head.replace("[]", f"[\n{lines}\n]") + "\n")

    columns = round((area.columns * area.chunk_size + 2 * _MARGIN) / _SPACING)
    rows = round((area.rows * area.chunk_size + 2 * _MARGIN) / _SPACING)
    query = urllib.parse.urlencode(
        {
            "bbox": f"{bounds.west},{bounds.south},{bounds.east},{bounds.north}",
            "bboxSR": 4326,
            "imageSR": 4326,
            "size": f"{columns},{rows}",
            "format": "bsq",
            "pixelType": "F32",
            "interpolation": "RSP_BilinearInterpolation",
            # Otherwise the service stretches the area until its cells are square in degrees.
            "adjustAspectRatio": "false",
            "f": "image",
        }
    )
    grid = read_elevation(_request(f"{ELEVATION}/exportImage?{query}"), bounds, columns, rows)
    (folder / inputs["elevation"]).write_text(json.dumps(grid, separators=(",", ":")) + "\n")
    print(f"{len(trimmed['elements'])} map elements, {columns} x {rows} elevations")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
