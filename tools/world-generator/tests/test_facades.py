import unittest

from worldgen.facades import Opening, openings_of
from worldgen.osm import Building

SLOPE = 0.1


def house(width: float, depth: float, height: float) -> Building:
    return Building(1, [(0, 0), (width, 0), (width, depth), (0, depth)], height)


def street_at(z: float):
    return lambda point: abs(point[1] - z)


class FacadeTest(unittest.TestCase):
    def openings(self, building: Building, street=street_at(-10)) -> list[Opening]:
        return openings_of(building, lambda x, z: x * SLOPE, street)

    def test_one_door_faces_the_street_and_stands_on_the_ground(self) -> None:
        for z, normal in [(-10, (0, -1)), (30, (0, 1))]:
            doors = [o for o in self.openings(house(12, 9, 7.4), street_at(z)) if o.kind != "window"]
            self.assertEqual([(d.kind, d.normal, d.x, round(d.y, 3)) for d in doors], [("door", normal, 6, 0.6)])

    def test_uses_the_longest_wall_without_a_street(self) -> None:
        doors = [o for o in self.openings(house(8, 14, 5), lambda _: None) if o.kind == "door"]
        self.assertEqual(len(doors), 1)
        self.assertEqual(abs(doors[0].normal[0]), 1)

    def test_windows_follow_the_storeys(self) -> None:
        for height, storeys in [(2.6, 1), (5.2, 2), (7.4, 2), (10.6, 4)]:
            windows = [o for o in self.openings(house(12, 9, height)) if o.kind == "window"]
            self.assertEqual(len({o.y for o in windows}), storeys)
            for window in windows:
                self.assertGreater(window.y, window.x * SLOPE + 0.25)
                # Heights count from the middle of the ground, which is 0.6 here.
                self.assertLess(window.y + window.height, 0.6 + height)

    def test_openings_never_touch_each_other_or_a_corner(self) -> None:
        for width in (4.6, 7.0, 9.3, 12.0, 31.0):
            front = [o for o in self.openings(house(width, 11, 7.4)) if o.normal == (0, -1)]
            for index, a in enumerate(front):
                self.assertGreater(a.x - a.width / 2, 0.3)
                self.assertLess(a.x + a.width / 2, width - 0.3)
                for b in front[index + 1 :]:
                    beside = abs(a.x - b.x) >= (a.width + b.width) / 2 + 0.3
                    above = a.y >= b.y + b.height or b.y >= a.y + a.height
                    self.assertTrue(beside or above, (width, a, b))

    def test_small_buildings_are_garages(self) -> None:
        self.assertEqual([o.kind for o in self.openings(house(6, 6, 3.2))], ["garage"])
        self.assertEqual(self.openings(house(2, 2, 3.2)), [])


if __name__ == "__main__":
    unittest.main()
