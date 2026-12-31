"""Builds a map: python3 -m worldgen.build <name> [--check]"""

import argparse
import hashlib
import json
import sys
from pathlib import Path
from typing import Any

from .chunks import FORMAT_VERSION, LAYERS, ChunkBuilder, MapArea, chunk_id
from .elevation import ElevationGrid
from .geometry import is_inside
from .lanes import lanes_of
from .maps import map_config, map_names
from .osm import read_features
from .projection import LocalProjection
from .survey import apply_survey
from .terrain import Terrain


def _encode(value: Any) -> bytes:
    return (json.dumps(value, separators=(",", ":"), sort_keys=True) + "\n").encode()


def build_map(config_path: Path) -> tuple[dict[str, bytes], list[str]]:
    """Returns the generated files by path, and notes about what was left out."""
    config = json.loads(config_path.read_text())
    folder = config_path.parent
    projection = LocalProjection(config["origin"]["lat"], config["origin"]["lon"])
    osm = json.loads((folder / config["inputs"]["osm"]).read_text())
    elevation = ElevationGrid.load(folder / config["inputs"]["elevation"])
    corrections = config.get("corrections", {})
    excluded = set(corrections.get("exclude", {}).get("ids", []))
    known = {element["id"] for element in osm["elements"]}
    if excluded - known:
        raise ValueError(f"corrections name unknown ids: {sorted(excluded - known)}")
    osm["elements"] = [element for element in osm["elements"] if element["id"] not in excluded]

    for addition in corrections.get("add", []):
        if addition["id"] >= 0:
            raise ValueError("additions need negative ids, which OpenStreetMap never uses")
        nodes = [projection.to_geographic(x, z) for x, z in addition["line"]]
        geometry = [{"lat": lat, "lon": lon} for lat, lon in nodes]
        osm["elements"].append({**addition, "type": "way", "geometry": geometry})

    features = read_features(osm, projection)
    survey = None
    mapped = features.roads
    if "survey" in config["inputs"]:
        survey = json.loads((folder / config["inputs"]["survey"]).read_text())
        features = apply_survey(features, survey)
    base = elevation.at(projection.lat, projection.lon)

    def natural(x: float, z: float) -> float:
        return elevation.at(*projection.to_geographic(x, z)) - base

    area = MapArea(config["chunkSize"], **config["area"])
    terrain = Terrain(config["terrainStep"], natural, features.roads)
    houses = {int(house_id): options for house_id, options in config.get("houses", {}).items()}
    clearings = [[(x, z) for x, z in ring] for ring in config.get("clearings", [])]
    trees = survey and [
        tree for tree in survey["trees"] if not any(is_inside((tree[0], tree[1]), c) for c in clearings)
    ]
    builder = ChunkBuilder(area, terrain, features, config["seed"], houses, trees)

    files: dict[str, bytes] = {}
    entries = []
    lowest, highest = [], []
    for column, row in area.chunks():
        chunk = builder.build(column, row)
        data = _encode(chunk)
        name = f"{chunk_id(column, row)}-{hashlib.sha256(data).hexdigest()[:10]}.json"
        files[f"assets/world/{config['id']}/{name}"] = data
        lowest.append(min(chunk["heights"]))
        highest.append(max(chunk["heights"]))
        entries.append(
            {"id": chunk["id"], "column": column, "row": row, "file": name, "bytes": len(data)}
        )
    lanes = _encode(
        {"version": FORMAT_VERSION, **lanes_of(mapped, features.roads, terrain.height_at, area.contains)}
    )
    lanes_name = f"lanes-{hashlib.sha256(lanes).hexdigest()[:10]}.json"
    files[f"assets/world/{config['id']}/{lanes_name}"] = lanes
    spawn = config["spawn"]
    if not area.contains(spawn["x"], spawn["z"], 5):
        raise ValueError("the spawn point is outside the map")
    files[f"world/{config['id']}/manifest.json"] = _encode(
        {
            "version": FORMAT_VERSION,
            "id": config["id"],
            "name": config["name"],
            "origin": {**config["origin"], "elevation": round(base, 2)},
            "projection": "transverse Mercator, WGS 84, scale 1 at the origin; x east, z north",
            "chunkSize": config["chunkSize"],
            "terrainStep": config["terrainStep"],
            "layers": list(LAYERS),
            "lowest": min(lowest) / 100,
            "highest": max(highest) / 100,
            "spawn": {**spawn, "y": round(terrain.height_at(spawn["x"], spawn["z"]), 2)},
            "attribution": config["attribution"],
            "sources": config["sources"],
            "lanes": lanes_name,
            "chunks": entries,
        }
    )
    return files, features.skipped


def _existing(output: Path, map_id: str) -> dict[str, Path]:
    folders = output / "assets/world" / map_id, output / "world" / map_id
    return {
        path.relative_to(output).as_posix(): path
        for folder in folders
        if folder.is_dir()
        for path in folder.glob("*.json")
    }


def write_map(config_path: Path, output: Path, check: bool = False) -> int:
    """Brings the files in `output` up to date, or only compares them. Returns an exit code."""
    files, notes = build_map(config_path)
    existing = _existing(output, json.loads(config_path.read_text())["id"])
    stale = sorted(set(existing) - set(files))
    changed = sorted(
        name for name, data in files.items() if name not in existing or existing[name].read_bytes() != data
    )
    if check:
        for name in stale + changed:
            print(f"out of date: {name}")
        return 1 if stale or changed else 0
    for name in stale:
        existing[name].unlink()
    for name in changed:
        path = output / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(files[name])
    for note in notes:
        print(note)
    total = sum(map(len, files.values()))
    print(f"{len(files)} files, {total / 1024:.0f} KB; {len(changed)} written, {len(stale)} removed")
    return 0


def main(arguments: list[str]) -> int:
    parser = argparse.ArgumentParser(description="Builds a map for the game.")
    parser.add_argument("map", choices=map_names())
    parser.add_argument("--check", action="store_true", help="only compare with the existing files")
    options = parser.parse_args(arguments)
    return write_map(map_config(options.map), Path(__file__).parents[3] / "public", options.check)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
