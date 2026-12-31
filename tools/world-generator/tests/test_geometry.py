import unittest

from worldgen.geometry import (
    clean_ring,
    clip_convex,
    crosses_itself,
    distance_to_segment,
    is_inside,
    road_pieces,
    signed_area,
    triangulate,
)

SQUARE = [(0.0, 0.0), (4.0, 0.0), (4.0, 4.0), (0.0, 4.0)]
L_SHAPE = [(0.0, 0.0), (4.0, 0.0), (4.0, 2.0), (2.0, 2.0), (2.0, 4.0), (0.0, 4.0)]


class GeometryTest(unittest.TestCase):
    def test_cleans_rings(self) -> None:
        messy = [(0.0, 4.0), (2.0, 4.0), (4.0, 4.0), (4.0, 0.0), (4.0, 0.0), (0.0, 0.0), (0.0, 4.0)]
        ring = clean_ring(messy)
        self.assertEqual(len(ring), 4)
        self.assertEqual(signed_area(ring), 16)
        self.assertEqual(clean_ring([(0, 0), (1, 1), (0, 0)]), [])
        self.assertEqual(clean_ring([]), [])

    def test_triangles_cover_a_concave_polygon_exactly(self) -> None:
        triangles = [[L_SHAPE[i] for i in triangle] for triangle in triangulate(L_SHAPE)]
        self.assertEqual(len(triangles), 4)
        self.assertTrue(all(signed_area(triangle) > 0 for triangle in triangles))
        self.assertAlmostEqual(sum(map(signed_area, triangles)), 12)
        self.assertFalse(any(is_inside((3, 3), triangle) for triangle in triangles))

    def test_notices_outlines_that_cross_themselves(self) -> None:
        self.assertTrue(crosses_itself([(0, 0), (4, 4), (4, 0), (0, 4)]))
        self.assertTrue(crosses_itself([(0, 0), (4, 4), (4, 0), (0, 4), (-3, 2)]))
        for ring in (SQUARE, L_SHAPE, SQUARE[:3], []):
            self.assertFalse(crosses_itself(ring))

    def test_clips(self) -> None:
        shifted = [(x + 2, z + 1) for x, z in SQUARE]
        self.assertAlmostEqual(signed_area(clip_convex(SQUARE, shifted)), 6)
        self.assertEqual(clip_convex(SQUARE, [(x - 1, z - 1) for x, z in [(0, 0), (9, 0), (9, 9), (0, 9)]]), SQUARE)
        self.assertEqual(clip_convex(SQUARE, [(x + 4, z) for x, z in SQUARE]), [])

    def test_distance(self) -> None:
        self.assertEqual(distance_to_segment((2, 3), (0, 0), (4, 0)), 3)
        self.assertEqual(distance_to_segment((7, 4), (0, 0), (4, 0)), 5)
        self.assertEqual(distance_to_segment((3, 4), (0, 0), (0, 0)), 5)

    def test_road_pieces_are_convex_and_cover_bends(self) -> None:
        pieces = road_pieces([(0, 0), (10, 0), (10, 10)], 4)
        for piece in pieces:
            self.assertGreater(signed_area(piece), 0)
        for point in [(5, 1.9), (10, 9), (11.2, -1.2)]:
            self.assertTrue(any(is_inside(point, piece) for piece in pieces), point)
        self.assertFalse(any(is_inside((5, 2.1), piece) for piece in pieces))


if __name__ == "__main__":
    unittest.main()
