"""Downloads what measure.py needs: python3 survey/download.py <map name>

Both sources are in the public domain: laser scans of the USGS 3D Elevation Program, and aerial
photos of the USGS National Map. Around 250 MB per square kilometer, kept in
the folder .downloads, which is not under version control.
"""

import json
import re
import sys
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from math import ceil, log, pi, radians, tan
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parents[1]))

from worldgen.chunks import MapArea  # noqa: E402
from worldgen.maps import download_folder, map_config  # noqa: E402
from worldgen.projection import LocalProjection  # noqa: E402

SCANS = "https://s3-us-west-2.amazonaws.com/usgs-lidar-public"
PHOTOS = "https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPPlus/ImageServer/exportImage"
MARGIN = 10.0
# Points lie about half a meter apart at this depth.
DEPTH = 11
# Photos are asked for in squares of about this many meters, 800 x 800 pixels each.
PHOTO_METERS = 300.0
Bounds = tuple[float, float, float, float]


def get(url: str) -> bytes:
    request = urllib.request.Request(url, headers={"User-Agent": "map-import-script/1.0"})
    for attempt in range(6):
        try:
            with urllib.request.urlopen(request, timeout=60) as response:
                return response.read()
        except OSError:
            if attempt == 5:
                raise
            time.sleep(4 * (attempt + 1))
    raise AssertionError


def mercator_bounds(config: dict) -> Bounds:
    projection = LocalProjection(config["origin"]["lat"], config["origin"]["lon"])
    area = MapArea(config["chunkSize"], **config["area"])
    size = area.chunk_size

    def corner(x: float, z: float) -> tuple[float, float]:
        lat, lon = projection.to_geographic(x, z)
        return 6378137 * radians(lon), 6378137 * log(tan(pi / 4 + radians(lat) / 2))

    low = corner(area.west * size - MARGIN, area.south * size - MARGIN)
    high = corner(
        (area.west + area.columns) * size + MARGIN, (area.south + area.rows) * size + MARGIN
    )
    return *low, *high


def scan_nodes(root: str, bounds: Bounds) -> list[str]:
    """Names of the parts of a scan ("entwine point tile" format) that touch the area."""
    cube = json.loads(get(f"{root}/ept.json"))["bounds"]
    size = cube[3] - cube[0]

    def touches(name: str) -> bool:
        depth, column, row, _ = map(int, name.split("-"))
        edge = size / 2**depth
        west, south = cube[0] + column * edge, cube[1] + row * edge
        return (
            west <= bounds[2] and west + edge >= bounds[0] and south <= bounds[3] and south + edge >= bounds[1]
        )

    found, waiting = [], ["0-0-0-0"]
    while waiting:
        for name, count in json.loads(get(f"{root}/ept-hierarchy/{waiting.pop()}.json")).items():
            if not re.fullmatch(r"\d+-\d+-\d+-\d+", name):
                raise ValueError(f"not a part of a scan: {name}")
            if touches(name) and int(name.split("-")[0]) <= DEPTH:
                (waiting if count == -1 else found).append(name)
    return found


def main(name: str) -> None:
    config = json.loads(map_config(name).read_text())
    folder = download_folder(name)
    west, south, east, north = bounds = mercator_bounds(config)
    jobs: list[tuple[str, Path]] = []
    for scan in config["survey"]["scans"]:
        if not re.fullmatch(r"\w+", scan):
            raise ValueError(f"not the name of a scan: {scan}")
        root = f"{SCANS}/{scan}"
        jobs += [(f"{root}/ept-data/{n}.laz", folder / "scans" / scan / f"{n}.laz") for n in scan_nodes(root, bounds)]
    area = MapArea(config["chunkSize"], **config["area"])
    columns = ceil(area.columns * area.chunk_size / PHOTO_METERS)
    rows = ceil(area.rows * area.chunk_size / PHOTO_METERS)
    width, height = (east - west) / columns, (north - south) / rows
    for column in range(columns):
        for row in range(rows):
            box = west + column * width, south + row * height, west + (column + 1) * width, south + (row + 1) * height
            query = urllib.parse.urlencode(
                {
                    "bbox": ",".join(map(str, box)),
                    "bboxSR": 3857,
                    "imageSR": 3857,
                    "size": "800,800",
                    "format": "tiff",
                    "bandIds": "0,1,2,3",
                    "f": "image",
                }
            )
            jobs.append((f"{PHOTOS}?{query}", folder / "photos" / f"{column}_{row}.tif"))

    def download(job: tuple[str, Path]) -> None:
        url, path = job
        if not path.exists():
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(get(url))

    (folder / "bounds.json").parent.mkdir(parents=True, exist_ok=True)
    (folder / "bounds.json").write_text(json.dumps(bounds))
    with ThreadPoolExecutor(6) as pool:
        list(pool.map(download, jobs))
    print(f"{len(jobs)} files")


if __name__ == "__main__":
    main(sys.argv[1])
