import contextlib
import io
import json
import tempfile
import unittest
from pathlib import Path

from tests.fixture import ADDED, OSM, OUTPUT, PROJECTION, hills, way, write_inputs
from worldgen.build import build_map, write_map
from worldgen.chunks import LAYERS
from worldgen.geometry import distance_to_ring, distance_to_segment, is_inside, signed_area
from worldgen.maps import map_config, map_names
from worldgen.osm import read_features

SIZE, STEP, CELLS = 64, 4, 16
FEATURES = read_features(
    {"elements": [*OSM["elements"], way(ADDED["id"], ADDED["tags"], ADDED["line"])]}, PROJECTION
)


class BuildTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        with tempfile.TemporaryDirectory() as name:
            cls.files, cls.notes = build_map(write_inputs(Path(name)))
        cls.manifest = json.loads(cls.files["world/fixture/manifest.json"])
        cls.chunks = {
            (entry["column"], entry["row"]): json.loads(cls.files[f"assets/world/fixture/{entry['file']}"])
            for entry in cls.manifest["chunks"]
        }

    def height(self, column: int, row: int) -> int:
        """Stored height of a corner of the global grid."""
        # The outermost corners belong to the last chunk of the row or column.
        key = min(column // CELLS, 1), min(row // CELLS, 1)
        c, r = column - key[0] * CELLS, row - key[1] * CELLS
        return self.chunks[key]["heights"][r * (CELLS + 1) + c]

    def triangles(self, mesh: dict, key: tuple[int, int]) -> list[list[tuple[float, float, float]]]:
        flat = mesh["positions"]
        corners = [
            (key[0] * SIZE + flat[i] / 100, flat[i + 1] / 100, key[1] * SIZE + flat[i + 2] / 100)
            for i in range(0, len(flat), 3)
        ]
        order = mesh["indices"]
        return [[corners[index] for index in order[i : i + 3]] for i in range(0, len(order), 3)]

    def test_describes_the_map(self) -> None:
        self.assertEqual(len(self.chunks), 9)
        self.assertEqual(self.manifest["spawn"]["heading"], 0)
        self.assertEqual(self.manifest["attribution"][0]["text"], "Invented data")
        self.assertEqual({chunk["id"] for chunk in self.chunks.values()}, {e["id"] for e in self.manifest["chunks"]})
        heights = [h for chunk in self.chunks.values() for h in chunk["heights"]]
        self.assertEqual((min(heights) / 100, max(heights) / 100), (self.manifest["lowest"], self.manifest["highest"]))

    def test_neighbors_share_their_edges(self) -> None:
        for (column, row), chunk in self.chunks.items():
            heights, width = chunk["heights"], CELLS + 1
            self.assertEqual(len(heights), width * width)
            east = self.chunks.get((column + 1, row))
            if east:
                self.assertEqual(heights[CELLS::width], east["heights"][0::width])
            north = self.chunks.get((column, row + 1))
            if north:
                self.assertEqual(heights[-width:], north["heights"][:width])

    def test_follows_the_elevation_away_from_roads(self) -> None:
        base = hills(0, 0)
        for column, row in [(-14, -14), (24, 28), (-10, 12)]:
            expected = hills(column * STEP, row * STEP) - base
            self.assertAlmostEqual(self.height(column, row) / 100, expected, delta=0.15)

    def test_roads_are_level_from_side_to_side(self) -> None:
        # Way 1 runs north at x = 30, along a slope that falls to one side.
        for row in range(-14, -1):
            natural = hills(32, row * STEP) - hills(28, row * STEP)
            graded = (self.height(8, row) - self.height(7, row)) / 100
            self.assertGreater(abs(natural), 0.4)
            self.assertLess(abs(graded), abs(natural) * 0.35)

    def test_roads_cover_their_surface_and_lie_on_the_ground(self) -> None:
        checked = 0
        for key, chunk in self.chunks.items():
            triangles = self.triangles(chunk["layers"]["road"], key)
            for step in range(400):
                # Points spread over the chunk by an irregular step.
                x = key[0] * SIZE + (step * 0.6180339887 % 1) * SIZE
                z = key[1] * SIZE + (step * 0.7548776662 % 1) * SIZE
                edge = min(
                    distance_to_segment((x, z), a, b) - road.width / 2
                    for road in FEATURES.roads
                    if road.kind == "road"
                    for a, b in zip(road.line, road.line[1:])
                )
                covered = [t for t in triangles if is_inside((x, z), [(p[0], p[2]) for p in t])]
                # Round corners are drawn with straight edges, and stored in centimeters.
                if edge < -0.15:
                    self.assertTrue(covered, (x, z))
                    checked += 1
                elif edge > 0.02:
                    self.assertFalse(covered, (x, z))
                for triangle in covered:
                    self.assertAlmostEqual(self.on_plane(triangle, x, z), self.ground(x, z), delta=0.03)
        self.assertGreater(checked, 200)

    def ground(self, x: float, z: float) -> float:
        column, row = int(x // STEP), int(z // STEP)
        dx, dz = x / STEP - column, z / STEP - row
        corners = [(0, 0), (1, 0), (1, 1)] if dx >= dz else [(0, 0), (1, 1), (0, 1)]
        triangle = [
            ((column + c) * STEP, self.height(column + c, row + r) / 100, (row + r) * STEP) for c, r in corners
        ]
        return self.on_plane(triangle, x, z)

    @staticmethod
    def on_plane(triangle: list[tuple[float, float, float]], x: float, z: float) -> float:
        a, b, c = triangle
        area = signed_area([(p[0], p[2]) for p in triangle])
        wa = signed_area([(x, z), (b[0], b[2]), (c[0], c[2])]) / area
        wb = signed_area([(a[0], a[2]), (x, z), (c[0], c[2])]) / area
        return wa * a[1] + wb * b[1] + (1 - wa - wb) * c[1]

    def test_every_flat_triangle_faces_up(self) -> None:
        for key, chunk in self.chunks.items():
            for layer in LAYERS:
                for triangle in self.triangles(chunk["layers"][layer], key):
                    # Rounding to centimeters may turn a sliver over; none may be of visible size.
                    self.assertGreater(signed_area([(p[0], p[2]) for p in triangle]), -0.02)

    def test_stores_each_building_whole_and_closed(self) -> None:
        parts = [part for chunk in self.chunks.values() for part in chunk["buildings"]["parts"]]
        self.assertEqual(sorted(part[0] for part in parts), [10, 11])
        for key, chunk in self.chunks.items():
            mesh = chunk["buildings"]
            self.assertEqual(sum(part[2] for part in mesh["parts"]), len(mesh["indices"]))
            edges = [
                (mesh["indices"][i + j], mesh["indices"][i + (j + 1) % 3])
                for i in range(0, len(mesh["indices"]), 3)
                for j in range(3)
            ]
            # Neighboring triangles run along their edge in opposite directions; only the
            # underside is open, so its edges are the only ones without a partner.
            open_edges = [edge for edge in edges if edge[::-1] not in edges]
            self.assertEqual(len(edges), len(set(edges)))
            corners = sum({10: 6, 11: 4}[part[0]] for part in mesh["parts"])
            self.assertEqual(len(open_edges), corners, key)

    def test_applies_corrections(self) -> None:
        with tempfile.TemporaryDirectory() as name:
            with self.assertRaisesRegex(ValueError, "unknown ids"):
                build_map(write_inputs(Path(name), corrections={"exclude": {"ids": [12345]}}))

    def test_adds_hand_made_roads(self) -> None:
        # Between the street and the house.
        self.assertEqual(self.chunks[0, 0]["surface"][11 * 32 + 3], "1")
        with tempfile.TemporaryDirectory() as name:
            wrong = {"add": [{**ADDED, "id": 5}]}
            with self.assertRaisesRegex(ValueError, "negative ids"):
                build_map(write_inputs(Path(name), corrections=wrong))

    def test_places_openings_on_walls(self) -> None:
        doors = 0
        for key, chunk in self.chunks.items():
            values = chunk["openings"]
            self.assertEqual(len(values) % 8, 0)
            for i in range(0, len(values), 8):
                kind, x, y, z, nx, nz, _, height = values[i : i + 8]
                x, z = key[0] * SIZE + x / 100, key[1] * SIZE + z / 100
                building = min(
                    (b for b in FEATURES.buildings if b.id != 99),
                    key=lambda b: distance_to_ring((x, z), b.ring),
                )
                self.assertLess(distance_to_ring((x, z), building.ring), 0.02)
                outside = (x + nx / 1000 * 0.2, z + nz / 1000 * 0.2)
                self.assertFalse(is_inside(outside, building.ring))
                ground = self.ground(x, z)
                doors += kind == 1
                if kind == 1:
                    self.assertAlmostEqual(y / 100, ground, delta=0.03)
                else:
                    # Between two corners, the ground can be a little higher than at both.
                    self.assertGreater(y / 100, ground + 0.25)
                heights = [self.ground(*corner) for corner in building.ring]
                roof = max((min(heights) + max(heights)) / 2 + building.height, max(heights) + 1.8)
                self.assertLess((y + height) / 100, roof)
        self.assertEqual(doors, 2)

    def test_keeps_trees_clear_of_everything(self) -> None:
        count = 0
        for key, chunk in self.chunks.items():
            for index in range(0, len(chunk["trees"]), 5):
                x, z = key[0] * SIZE + chunk["trees"][index] / 100, key[1] * SIZE + chunk["trees"][index + 2] / 100
                count += 1
                for road in FEATURES.roads:
                    for a, b in zip(road.line, road.line[1:]):
                        self.assertGreater(distance_to_segment((x, z), a, b), road.width / 2 + 2.9)
                for feature in [*FEATURES.buildings, *FEATURES.areas]:
                    if feature.id != 99:
                        self.assertFalse(is_inside((x, z), feature.ring))
        self.assertGreater(count, 20)

    def test_marks_paved_ground(self) -> None:
        def surface(x: float, z: float) -> str:
            chunk = self.chunks[int(x // SIZE), int(z // SIZE)]
            return chunk["surface"][int(z % SIZE // 2) * 32 + int(x % SIZE // 2)]

        self.assertEqual([surface(30, -40), surface(70, 40), surface(-30, 40)], ["1", "1", "0"])
        self.assertTrue(all(len(chunk["surface"]) == 32 * 32 for chunk in self.chunks.values()))

    def test_builds_the_same_files_every_time(self) -> None:
        turned = {"elements": OSM["elements"][::-1]}
        with tempfile.TemporaryDirectory() as name:
            again, _ = build_map(write_inputs(Path(name), osm=turned))
        self.assertEqual(again, self.files)

    def test_committed_fixture_is_up_to_date(self) -> None:
        with tempfile.TemporaryDirectory() as name:
            self.assertEqual(write_map(write_inputs(Path(name)), OUTPUT, check=True), 0)

    def test_check_notices_changed_missing_and_left_over_files(self) -> None:
        with tempfile.TemporaryDirectory() as name, contextlib.redirect_stdout(io.StringIO()):
            folder = Path(name)
            files = write_inputs(folder), folder / "out"
            self.assertEqual(write_map(*files, check=True), 1)
            self.assertEqual(write_map(*files), 0)
            self.assertEqual(write_map(*files, check=True), 0)
            extra = folder / "out/assets/world/fixture/old.json"
            extra.write_text("{}")
            self.assertEqual(write_map(*files, check=True), 1)
            write_map(*files)
            self.assertFalse(extra.exists())

    def test_only_takes_the_names_of_known_maps(self) -> None:
        self.assertIn("hudson-pilot", map_names())
        self.assertTrue(map_config("hudson-pilot").is_file())
        for name in ("nowhere", "../maps/hudson-pilot", "/etc", ""):
            with self.assertRaises(ValueError):
                map_config(name)


if __name__ == "__main__":
    unittest.main()
