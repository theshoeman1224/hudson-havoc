import json
import unittest
from math import atan2, degrees, dist
from typing import Any

from worldgen.build import build_map
from worldgen.lanes import lanes_of
from worldgen.maps import map_config
from worldgen.osm import Road

Line = list[tuple[float, float]]


def road(road_id: int, line: Line, highway: str = "residential", width: float = 8, oneway: int = 0) -> Road:
    return Road(road_id, "road", line, width, True, highway, oneway)


def everywhere(_x: float, _z: float, _margin: float = 0) -> bool:
    return True


def lanes(roads: list[Road], contains: Any = everywhere) -> dict[str, Any]:
    return lanes_of(roads, roads, lambda x, z: x / 10, contains)


def ends(path: dict[str, Any]) -> tuple[tuple[float, float], tuple[float, float]]:
    points = path["points"]
    return (points[0] / 100, points[2] / 100), (points[-3] / 100, points[-1] / 100)


CROSSING = [
    road(1, [(-100, 0), (0, 0), (100, 0)], "primary"),
    road(2, [(0, -100), (0, 0), (0, 100)]),
]


class LanesTest(unittest.TestCase):
    def test_keeps_to_the_right_in_both_directions(self) -> None:
        result = lanes([road(1, [(0, 0), (0, 100)])])
        north, south = result["lanes"]
        self.assertEqual(ends(north), ((2, 7), (2, 93)))
        self.assertEqual(ends(south), ((-2, 93), (-2, 7)))
        self.assertEqual(north["points"][1], 20)

    def test_turns_around_at_a_dead_end(self) -> None:
        result = lanes([road(1, [(0, 0), (0, 100)])])
        for index, lane in enumerate(result["lanes"]):
            (turn,) = lane["turns"]
            self.assertEqual(result["turns"][turn]["to"], 1 - index)
            # A loop, not a turn on the spot.
            self.assertGreater(len(result["turns"][turn]["points"]), 9)

    def test_offers_every_way_through_a_crossing_except_back(self) -> None:
        result = lanes(CROSSING)
        self.assertEqual(len(result["lanes"]), 8)
        inner = [lane for lane in result["lanes"] if dist(ends(lane)[1], (0, 0)) < 20]
        self.assertEqual([len(lane["turns"]) for lane in inner], [3] * 4)
        for lane in inner:
            start, end = ends(lane)
            for turn in lane["turns"]:
                path = result["turns"][turn]
                self.assertLess(dist(ends(path)[0], end), 0.02)
                self.assertLess(dist(ends(path)[1], ends(result["lanes"][path["to"]])[0]), 0.02)
                self.assertGreater(dist(ends(result["lanes"][path["to"]])[1], start), 20)

    def test_lets_the_busier_street_and_straight_traffic_go_first(self) -> None:
        result = lanes(CROSSING)
        seen = set()
        for lane in result["lanes"]:
            (ax, az), (bx, bz) = ends(lane)
            is_main = abs(bx - ax) > abs(bz - az)
            for number in lane["turns"]:
                turn = result["turns"][number]
                (cx, cz), (dx, dz) = ends(result["lanes"][turn["to"]])
                angle = (degrees(atan2(dz - cz, dx - cx) - atan2(bz - az, bx - ax)) + 180) % 360 - 180
                if abs(angle) > 150:
                    continue
                kind = 0 if abs(angle) < 35 else 1 if angle < 0 else 2
                self.assertEqual(turn["priority"], (0 if is_main else 3) + kind)
                seen.add(turn["priority"])
        self.assertEqual(seen, {0, 1, 2, 3, 4, 5})

    def test_knows_which_turns_cross(self) -> None:
        result = lanes(CROSSING)
        turns = result["turns"]
        straight = [i for i, turn in enumerate(turns) if turn["priority"] in (0, 3)]
        for i in straight:
            for j in straight:
                crosses = turns[i]["priority"] != turns[j]["priority"]
                self.assertEqual(j in turns[i]["conflicts"], crosses, (i, j))
        for i, turn in enumerate(turns):
            self.assertNotIn(i, turn["conflicts"])
            for j in turn["conflicts"]:
                self.assertIn(i, turns[j]["conflicts"])

    def test_joins_streets_that_go_on_under_another_id(self) -> None:
        result = lanes([road(1, [(0, 0), (0, 50)]), road(2, [(0, 50), (0, 100)])])
        self.assertEqual(len(result["lanes"]), 4)
        first = result["lanes"][0]
        self.assertEqual(result["turns"][first["turns"][0]]["to"], 2)
        self.assertEqual(result["turns"][first["turns"][0]]["speed"], first["speed"])

    def test_follows_one_way_streets(self) -> None:
        # A square of one-way streets, so that they lead somewhere.
        corners: Line = [(0, 0), (0, 100), (100, 100), (100, 0)]
        for oneway, first in ((1, ((0, 1), (0, 99))), (-1, ((0, 99), (0, 1)))):
            sides = [
                road(i, [corners[i], corners[(i + 1) % 4]], width=5, oneway=oneway) for i in range(4)
            ]
            result = lanes(sides)
            self.assertEqual(len(result["lanes"]), 4)
            self.assertEqual(ends(result["lanes"][0]), first)

    def test_leaves_out_one_way_streets_that_lead_nowhere(self) -> None:
        result = lanes(
            [
                *CROSSING,
                road(3, [(0, 100), (0, 200)], oneway=1),
                road(4, [(0, 200), (0, 300)], oneway=1),
            ]
        )
        self.assertEqual(len(result["lanes"]), 8)
        self.assertTrue(all(lane["turns"] for lane in result["lanes"]))

    def test_makes_the_halves_of_a_divided_street_one_way(self) -> None:
        result = lanes(
            [
                road(1, [(0, 0), (-4, 20), (-4, 60), (0, 80)], width=5),
                road(2, [(0, 0), (4, 20), (4, 60), (0, 80)], width=5),
                road(3, [(0, -100), (0, 0)]),
                road(4, [(0, 80), (0, 180)]),
            ]
        )
        halves = [ends(lane) for lane in result["lanes"] if 0 < ends(lane)[0][1] < 80]
        self.assertEqual(len(halves), 2)
        for (_, z), (x, toward) in halves:
            self.assertEqual(x > 0, toward > z)

    def test_merges_junctions_that_are_too_close(self) -> None:
        result = lanes(
            [
                road(1, [(-100, 0), (0, 0), (12, 0), (100, 0)], "primary"),
                road(2, [(0, 0), (0, 100)]),
                road(3, [(12, 0), (12, -100)]),
            ]
        )
        self.assertEqual(len(result["lanes"]), 8)
        for lane in result["lanes"]:
            self.assertGreater(dist(*ends(lane)), 14)
            self.assertTrue(lane["turns"])

    def test_turns_around_before_the_edge_of_the_map(self) -> None:
        result = lanes([road(1, [(-300, 0), (300, 0)])], lambda x, z, margin: abs(x) <= 100 - margin)
        self.assertEqual(len(result["lanes"]), 2)
        for lane in result["lanes"]:
            self.assertLessEqual(max(abs(x) for x, _ in ends(lane)), 86)
            self.assertEqual(len(lane["turns"]), 1)

    def test_drives_on_slip_roads(self) -> None:
        (lane,) = [
            lane
            for lane in lanes([road(1, [(0, 0), (0, 100)]), road(2, [(0, 100), (100, 200)], "primary_link", 6, 1), road(3, [(100, 200), (200, 200)])])["lanes"]
            if 40 < ends(lane)[1][0] < 100
        ]
        self.assertEqual(lane["speed"], 1200)

    def test_ignores_driveways(self) -> None:
        driveway = Road(9, "road", [(0, 0), (30, 0)], 4.5, False, "service")
        self.assertEqual(lanes([driveway])["lanes"], [])


class TownLanesTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        files, _ = build_map(map_config("hudson"))
        cls.data = next(json.loads(data) for name, data in files.items() if "/lanes-" in name)
        cls.chunks = {
            chunk["id"]: chunk
            for name, data in files.items()
            if "/assets/" in f"/{name}" and "/lanes-" not in name
            for chunk in [json.loads(data)]
        }

    def test_everybody_can_go_on_from_everywhere(self) -> None:
        self.assertGreater(len(self.data["lanes"]), 50)
        for lane in self.data["lanes"]:
            self.assertTrue(lane["turns"])

    def test_stays_on_the_pavement(self) -> None:
        off = total = 0
        for path in self.data["lanes"]:
            points = path["points"]
            for i in range(0, len(points), 3):
                x, z = points[i] / 100, points[i + 2] / 100
                column, row = int(x // 128), int(z // 128)
                surface = self.chunks[f"{column}_{row}"]["surface"]
                total += 1
                off += surface[int((z - row * 128) // 2) * 64 + int((x - column * 128) // 2)] != "1"
        self.assertGreater(total, 500)
        self.assertLess(off / total, 0.01)


if __name__ == "__main__":
    unittest.main()
