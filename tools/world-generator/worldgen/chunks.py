"""Cuts features into square chunks. All stored lengths are whole centimeters."""

from collections import defaultdict
from dataclasses import dataclass
from math import floor
from random import Random
from typing import Any

from .facades import KINDS, openings_of
from .geometry import (
    Polygon,
    clip_convex,
    distance_to_ring,
    is_inside,
    road_pieces,
    triangulate,
)
from .houses import MODELS, House
from .markings import markings_of
from .osm import Building, Features
from .shells import Triangle, shell_of
from .terrain import RoadIndex, Terrain

FORMAT_VERSION = 4
# Drawn from bottom to top, each a little above the one before.
LAYERS = ("water", "parking", "path", "road", "white", "yellow")
_TREE_SPACING = 13
_TREE_SHARE = 0.4
_TREE_ROAD_GAP = 3.0
_TREE_BUILDING_GAP = 3.5
# Real trees may stand closer.
_TRUNK_GAP = 0.8
_SURFACE_CELL = 2
_BLOCK = 32.0
# What a surface cell can be; the index is what the chunk stores.
_SURFACES = ("grass", "road")


@dataclass(frozen=True)
class MapArea:
    """The map, as a range of whole chunks. Chunk (0, 0) has the origin at its southwest corner."""

    chunk_size: int
    west: int
    south: int
    columns: int
    rows: int

    def chunks(self) -> list[tuple[int, int]]:
        return [
            (column, row)
            for row in range(self.south, self.south + self.rows)
            for column in range(self.west, self.west + self.columns)
        ]

    def contains(self, x: float, z: float, margin: float = 0) -> bool:
        size = self.chunk_size
        return (
            self.west * size + margin <= x <= (self.west + self.columns) * size - margin
            and self.south * size + margin <= z <= (self.south + self.rows) * size - margin
        )


class _MeshBuilder:
    """Collects triangles and stores equal corners once."""

    def __init__(self, x: float, z: float) -> None:
        self._x, self._z = x, z
        self._corners: dict[tuple[int, int, int], int] = {}
        self.indices: list[int] = []

    def corner(self, x: float, y: float, z: float) -> int:
        key = round((x - self._x) * 100), round(y * 100), round((z - self._z) * 100)
        return self._corners.setdefault(key, len(self._corners))

    def triangle(self, a: int, b: int, c: int) -> None:
        # Rounding can flatten a sliver; physics engines dislike those.
        if a != b and b != c and c != a:
            self.indices += [a, b, c]

    def result(self) -> dict[str, list[int]]:
        return {"positions": [value for key in self._corners for value in key], "indices": self.indices}


def chunk_id(column: int, row: int) -> str:
    return f"{column}_{row}"


def _channels(color: str) -> int:
    """Turns "#rrggbb" into a number."""
    if len(color) != 7 or color[0] != "#":
        raise ValueError(f"not a color: {color}")
    return int(color[1:], 16)


def _hash(value: int) -> int:
    """Spreads similar ids apart, and never changes between Python versions."""
    return (value * 2654435761) % 2**32 >> 8


def _cells(low: float, high: float) -> tuple[int, int]:
    return floor((low - _TREE_BUILDING_GAP) / _BLOCK), floor((high + _TREE_BUILDING_GAP) / _BLOCK) + 1


class ChunkBuilder:
    def __init__(
        self,
        area: MapArea,
        terrain: Terrain,
        features: Features,
        seed: int,
        houses: dict[int, dict[str, Any]] | None = None,
        trees: list[list[float]] | None = None,
    ) -> None:
        if area.chunk_size % terrain.step:
            raise ValueError("the chunk size must be a multiple of the terrain step")
        self._area = area
        self._terrain = terrain
        self._seed = seed
        self._roads = RoadIndex(features.roads, 40.0)
        self._streets = RoadIndex([road for road in features.roads if road.is_street], 60.0)
        self._pieces: dict[str, dict[tuple[int, int], list[Polygon]]] = {
            layer: defaultdict(list) for layer in LAYERS
        }
        self._index_layers(features)
        # A building belongs to the chunk of its first corner, whole, even if it reaches over.
        self._buildings: dict[tuple[int, int], list[Building]] = defaultdict(list)
        blocked = [area_.ring for area_ in features.areas]
        for building in features.buildings:
            if all(area.contains(x, z, 1) for x, z in building.ring):
                self._buildings[self._chunk_of(*building.ring[0])].append(building)
                blocked.append(building.ring)
        self._index_blocked(blocked)
        self._real_trees: dict[tuple[int, int], list[list[float]]] | None = None
        if trees is not None:
            self._real_trees = defaultdict(list)
            for tree in trees:
                self._real_trees[self._chunk_of(tree[0], tree[1])].append(tree)
        self._houses: dict[int, House] = {}
        self._colors: dict[int, list[int]] = {}
        inside = {building.id: building for group in self._buildings.values() for building in group}
        for house_id, options in (houses or {}).items():
            if house_id not in inside:
                raise ValueError(f"no building with the id {house_id} for its model")
            if "model" in options:
                model = MODELS[options["model"]]
                self._houses[house_id] = model(
                    inside[house_id], terrain.height_at, self._streets.distance_to_edge
                )
            self._colors[house_id] = [_channels(options["wall"]), _channels(options["roof"])]

    def _index_layers(self, features: Features) -> None:
        for feature in features.areas:
            for a, b, c in triangulate(feature.ring):
                self._add_piece(feature.kind, [feature.ring[a], feature.ring[b], feature.ring[c]])
        for road in features.roads:
            for piece in road_pieces(road.line, road.width):
                self._add_piece(road.kind, piece)
        for layer, line, width in markings_of(features.roads):
            for piece in road_pieces(line, width, 4):
                self._add_piece(layer, piece)

    def _index_blocked(self, blocked: list[Polygon]) -> None:
        # Filed by position, since a map has thousands of trees.
        self._blocked: dict[tuple[int, int], list[Polygon]] = defaultdict(list)
        for ring in blocked:
            xs, zs = [x for x, _ in ring], [z for _, z in ring]
            for c in range(*_cells(min(xs), max(xs))):
                for r in range(*_cells(min(zs), max(zs))):
                    self._blocked[c, r].append(ring)

    def build(self, column: int, row: int) -> dict[str, Any]:
        size, step = self._area.chunk_size, self._terrain.step
        cells = int(size // step)
        first_column, first_row = column * cells, row * cells
        return {
            "version": FORMAT_VERSION,
            "id": chunk_id(column, row),
            "heights": [
                self._terrain.corner_cm(first_column + c, first_row + r)
                for r in range(cells + 1)
                for c in range(cells + 1)
            ],
            "layers": {layer: self._layer(layer, column, row) for layer in LAYERS},
            "buildings": self._building_mesh(column, row),
            "openings": self._openings(column, row),
            "trees": self._trees(column, row),
            "surface": self._surface(column, row),
        }

    def _blocked_near(self, x: float, z: float) -> list[Polygon]:
        return self._blocked.get((floor(x / _BLOCK), floor(z / _BLOCK)), [])

    def _chunk_of(self, x: float, z: float) -> tuple[int, int]:
        return floor(x / self._area.chunk_size), floor(z / self._area.chunk_size)

    def _add_piece(self, layer: str, piece: Polygon) -> None:
        """Files a convex piece under every terrain cell that it may touch."""
        step = self._terrain.step
        xs, zs = [x for x, _ in piece], [z for _, z in piece]
        for column in range(floor(min(xs) / step), floor(max(xs) / step) + 1):
            for row in range(floor(min(zs) / step), floor(max(zs) / step) + 1):
                self._pieces[layer][column, row].append(piece)

    def _layer(self, layer: str, column: int, row: int) -> dict[str, list[int]]:
        """Cuts pieces along the terrain triangles, so that they lie on the ground exactly."""
        size, step = self._area.chunk_size, self._terrain.step
        cells = int(size // step)
        mesh = _MeshBuilder(column * size, row * size)
        for r in range(row * cells, (row + 1) * cells):
            for c in range(column * cells, (column + 1) * cells):
                pieces = self._pieces[layer].get((c, r))
                if not pieces:
                    continue
                west, south, east, north = c * step, r * step, (c + 1) * step, (r + 1) * step
                for triangle in (
                    [(west, south), (east, south), (east, north)],
                    [(west, south), (east, north), (west, north)],
                ):
                    self._cover(mesh, triangle, pieces)
        return mesh.result()

    def _cover(self, mesh: _MeshBuilder, triangle: Polygon, pieces: list[Polygon]) -> None:
        parts = []
        for piece in pieces:
            part = clip_convex(triangle, piece)
            if part == triangle:
                # Completely covered; the other pieces would only be drawn on top of each other.
                parts = [part]
                break
            if part:
                parts.append(part)
        for part in parts:
            corners = [mesh.corner(x, self._terrain.height_at(x, z), z) for x, z in part]
            for index in range(1, len(corners) - 1):
                mesh.triangle(corners[0], corners[index], corners[index + 1])

    def _building_mesh(self, column: int, row: int) -> dict[str, Any]:
        size = self._area.chunk_size
        mesh = _MeshBuilder(column * size, row * size)
        # Runs of [id, look, number of indices, wall color, roof color]. A color is 0xrrggbb, or -1
        # if it is unknown; then the look picks one.
        parts: list[list[int]] = []
        for building in self._buildings.get((column, row), []):
            start = len(mesh.indices)
            colors = [-1, _channels(building.roof_color) if building.roof_color else -1]
            for triangle in self._shell(building):
                mesh.triangle(*(mesh.corner(*corner) for corner in triangle))
            part = [building.id, _hash(building.id) % 1000, len(mesh.indices) - start]
            parts.append(part + self._colors.get(building.id, colors))
        return {**mesh.result(), "parts": parts}

    def _shell(self, building: Building) -> list[Triangle]:
        house = self._houses.get(building.id)
        return house.triangles if house else shell_of(building, self._terrain.height_at)

    def _openings(self, column: int, row: int) -> list[int]:
        """Kind, x, y, z, outward direction (x and z, in thousandths), width and height for each."""
        size = self._area.chunk_size
        values: list[int] = []
        for building in self._buildings.get((column, row), []):
            house = self._houses.get(building.id)
            openings = (
                house.openings
                if house
                else openings_of(
                    building, self._terrain.height_at, self._streets.distance_to_edge
                )
            )
            for opening in openings:
                position = opening.x - column * size, opening.y, opening.z - row * size
                values += [
                    KINDS.index(opening.kind),
                    *(round(value * 100) for value in position),
                    *(round(value * 1000) for value in opening.normal),
                    round(opening.width * 100),
                    round(opening.height * 100),
                ]
        return values

    def _trees(self, column: int, row: int) -> list[int]:
        """x, y, z, height and kind (0 with needles, 1 with leaves) for each."""
        if self._real_trees is None:
            return self._invented_trees(column, row)
        size = self._area.chunk_size
        values: list[int] = []
        for x, z, height, kind in self._real_trees.get((column, row), []):
            if self._area.contains(x, z, 1) and self._is_free(x, z, _TRUNK_GAP, _TRUNK_GAP):
                y = self._terrain.height_at(x, z)
                place = x - column * size, y, z - row * size, height
                values += [*(round(value * 100) for value in place), int(kind)]
        return values

    def _is_free(self, x: float, z: float, road_gap: float, building_gap: float) -> bool:
        edge = self._roads.distance_to_edge((x, z))
        return (edge is None or edge >= road_gap) and not any(
            is_inside((x, z), ring) or distance_to_ring((x, z), ring) < building_gap
            for ring in self._blocked_near(x, z)
        )

    def _invented_trees(self, column: int, row: int) -> list[int]:
        """One place per square of a grid, somewhere inside it; some of them get a tree."""
        size, spacing = self._area.chunk_size, _TREE_SPACING
        trees: list[int] = []
        for r in range(int(size // spacing)):
            for c in range(int(size // spacing)):
                random = Random(f"{self._seed}:{column}:{row}:{c}:{r}")
                keep, dx, dz, tall = (random.random() for _ in range(4))
                x = column * size + (c + 0.1 + 0.8 * dx) * spacing
                z = row * size + (r + 0.1 + 0.8 * dz) * spacing
                if keep > _TREE_SHARE or not self._area.contains(x, z, 3):
                    continue
                if self._is_free(x, z, _TREE_ROAD_GAP, _TREE_BUILDING_GAP):
                    y = self._terrain.height_at(x, z)
                    place = x - column * size, y, z - row * size, 5 + 6 * tall
                    trees += [*(round(value * 100) for value in place), 0]
        return trees

    def _surface(self, column: int, row: int) -> str:
        """What the wheels roll on, per cell of 2 m, row by row from the southwest."""
        size = self._area.chunk_size
        parking = self._pieces["parking"]
        text = []
        for r in range(size // _SURFACE_CELL):
            for c in range(size // _SURFACE_CELL):
                x = column * size + (c + 0.5) * _SURFACE_CELL
                z = row * size + (r + 0.5) * _SURFACE_CELL
                edge = self._roads.distance_to_edge((x, z))
                key = floor(x / self._terrain.step), floor(z / self._terrain.step)
                paved = (edge is not None and edge <= 0) or any(
                    is_inside((x, z), piece) for piece in parking.get(key, [])
                )
                text.append(str(_SURFACES.index("road" if paved else "grass")))
        return "".join(text)
