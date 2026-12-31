"""Finds the maps of this folder by name, so that no command takes a path to read or write."""

from pathlib import Path

_ROOT = Path(__file__).parents[1]


def map_names() -> list[str]:
    return sorted(path.parent.name for path in (_ROOT / "maps").glob("*/map.json"))


def map_config(name: str) -> Path:
    for path in (_ROOT / "maps").glob("*/map.json"):
        if path.parent.name == name:
            return path
    raise ValueError(f"unknown map {name!r}; there are: {', '.join(map_names())}")


def download_folder(name: str) -> Path:
    """Large downloads that are only needed to measure a map again. Not under version control."""
    return _ROOT / ".downloads" / map_config(name).parent.name
