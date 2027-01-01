import json
import tempfile
import unittest
from pathlib import Path

from tests.fixture import write_inputs
from worldgen.build import build_map
from worldgen.geometry import is_inside
from worldgen.houses import garrison
from worldgen.osm import Building

RING = [(0.0, 0.0), (12.0, 0.0), (12.0, 10.0), (0.0, 10.0)]


def build(ring=RING, street_z: float = -15):
    return garrison(Building(1, ring, 6), lambda x, z: x * 0.05, lambda p: abs(p[1] - street_z))


class HouseTest(unittest.TestCase):
    def test_walls_face_out_and_the_roof_faces_up(self) -> None:
        roof = 0
        for a, b, c in build().triangles:
            u = [q - p for p, q in zip(a, b)]
            v = [q - p for p, q in zip(a, c)]
            x, y, z = (v[1] * u[2] - v[2] * u[1], v[2] * u[0] - v[0] * u[2], v[0] * u[1] - v[1] * u[0])
            size = (x * x + y * y + z * z) ** 0.5
            self.assertGreater(size, 0.001)
            roof += y / size > 0.5 and a[1] > 4
            middle = [sum(values) / 3 for values in zip(a, b, c)]
            # The step stands in front of the house and has walls of its own.
            if abs(y) < size * 0.01 and middle[2] > -0.45:
                self.assertGreater(x * (middle[0] - 6) + z * (middle[2] - 5), 0)
        self.assertEqual(roof, 4)

    def test_turns_its_front_to_the_street(self) -> None:
        for street_z, normal in [(-15, -1), (25, 1)]:
            house = build(street_z=street_z)
            doors = [o for o in house.openings if o.kind == "white-door"]
            self.assertEqual([round(d.normal[1]) for d in doors], [normal])
            front = [o for o in house.openings if o.kind == "window" and round(o.normal[1]) == normal]
            self.assertEqual(len(front), 8)

    def test_openings_lie_outside_or_on_the_outline(self) -> None:
        for opening in build().openings:
            x, z = opening.x + opening.normal[0] * 0.05, opening.z + opening.normal[1] * 0.05
            self.assertFalse(is_inside((x, z), RING))

    def test_needs_four_corners(self) -> None:
        with self.assertRaisesRegex(ValueError, "four corners"):
            build(ring=[*RING, (-2.0, 5.0)])


class MapOptionsTest(unittest.TestCase):
    def chunks(self, **changes):
        with tempfile.TemporaryDirectory() as name:
            files, _ = build_map(write_inputs(Path(name), **changes))
        return [json.loads(data) for path, data in files.items() if path.startswith("assets") and "/lanes-" not in path]

    def test_colors_a_modeled_house(self) -> None:
        options = {"11": {"model": "garrison", "wall": "#8c8b8a", "roof": "#000102"}}
        parts = [p for chunk in self.chunks(houses=options) for p in chunk["buildings"]["parts"]]
        self.assertEqual([p[3:] for p in parts if p[0] == 11], [[0x8C8B8A, 0x000102]])
        self.assertEqual([p[3:] for p in parts if p[0] != 11], [[-1, -1]])

    def test_rejects_wrong_houses(self) -> None:
        good = {"model": "garrison", "wall": "#8c8b8a", "roof": "#000102"}
        with self.assertRaisesRegex(ValueError, "no building"):
            self.chunks(houses={"12345": good})
        with self.assertRaisesRegex(ValueError, "not a color"):
            self.chunks(houses={"11": {**good, "wall": "gray"}})


if __name__ == "__main__":
    unittest.main()
