"""No test here uses the network."""

import struct
import unittest

from tests.fixture import CONFIG, PROJECTION, way
from worldgen.chunks import MapArea
from worldgen.elevation import ElevationGrid
from worldgen.fetch import Bounds, osm_query, read_elevation, trim_osm

BOUNDS = Bounds.around(MapArea(CONFIG["chunkSize"], **CONFIG["area"]), PROJECTION, 40)


MEMBERS = [
    {"type": "way", "ref": 7, "role": "outer", "geometry": [{"lat": 0.5, "lon": 0.5}]},
    {"type": "node", "ref": 8, "role": "entrance", "lat": 0.5, "lon": 0.5},
]


class FetchTest(unittest.TestCase):
    def test_bounds_surround_the_map(self) -> None:
        for x, z in [(-100, -100), (164, 164)]:
            self.assertTrue(BOUNDS.contains(*PROJECTION.to_geographic(x, z)))
        self.assertFalse(BOUNDS.contains(*PROJECTION.to_geographic(-110, 0)))
        self.assertIn(f"[bbox:{BOUNDS.south},{BOUNDS.west},{BOUNDS.north},{BOUNDS.east}]", osm_query(BOUNDS))

    def test_keeps_only_needed_tags_and_nearby_elements(self) -> None:
        private = {"building": "yes", "name": "Someone", "phone": "1", "addr:street": "Way"}
        box = {"minlat": 9, "minlon": 19, "maxlat": 11, "maxlon": 21}
        answer = {
            "osm3s": {"timestamp_osm_base": "2020-01-01T00:00:00Z"},
            "elements": [
                way(5, private, [(0, 0), (1, 0), (1, 1)]),
                way(4, {"highway": "service", "oneway": "yes"}, [(-900, 0), (0, 0)]),
                way(3, {"highway": "service"}, [(900, 0), (950, 0)]),
                way(2, {"landuse": "forest"}, [(0, 0), (1, 1)]),
                {"type": "relation", "id": 1, "tags": {"building": "yes"}, "bounds": box, "members": MEMBERS},
                {"type": "node", "id": 9, "lat": 10, "lon": 20, "tags": {"amenity": "bench"}},
            ],
        }
        trimmed = trim_osm(answer, BOUNDS)
        self.assertEqual([(e["type"], e["id"]) for e in trimmed["elements"]], [("relation", 1), ("way", 4), ("way", 5)])
        self.assertEqual(trimmed["elements"][1]["tags"], {"highway": "service", "oneway": "yes"})
        self.assertEqual(trimmed["elements"][2]["tags"], {"building": "yes"})
        self.assertEqual(trimmed["timestamp"], "2020-01-01T00:00:00Z")

    def test_keeps_the_outlines_of_relations(self) -> None:
        box = {"minlat": 0, "maxlat": 1, "minlon": 0, "maxlon": 1}
        relation = {"type": "relation", "id": 1, "tags": {"building": "yes"}, "bounds": box, "members": MEMBERS}
        answer = {"osm3s": {"timestamp_osm_base": "now"}, "elements": [relation]}
        kept = trim_osm(answer, Bounds(0, 0, 1, 1))["elements"][0]["members"]
        self.assertEqual(kept, [{"role": "outer", "geometry": [{"lat": 0.5, "lon": 0.5}]}])

    def test_places_elevations_at_cell_centers_from_south_to_north(self) -> None:
        # Two rows of three, the northern one first, followed by a mask.
        raw = struct.pack("<6f", 11, 12, 13, 1, 2, 3) + b"\xff"
        data = read_elevation(raw, Bounds(0, 0, 2, 3), 3, 2)
        grid = ElevationGrid(data["south"], data["west"], data["latStep"], data["lonStep"], data["rows"])
        self.assertEqual(grid.at(0.5, 0.5), 1)
        self.assertEqual(grid.at(1.5, 2.5), 13)

    def test_rejects_a_short_answer(self) -> None:
        with self.assertRaises(ValueError):
            read_elevation(b"<html>", Bounds(0, 0, 2, 3), 3, 2)


if __name__ == "__main__":
    unittest.main()
