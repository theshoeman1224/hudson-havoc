import unittest

from tests.fixture import OSM, PROJECTION, closed, elevation, way
from worldgen.elevation import ElevationGrid
from worldgen.osm import read_features


class ElevationTest(unittest.TestCase):
    grid = ElevationGrid(10, 20, 1, 2, [[0, 10], [20, 30]])

    def test_blends_between_samples(self) -> None:
        self.assertEqual(self.grid.at(10, 20), 0)
        self.assertEqual(self.grid.at(11, 22), 30)
        self.assertEqual(self.grid.at(10.5, 21), 15)

    def test_never_guesses_outside_the_data(self) -> None:
        with self.assertRaisesRegex(ValueError, "no elevation data"):
            self.grid.at(9.9, 21)

    def test_rejects_missing_values_and_broken_grids(self) -> None:
        for rows in ([[0, float("nan")], [0, 0]], [[0, -999999], [0, 0]], [[0, 1], [0]], [[0, 1]]):
            with self.assertRaises(ValueError):
                ElevationGrid(0, 0, 1, 1, rows)

    def test_fixture_is_valid(self) -> None:
        data = elevation()
        ElevationGrid(data["south"], data["west"], data["latStep"], data["lonStep"], data["rows"])


class FeatureTest(unittest.TestCase):
    def read(self, *ways: dict) -> object:
        return read_features({"elements": list(ways)}, PROJECTION)

    def test_reads_roads_buildings_and_areas(self) -> None:
        features = read_features(OSM, PROJECTION)
        self.assertEqual([(r.id, r.kind, r.width) for r in features.roads], [(1, "road", 7), (2, "road", 8), (3, "path", 2)])
        self.assertEqual([r.is_street for r in features.roads], [True, True, False])
        self.assertEqual([b.id for b in features.buildings], [10, 11, 99])
        self.assertAlmostEqual(features.buildings[0].height, 10.6)
        self.assertEqual(features.buildings[1].height, 6)
        self.assertEqual([a.kind for a in features.areas], ["parking", "water"])
        self.assertEqual(features.skipped, [])

    def test_uses_a_plausible_width_only(self) -> None:
        line = [(0.0, 0.0), (9.0, 0.0)]
        widths = [
            self.read(way(1, {"highway": "residential", "width": width}, line)).roads[0].width
            for width in ("9.5", "400", "wide")
        ]
        self.assertEqual(widths, [9.5, 7, 7])

    def test_reports_what_it_leaves_out(self) -> None:
        line = [(0.0, 0.0), (9.0, 0.0)]
        features = self.read(
            way(1, {"highway": "service", "tunnel": "yes"}, line),
            way(2, {"highway": "proposed"}, line),
            way(3, {"building": "yes"}, line),
            {"type": "relation", "id": 4},
            way(5, {"building": "yes"}, closed([(0.0, 0.0), (9.0, 9.0), (9.0, 0.0), (0.0, 9.0)])),
        )
        self.assertEqual((features.roads, features.buildings), ([], []))
        self.assertEqual(len(features.skipped), 5)

    def test_does_not_depend_on_the_order_of_the_download(self) -> None:
        turned = {"elements": OSM["elements"][::-1]}
        self.assertEqual(read_features(turned, PROJECTION), read_features(OSM, PROJECTION))

    def test_gives_unknown_buildings_a_lasting_height(self) -> None:
        ring = closed([(0.0, 0.0), (9.0, 0.0), (9.0, 9.0), (0.0, 9.0)])
        heights = [self.read(way(5, {"building": "yes"}, ring)).buildings[0].height for _ in range(2)]
        self.assertEqual(heights[0], heights[1])


if __name__ == "__main__":
    unittest.main()
