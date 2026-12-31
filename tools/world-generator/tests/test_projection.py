import unittest
from math import hypot

from worldgen.projection import LocalProjection


class ProjectionTest(unittest.TestCase):
    def test_matches_a_published_utm_position(self) -> None:
        # CN Tower, UTM zone 17: 630084 E, 4833438 N. UTM is this projection with a scale of 0.9996.
        utm = LocalProjection(0, -81, 0.9996)
        x, z = utm.to_local(43 + 38 / 60 + 33.24 / 3600, -(79 + 23 / 60 + 13.7 / 3600))
        self.assertAlmostEqual(x + 500_000, 630_084, delta=1)
        self.assertAlmostEqual(z, 4_833_438, delta=1)

    def test_axes_point_east_and_north_from_the_origin(self) -> None:
        local = LocalProjection(42.75, -71.4)
        self.assertEqual(local.to_local(42.75, -71.4), (0, 0))
        x, z = local.to_local(42.75, -71.39)
        self.assertGreater(x, 800)
        self.assertAlmostEqual(z, 0, delta=0.1)
        x, z = local.to_local(42.76, -71.4)
        self.assertAlmostEqual(x, 0, places=6)
        self.assertAlmostEqual(z, 1110.8, delta=0.5)

    def test_returns_to_the_same_place(self) -> None:
        local = LocalProjection(42.75, -71.4)
        for x, z in [(0.0, 0.0), (5000.0, -3000.0), (-12.5, 8000.0)]:
            back = local.to_local(*local.to_geographic(x, z))
            self.assertLess(hypot(back[0] - x, back[1] - z), 1e-5)

    def test_rejects_an_impossible_origin(self) -> None:
        with self.assertRaises(ValueError):
            LocalProjection(-71.4, 200)


if __name__ == "__main__":
    unittest.main()
