import json
import tempfile
import unittest
from math import hypot, pi
from pathlib import Path

from tests.fixture import CONFIG, OSM, closed, way, write_inputs
from worldgen.build import build_map
from worldgen.geometry import is_inside, join_hole, signed_area, triangulate
from worldgen.markings import markings_of
from worldgen.osm import Building, Features, Road, Roof
from worldgen.shells import shell_of
from worldgen.survey import apply_survey, shifted

RING = [(0.0, 0.0), (12.0, 0.0), (12.0, 8.0), (0.0, 8.0)]
EMPTY = {"streets": {}, "buildings": {}, "extraBuildings": [], "pavement": [], "trees": []}


def flat(x: float, z: float) -> float:
    return 0.0


def normal(triangle):
    a, b, c = triangle
    u, v = [q - p for p, q in zip(a, b)], [q - p for p, q in zip(a, c)]
    return v[1] * u[2] - v[2] * u[1], v[2] * u[0] - v[0] * u[2], v[0] * u[1] - v[1] * u[0]


def volume(triangles) -> float:
    """Of a body whose faces all point outwards; an open underside must lie at y = 0."""
    return sum(sum(n * p for n, p in zip(normal(t), t[0])) for t in triangles) / 6


class ShellTest(unittest.TestCase):
    def test_pitched_roof(self) -> None:
        shell = shell_of(Building(1, RING, 3, Roof(ridge=5, along=0, middle=4)), flat)
        self.assertEqual(max(corner[1] for t in shell for corner in t), 5)
        self.assertEqual({t[1] for tri in shell for t in tri if t[2] == 4 and t[1] > 0}, {5})
        eaves = {corner[1] for tri in shell for corner in tri if corner[2] == 0}
        self.assertEqual(eaves, {-1.5, 3})
        # Walls up to the eaves, and half as much again as the roof is high.
        lifted = [tuple((x, y + 1.5, z) for x, y, z in t) for t in shell]
        self.assertAlmostEqual(volume(lifted), 12 * 8 * (4.5 + 1), places=6)

    def test_roof_over_a_corner_house_in_any_direction(self) -> None:
        ring = [(0, 0), (10, 0), (10, 5), (5, 5), (5, 12), (0, 12)]
        for along in (0, 0.4, pi / 2, 2.5):
            shell = shell_of(Building(1, ring, 3, Roof(ridge=6, along=along, middle=-1)), flat)
            covered = 0.0
            for triangle in shell:
                up = normal(triangle)[1] / 2
                self.assertGreaterEqual(up, -1e-9)
                covered += up
            self.assertAlmostEqual(covered, signed_area(ring), places=6)

    def test_courtyards_stay_open(self) -> None:
        hole = [(4.0, 3.0), (8.0, 3.0), (8.0, 5.0), (4.0, 5.0)]
        ring = join_hole(RING, hole)
        self.assertAlmostEqual(signed_area(ring), 12 * 8 - 4 * 2)
        for triangle in triangulate(ring):
            middle = tuple(sum(ring[i][axis] for i in triangle) / 3 for axis in (0, 1))
            self.assertFalse(is_inside(middle, hole))
        shell = shell_of(Building(1, ring, 3), flat)
        walls = [t for t in shell if abs(normal(t)[1]) < 1e-9]
        # Four outside and four around the courtyard, but none along the seam.
        self.assertEqual(len(walls), 2 * 8)

    def test_canopy_is_open_below(self) -> None:
        shell = shell_of(Building(1, RING, 5, is_canopy=True), flat)
        slab = [t for t in shell if min(c[1] for c in t) > 4]
        self.assertTrue(any(normal(t)[1] < 0 for t in slab))
        for triangle in shell:
            if min(corner[1] for corner in triangle) < 4:
                for x, _, z in triangle:
                    # Posts and pumps stand inside.
                    self.assertTrue(is_inside((x, z), RING))


class MarkingTest(unittest.TestCase):
    def road(self, line, width, highway="primary", road_id=1) -> Road:
        return Road(road_id, "road", line, width, True, highway)

    def test_every_marked_street_has_a_double_line_in_the_middle(self) -> None:
        for width in (8, 10, 15):
            lines = markings_of([self.road([(0, 0), (100, 0)], width)])
            self.assertEqual([layer for layer, _, _ in lines].count("white"), 2)
            left, right = sorted(line[0][1] for layer, line, _ in lines if layer == "yellow")
            painted = max(w for layer, _, w in lines if layer == "yellow")
            self.assertAlmostEqual(left, -right)
            # Two separate lines that read as one pair, as on a real street.
            self.assertGreater(right - left - painted, 0.1)
            self.assertLess(right - left + painted, 0.6)
            for _, line, _ in lines:
                self.assertTrue(all(abs(z) < width / 2 for _, z in line))

    def test_edge_lines_stop_at_side_streets(self) -> None:
        side = self.road([(50, 0), (50, 60)], 6, "residential", 2)
        lines = markings_of([self.road([(0, 0), (100, 0)], 10), side])
        for layer, line, _ in lines:
            gap = any(a[0] < 50 < b[0] for a, b in zip(line, line[1:]))
            self.assertEqual(gap, layer == "yellow")

    def test_small_streets_have_none(self) -> None:
        self.assertEqual(markings_of([self.road([(0, 0), (100, 0)], 7, "residential")]), [])


class SurveyTest(unittest.TestCase):
    def build(self, osm=OSM, **survey):
        with tempfile.TemporaryDirectory() as name:
            inputs = {**CONFIG["inputs"], "survey": "survey.json"}
            path = write_inputs(Path(name), osm=osm, inputs=inputs, clearings=survey.pop("clearings", []))
            (Path(name) / "survey.json").write_text(json.dumps({**EMPTY, **survey}))
            files, notes = build_map(path)
        chunks = [json.loads(data) for file, data in files.items() if file.startswith("assets") and "/lanes-" not in file]
        return {chunk["id"]: chunk for chunk in chunks}, notes

    def test_measurements_replace_guesses(self) -> None:
        features = Features([Road(1, "road", [(0, 0), (50, 0)], 7, True)], [Building(2, RING, 9), Building(3, RING, 9)], [], [])
        survey = {
            **EMPTY,
            "streets": {"1": {"width": 9.5, "offset": 1}},
            "buildings": {
                "2": {"move": [1, -1], "height": 3, "ridge": 5, "along": 0, "middle": 3, "color": "#102030"},
                "3": {"gone": True},
            },
            "extraBuildings": [{"ring": [[20, 0], [30, 0], [30, 9], [20, 9]], "height": 4}],
            "pavement": [[[0, 0], [5, 0], [5, 5]]],
        }
        result = apply_survey(features, survey)
        self.assertEqual((result.roads[0].width, result.roads[0].line), (9.5, [(0, 1), (50, 1)]))
        house, extra = result.buildings
        self.assertEqual((house.ring[0], house.height, house.roof), ((1, -1), 3, Roof(5, 0, 3)))
        self.assertEqual((extra.height, extra.roof), (4, None))
        self.assertEqual(len(result.areas), 1)
        self.assertRegex(result.skipped[0], "no longer stands")

    def test_moves_lines_to_their_left(self) -> None:
        moved = shifted([(0, 0), (0, 10), (10, 10)], 2)
        self.assertEqual((moved[0], moved[2]), ((-2, 0), (10, 12)))
        self.assertAlmostEqual(hypot(moved[1][0], moved[1][1] - 10), 2)

    def test_trees_stand_where_they_were_measured(self) -> None:
        # In the open, on a street, in a house and in a clearing.
        trees = [[-40, -50, 12.5, 1], [30, -40, 9, 0], [6, 35, 9, 0], [-50, -10, 9, 0]]
        clearing = [[-60, -20], [-45, -20], [-45, -5], [-60, -5]]
        chunks, _ = self.build(trees=trees, clearings=[clearing])
        found = {name: chunk["trees"] for name, chunk in chunks.items() if chunk["trees"]}
        self.assertEqual(list(found), ["-1_-1"])
        x, _, z, height, kind = found["-1_-1"]
        self.assertEqual((x, z, height, kind), (2400, 1400, 1250, 1))

    def test_draws_a_building_with_a_courtyard(self) -> None:
        def member(role, points):
            return {"role": role, "geometry": way(0, {}, closed(points))["geometry"]}

        outer = member("outer", [(-50, -50), (-20, -50), (-20, -30), (-50, -30)])
        inner = member("inner", [(-40, -45), (-30, -45), (-30, -35), (-40, -35)])
        relation = {"type": "relation", "id": 500, "tags": {"building": "school"}, "members": [outer, inner]}
        chunks, notes = self.build(osm={"elements": [*OSM["elements"], relation]})
        self.assertIn(500, [part[0] for part in chunks["-1_-1"]["buildings"]["parts"]])
        self.assertFalse([note for note in notes if "500" in note])
        broken = {**relation, "members": [inner]}
        _, notes = self.build(osm={"elements": [*OSM["elements"], broken]})
        self.assertTrue([note for note in notes if "500" in note])


if __name__ == "__main__":
    unittest.main()
