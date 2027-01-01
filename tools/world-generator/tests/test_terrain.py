import unittest

from worldgen.osm import Road
from worldgen.terrain import Terrain


def brook(x: float, _z: float) -> float:
    """Level ground with a cut of 5 m between x = -10 and 10."""
    return -5.0 if abs(x) < 10 else 0.0


class BridgeTest(unittest.TestCase):
    LINE = [(-16.0, 0.0), (16.0, 0.0)]

    def test_a_bridge_spans_the_brook(self) -> None:
        terrain = Terrain(4, brook, [Road(1, "road", self.LINE, 8, True, "tertiary", 0, True)])
        for x in range(-16, 17, 2):
            self.assertAlmostEqual(terrain.height_at(x, 0), 0, 2)
        # Away from the bridge, the brook is still there.
        self.assertEqual(terrain.height_at(0, 40), -5)

    def test_a_bridge_that_leaves_the_map_stays_level(self) -> None:
        def known(x: float, z: float) -> float:
            if x > 12:
                raise ValueError("no elevation data")
            return brook(x, z)

        terrain = Terrain(4, known, [Road(1, "road", self.LINE, 8, True, "tertiary", 0, True)])
        self.assertAlmostEqual(terrain.height_at(2, 0), 0, 2)

    def test_any_other_road_follows_the_ground(self) -> None:
        terrain = Terrain(4, brook, [Road(1, "road", self.LINE, 8, True, "tertiary")])
        self.assertLess(terrain.height_at(0, 0), -3)


if __name__ == "__main__":
    unittest.main()
