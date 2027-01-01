"""Measures roofs, streets, pavement and trees: survey/measure.py <map name>, after download.py

Writes the survey input of a map. Run by hand, rarely; the result is kept beside the map. Unlike the
generator it needs packages: numpy, scipy, laspy, lazrs and pillow. All thresholds were tuned by eye.
"""

import json
import sys
from math import atan2, cos, hypot, pi, sin
from pathlib import Path
from typing import Any

import laspy
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

sys.path.insert(0, str(Path(__file__).parents[1]))

from worldgen.chunks import MapArea  # noqa: E402
from worldgen.elevation import ElevationGrid  # noqa: E402
from worldgen.geometry import Polygon, clean_ring, crosses_itself, signed_area  # noqa: E402
from worldgen.maps import download_folder, map_config  # noqa: E402
from worldgen.osm import ROAD_WIDTHS, read_features  # noqa: E402
from worldgen.projection import LocalProjection  # noqa: E402

CELL = 0.5
MARGIN = 8.0
# Classes of the laser points.
GROUND, NOISE = 2, (7, 18)


class Survey:
    """Everything on one grid: row 0 is the south edge, column 0 the west edge."""

    def __init__(self, config: dict[str, Any], folder: Path) -> None:
        self.projection = LocalProjection(config["origin"]["lat"], config["origin"]["lon"])
        area = MapArea(config["chunkSize"], **config["area"])
        size = area.chunk_size
        self.west, self.south = area.west * size - MARGIN, area.south * size - MARGIN
        self.columns = int((area.columns * size + 2 * MARGIN) / CELL)
        self.rows = int((area.rows * size + 2 * MARGIN) / CELL)
        self.shape = self.rows, self.columns
        self.bounds = json.loads((folder / "bounds.json").read_text())
        self._read_scans(sorted((folder / "scans").glob("*/*.laz")))
        self._read_photos(folder / "photos")

    def _read_scans(self, paths: list[Path]) -> None:
        cells = self.rows * self.columns
        count, ground, bright = np.zeros(cells), np.zeros(cells), np.zeros(cells)
        top, last = np.full(cells, -1e9), np.full(cells, 1e9)
        center, fit = self._fit()
        for path in paths:
            scan = laspy.read(path)
            east = (np.asarray(scan.x) - center[0]) / 1e3
            north = (np.asarray(scan.y) - center[1]) / 1e3
            local = _terms(east, north) @ fit
            column = np.floor((local[:, 0] - self.west) / CELL).astype(int)
            row = np.floor((local[:, 1] - self.south) / CELL).astype(int)
            kind = np.asarray(scan.classification)
            keep = (column >= 0) & (column < self.columns) & (row >= 0) & (row < self.rows)
            keep &= ~np.isin(kind, NOISE)
            index, height = (row * self.columns + column)[keep], np.asarray(scan.z)[keep]
            is_ground = kind[keep] == GROUND
            is_last = np.asarray(scan.return_number)[keep] == np.asarray(scan.number_of_returns)[keep]
            np.maximum.at(top, index, height)
            np.minimum.at(last, index[is_last], height[is_last])
            on_ground = index[is_ground]
            strength = np.minimum(np.asarray(scan.intensity)[keep][is_ground], 12000)
            count += np.bincount(on_ground, minlength=cells)
            ground += np.bincount(on_ground, height[is_ground], cells)
            bright += np.bincount(on_ground, strength, cells)

        def grid(values: np.ndarray, valid: np.ndarray) -> np.ndarray:
            missing = ~valid.reshape(self.shape)
            nearest = ndimage.distance_transform_edt(missing, return_distances=False, return_indices=True)
            return values.reshape(self.shape)[tuple(nearest)].astype(np.float32)

        hit, some = count > 0, np.maximum(count, 1)
        self.ground = ndimage.gaussian_filter(grid(ground / some, hit), 1)
        self.brightness = ndimage.median_filter(grid(bright / some, hit), 5)
        self.top = grid(top, top > -1e8)
        # The lowest echo passes through leaves, but not through roofs.
        self.last = grid(last, last < 1e8)
        self.height = np.clip(self.top - self.ground, 0, 45)
        self.solid = np.clip(self.last - self.ground, 0, 45)
        self.ground_gap = ndimage.distance_transform_edt(~hit.reshape(self.shape)) * CELL

    def _fit(self) -> tuple[tuple[float, float], np.ndarray]:
        """A formula from the scan's web Mercator meters to game coordinates, exact to a millimeter."""
        west, south, east, north = self.bounds
        x, y = (values.ravel() for values in np.meshgrid(np.linspace(west, east, 12), np.linspace(south, north, 12)))
        lat, lon = np.degrees(2 * np.arctan(np.exp(y / 6378137)) - pi / 2), np.degrees(x / 6378137)
        local = np.array([self.projection.to_local(a, b) for a, b in zip(lat, lon)])
        center = (west + east) / 2, (south + north) / 2
        terms = _terms((x - center[0]) / 1e3, (y - center[1]) / 1e3)
        return center, np.linalg.lstsq(terms, local, rcond=None)[0]

    def _read_photos(self, folder: Path) -> None:
        tiles = {tuple(map(int, path.stem.split("_"))): np.array(Image.open(path)) for path in folder.glob("*.tif")}
        columns, rows = zip(*tiles)
        across, down = 1 + max(columns), 1 + max(rows)
        photo = np.vstack([np.hstack([tiles[c, r] for c in range(across)]) for r in reversed(range(down))])
        west, south, east, north = self.bounds

        def pixel(x: float, z: float) -> np.ndarray:
            lat, lon = self.projection.to_geographic(x, z)
            mx = 6378137 * lon * pi / 180
            my = 6378137 * np.log(np.tan(pi / 4 + lat * pi / 360))
            return np.array(
                [
                    (north - my) / (north - south) * photo.shape[0] - 0.5,
                    (mx - west) / (east - west) * photo.shape[1] - 0.5,
                ]
            )

        origin = pixel(0, 0)
        per_x, per_z = (pixel(500, 0) - origin) / 500, (pixel(0, 500) - origin) / 500
        rows, columns = np.mgrid[0 : self.rows, 0 : self.columns]
        x, z = self.west + (columns + 0.5) * CELL, self.south + (rows + 0.5) * CELL
        at = [origin[i] + per_x[i] * x + per_z[i] * z for i in (0, 1)]
        bands = [ndimage.map_coordinates(photo[..., i].astype(np.float32), at, order=1) for i in range(4)]
        self.color = np.stack(bands[:3], -1)
        # How green the plants are; pavement and roofs are near or below zero.
        green = (bands[3] - bands[0]) / (bands[3] + bands[0] + 1)
        self.green = ndimage.gaussian_filter(green, 1)

    def to_cells(self, points: Polygon) -> list[tuple[float, float]]:
        return [((x - self.west) / CELL, (z - self.south) / CELL) for x, z in points]

    def mask(self, rings: list[Polygon], margin: float = 0) -> np.ndarray:
        image = Image.new("1", (self.columns, self.rows))
        for ring in rings:
            ImageDraw.Draw(image).polygon(self.to_cells(ring), fill=1)
        mask = np.array(image)
        return ndimage.binary_dilation(mask, iterations=round(margin / CELL)) if margin else mask

    def line_mask(self, lines: list[tuple[Polygon, float]]) -> np.ndarray:
        image = Image.new("1", (self.columns, self.rows))
        draw = ImageDraw.Draw(image)
        for line, width in lines:
            cells = self.to_cells(line)
            draw.line(cells, fill=1, width=round(width / CELL))
            for x, z in cells:
                half = width / CELL / 2
                draw.ellipse((x - half, z - half, x + half, z + half), fill=1)
        return np.array(image)

    def window(self, ring: Polygon, margin: int) -> tuple[np.ndarray, slice, slice] | None:
        """The cells inside a ring, and the part of the grid around it."""
        cells = self.to_cells(ring)
        left, low = (max(int(min(c[i] for c in cells)) - margin, 0) for i in (0, 1))
        right = min(int(max(c[0] for c in cells)) + margin, self.columns)
        high = min(int(max(c[1] for c in cells)) + margin, self.rows)
        if right - left < 3 or high - low < 3:
            return None
        image = Image.new("1", (right - left, high - low))
        ImageDraw.Draw(image).polygon([(c - left, r - low) for c, r in cells], fill=1)
        return np.array(image), slice(low, high), slice(left, right)

    def place(self, row: np.ndarray, column: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
        return self.west + (column + 0.5) * CELL, self.south + (row + 0.5) * CELL


def check_elevation(survey: Survey, elevation: ElevationGrid) -> None:
    """The elevations come from another service; a wrong position would shift every hill."""
    base = elevation.at(survey.projection.lat, survey.projection.lon)
    origin = round(-survey.south / CELL), round(-survey.west / CELL)
    errors = []
    for row in range(20, survey.rows, 60):
        for column in range(20, survey.columns, 60):
            if survey.ground_gap[row, column] < 1:
                x, z = survey.place(row, column)
                scanned = survey.ground[row, column] - survey.ground[origin]
                errors.append(scanned - elevation.at(*survey.projection.to_geographic(x, z)) + base)
    spread = float(np.std(errors))
    print(f"elevations differ from the scan by {spread:.2f} m")
    if spread > 0.5:
        raise ValueError("the elevations do not fit the scan")


def _terms(x: np.ndarray, y: np.ndarray) -> np.ndarray:
    return np.stack([np.ones_like(x), x, y, x * y, x * x, y * y], 1)


def measure_streets(survey: Survey, roads: list[tuple[int, Polygon]]) -> dict[str, Any]:
    """Width of the dark surface, and how far its middle lies to the left of the drawn line."""
    dark = (survey.brightness < 5200) & (survey.height < 1.5)
    offsets = np.arange(-10, 10.01, 0.25)
    result = {}
    for road_id, line in roads:
        found = []
        for (ax, az), (bx, bz) in zip(line, line[1:]):
            length = hypot(bx - ax, bz - az)
            for along in np.arange(2, length - 1, 4):
                x = ax + (bx - ax) * along / length - (bz - az) / length * offsets
                z = az + (bz - az) * along / length + (bx - ax) / length * offsets
                sample = _paved_span(survey, dark, offsets, x, z)
                if sample is not None:
                    found.append(sample)
        if len(found) < 4:
            continue
        width, offset = (float(np.median(values)) for values in zip(*found))
        # Light concrete and old asphalt look like grass, which makes a street seem too narrow.
        # A middle far from the drawn line means that something else was measured.
        if width >= 5 and abs(offset) <= 1.5:
            result[str(road_id)] = {"width": round(width, 1), "offset": round(offset, 1)}
    return result


def _paved_span(
    survey: Survey, dark: np.ndarray, offsets: np.ndarray, x: np.ndarray, z: np.ndarray
) -> tuple[float, float] | None:
    """Width and offset of the uninterrupted pavement nearest the centre of a cross section."""
    column = ((x - survey.west) / CELL).astype(int)
    row = ((z - survey.south) / CELL).astype(int)
    if min(column.min(), row.min()) < 0 or column.max() >= survey.columns or row.max() >= survey.rows:
        return None
    paved = dark[row, column]
    middle = int(np.argmin(np.abs(offsets) + np.where(paved, 0, 99)))
    if not paved[middle] or abs(offsets[middle]) > 2.5:
        return None
    first = last = middle
    while first > 0 and paved[first - 1]:
        first -= 1
    while last < len(paved) - 1 and paved[last + 1]:
        last += 1
    if first == 0 or last == len(paved) - 1:
        return None
    return offsets[last] - offsets[first] + 0.25, (offsets[last] + offsets[first]) / 2


def _color(survey: Survey, rows: slice, columns: slice, inside: np.ndarray) -> str | None:
    if np.median(survey.green[rows, columns][inside]) > 0.05:
        return None  # Below a tree.
    red, green, blue = np.median(survey.color[rows, columns][inside], 0)
    return f"#{int(red):02x}{int(green):02x}{int(blue):02x}"


def measure_roof(survey: Survey, ring: Polygon) -> dict[str, Any] | None:
    """Fits a pitched roof to the points above an outline, or a flat one if that fits as well."""
    window = survey.window(ring, 14)
    if window is None:
        return None
    mask, rows, columns = window
    inside = ndimage.binary_erosion(mask, iterations=2)
    if inside.sum() < 12:
        inside = mask
    last, top = survey.last[rows, columns], survey.top[rows, columns]
    # Where the first and the last echo differ, a branch hangs over the roof.
    clear = inside & (last - top > -1) & (survey.solid[rows, columns] > 1.5)
    if clear.sum() < 20:
        return None
    around = ndimage.binary_dilation(mask, iterations=4) & ~mask
    base = np.median(survey.ground[rows, columns][around])
    row, column = np.nonzero(clear)
    x, z = survey.place(row + rows.start, column + columns.start)
    height = last[clear] - base
    a, b = max(zip(ring, ring[1:] + ring[:1]), key=lambda e: hypot(e[1][0] - e[0][0], e[1][1] - e[0][1]))
    angle = atan2(b[1] - a[1], b[0] - a[0])
    level = float(np.median(height))
    spread = float(np.median(np.abs(height - level)))
    fits = []
    for along in (angle, angle + pi / 2):
        across = -x * sin(along) + z * cos(along)
        edges = [-px * sin(along) + pz * cos(along) for px, pz in ring]
        half = (max(edges) - min(edges)) / 2
        for shift in np.arange(-1.5, 1.6, 0.5):
            middle = (max(edges) + min(edges)) / 2 + shift
            distance = np.abs(across - middle)
            error, ridge, slope = _fit_pitch(distance, height)
            fits.append((error, along % pi, float(middle), ridge, slope, half))
    error, along, middle, ridge, slope, half = min(fits)
    result: dict[str, Any] = {"height": round(level, 1)}
    if 0.15 < slope < 1.6 and error < 0.6 * spread and slope * half > 0.7 and ridge - slope * half > 1.8:
        result = {
            "height": round(ridge - slope * half, 1),
            "ridge": round(ridge, 1),
            "along": round(along, 3),
            "middle": round(middle, 2),
        }
    color = _color(survey, rows, columns, inside)
    return {**result, "color": color} if color else result


def _fit_pitch(distance: np.ndarray, height: np.ndarray) -> tuple[float, float, float]:
    """Fit again after dropping outliers. Return median error, ridge height and pitch."""
    good = np.ones(len(height), bool)
    for _ in range(4):
        slope, ridge = np.polyfit(distance[good], height[good], 1)
        error = np.abs(slope * distance + ridge - height)
        good = error < max(0.35, 2 * np.median(error))
        if good.sum() < 10:
            break
    return float(np.median(error)), float(ridge), float(-slope)


def roof_cells(survey: Survey) -> np.ndarray:
    """Cells with something smooth and solid at the height of a roof."""
    roof = ndimage.binary_opening((survey.solid > 2) & (survey.solid < 16), iterations=2)
    smooth = ndimage.gaussian_filter(survey.last, 0.7)
    steep = np.hypot(ndimage.sobel(smooth, 0), ndimage.sobel(smooth, 1)) / 8 / CELL
    return roof & (ndimage.median_filter(steep, 5) < 1.6)


def measure_buildings(
    survey: Survey, buildings: list[tuple[int, Polygon]], streets: np.ndarray
) -> tuple[dict[str, Any], list[Any]]:
    roofs = roof_cells(survey).astype(np.float32)
    steps = [(dz, dx) for dz in range(-7, 8) for dx in range(-7, 8)]
    scores = _alignment_scores(survey, buildings, roofs, steps)
    # Outlines are traced from photos that lean the same way everywhere.
    common = steps[int(sum(score for score in scores.values() if score.max() > 0.6).argmax())]
    penalty = np.array([0.03 * hypot(dz - common[0], dx - common[1]) for dz, dx in steps])
    result, moved = _measure_mapped(survey, buildings, streets, scores, steps, common, penalty)
    return result, _extra_buildings(survey, roofs, moved)


def _alignment_scores(
    survey: Survey, buildings: list[tuple[int, Polygon]], roofs: np.ndarray, steps: list[tuple[int, int]]
) -> dict[int, np.ndarray]:
    scores: dict[int, np.ndarray] = {}
    for building_id, ring in buildings:
        window = survey.window(ring, 14)
        if window is None or window[0].sum() < 100:
            continue
        mask, rows, columns = window
        around = ndimage.binary_dilation(mask, iterations=3) & ~mask
        weight = mask / mask.sum() - around / max(around.sum(), 1)
        view = np.pad(roofs[rows, columns], 7)
        height, width = mask.shape
        scores[building_id] = np.array(
            [(weight * view[7 + dz : 7 + dz + height, 7 + dx : 7 + dx + width]).sum() for dz, dx in steps]
        )
    return scores


def _measure_mapped(
    survey: Survey, buildings: list[tuple[int, Polygon]], streets: np.ndarray,
    scores: dict[int, np.ndarray], steps: list[tuple[int, int]], common: tuple[int, int], penalty: np.ndarray,
) -> tuple[dict[str, Any], list[Polygon]]:
    result: dict[str, Any] = {}
    moved = []
    for building_id, ring in buildings:
        score = scores.get(building_id)
        step = common if score is None or score.max() < 0.45 else steps[int((score - penalty).argmax())]
        move = step[1] * CELL, step[0] * CELL
        moved_ring = [(x + move[0], z + move[1]) for x, z in ring]
        if _overlap(survey, moved_ring, streets) > max(_overlap(survey, ring, streets), 0):
            move = 0.0, 0.0  # Never onto a street.
            moved_ring = ring
        ring = moved_ring
        window = survey.window(ring, 2)
        if window is None:
            continue
        mask, rows, columns = window
        roof = measure_roof(survey, ring)
        # Neither the scan nor the newer photo shows anything but plants.
        if (
            roof is None
            and np.median(survey.green[rows, columns][mask]) > 0.12
            and survey.solid[rows, columns][mask].mean() < 1
            and survey.height[rows, columns][mask].mean() < 2
        ):
            result[str(building_id)] = {"gone": True}
            continue
        moved.append(ring)
        result[str(building_id)] = {"move": list(move), **(roof or {})}
    return result, moved


def _extra_buildings(survey: Survey, roofs: np.ndarray, moved: list[Polygon]) -> list[dict[str, Any]]:
    # Roofs that the map does not have, as rectangles.
    known = survey.mask(moved, 2)
    labels, _ = ndimage.label(ndimage.binary_opening((roofs > 0) & ~known, iterations=3))
    extra = []
    for index, box in enumerate(ndimage.find_objects(labels), 1):
        cells = labels[box] == index
        area = cells.sum() * CELL**2
        if not 45 < area < 3000 or survey.ground_gap[box][cells].max() < 1.5:
            continue
        rectangle = _rectangle(survey, *(values + s.start for values, s in zip(np.nonzero(cells), box)))
        if area / signed_area(rectangle) < 0.8:
            continue
        roof = measure_roof(survey, rectangle)
        window = survey.window(rectangle, 0)
        if roof is None or window is None:
            continue
        mask, rows, columns = window
        leaves = (survey.top - survey.last)[rows, columns][mask]
        if np.mean(leaves > 1) < 0.2:
            extra.append({"ring": [[round(v, 1) for v in point] for point in rectangle], **roof})
    return extra


def _overlap(survey: Survey, ring: Polygon, streets: np.ndarray) -> int:
    window = survey.window(ring, 1)
    return int((window[0] & streets[window[1], window[2]]).sum()) if window else 0


def _rectangle(survey: Survey, row: np.ndarray, column: np.ndarray) -> Polygon:
    """The smallest rectangle around most of the cells."""
    x, z = survey.place(row, column)
    best = None
    for angle in np.arange(0, pi / 2, pi / 90):
        u, v = x * cos(angle) + z * sin(angle), z * cos(angle) - x * sin(angle)
        (u0, u1), (v0, v1) = np.percentile(u, [1, 99]), np.percentile(v, [1, 99])
        if best is None or (u1 - u0) * (v1 - v0) < best[0]:
            best = (u1 - u0) * (v1 - v0), angle, u0 - 0.5, u1 + 0.5, v0 - 0.5, v1 + 0.5
    _, angle, u0, u1, v0, v1 = best
    corners = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
    return [(float(u * cos(angle) - v * sin(angle)), float(u * sin(angle) + v * cos(angle))) for u, v in corners]


def measure_pavement(survey: Survey, streets: np.ndarray, buildings: np.ndarray) -> list[Any]:
    """Driveways and lots, as outlines without holes."""
    paved = (survey.brightness > 1500) & (survey.brightness < 5000) & (survey.height < 1.2)
    # Parked cars and trees leave holes.
    paved = ndimage.binary_closing(paved, iterations=2) & ~streets & ~buildings
    paved = ndimage.binary_opening(paved, iterations=2)
    near = ndimage.binary_dilation(streets, iterations=4)
    labels, _ = ndimage.label(paved)
    result = []
    for index, box in enumerate(ndimage.find_objects(labels), 1):
        box = tuple(slice(max(s.start - 1, 0), s.stop + 1) for s in box)
        cells = labels[box] == index
        if cells.sum() * CELL**2 < 20 or not (cells & near[box]).any():
            continue
        # Ground below trees is as dark as asphalt, but its outline is ragged.
        core = ndimage.binary_opening(cells, iterations=3).sum() / cells.sum()
        if np.median(survey.green[box][cells]) > 0.3 or core < 0.6 or survey.height[box][cells].mean() > 0.35:
            continue
        filled = ndimage.binary_fill_holes(cells)
        holes, count = ndimage.label(filled & ~cells)
        for hole in range(1, count + 1):
            if (holes == hole).sum() * CELL**2 < 30:
                cells |= holes == hole
        result += _outlines(survey, cells, box[0].start, box[1].start)
    return result


def _outlines(survey: Survey, cells: np.ndarray, row: int, column: int) -> list[Any]:
    """Cuts an area until no part has a hole, and traces the parts."""
    rings: list[Any] = []
    labels, count = ndimage.label(cells)
    for index in range(1, count + 1):
        part = labels == index
        if part.sum() * CELL**2 < 4:
            continue
        holes = ndimage.binary_fill_holes(part) & ~part
        if holes.any():
            cut = int(np.median(np.nonzero(holes)[1]))
            for side in (np.s_[:, :cut], np.s_[:, cut:]):
                half = np.zeros_like(part)
                half[side] = part[side]
                rings += _outlines(survey, half, row, column)
            continue
        ring = [(survey.west + (c + column) * CELL, survey.south + (r + row) * CELL) for r, c in _trace(part)]
        for tolerance in (0.7, 0.4, 0.0):
            simple = clean_ring(_simplify(ring, tolerance))
            if simple and not crosses_itself(simple):
                rings.append([[round(v, 1) for v in point] for point in simple])
                break
    return rings


def _trace(part: np.ndarray) -> list[tuple[int, int]]:
    """Corners (row, column) along the outer edge of connected cells, counterclockwise."""
    padded = np.pad(part, 1)
    ways: dict[tuple[int, int], list[tuple[int, int]]] = {}
    for r, c in zip(*np.nonzero(padded)):
        for dr, dc, start, end in (
            (-1, 0, (r, c), (r, c + 1)),
            (0, 1, (r, c + 1), (r + 1, c + 1)),
            (1, 0, (r + 1, c + 1), (r + 1, c)),
            (0, -1, (r + 1, c), (r, c)),
        ):
            if not padded[r + dr, c + dc]:
                ways.setdefault((int(start[0]), int(start[1])), []).append((int(end[0]), int(end[1])))
    start = min(ways)
    path, at, heading = [start], start, (0, 0)
    while True:
        choices = ways[at]
        # Where two cells only touch at a corner, turn left to stay on the same cell.
        choices.sort(
            key=lambda end, heading=heading, at=at: heading[1] * (end[0] - at[0]) - heading[0] * (end[1] - at[1])
        )
        following = choices.pop()
        heading = following[0] - at[0], following[1] - at[1]
        at = following
        if at == start:
            return [(r - 1, c - 1) for r, c in path]
        path.append(at)


def _simplify(ring: Polygon, tolerance: float) -> Polygon:
    """Drops points that lie close to the line between their neighbors (Douglas-Peucker)."""
    if tolerance <= 0 or len(ring) < 4:
        return ring
    far = max(range(len(ring)), key=lambda i: hypot(ring[i][0] - ring[0][0], ring[i][1] - ring[0][1]))

    def reduce(points: Polygon) -> Polygon:
        if len(points) < 3:
            return points[:1]
        (ax, az), (bx, bz) = points[0], points[-1]
        length = hypot(bx - ax, bz - az) or 1
        distances = [abs((bx - ax) * (z - az) - (bz - az) * (x - ax)) / length for x, z in points[1:-1]]
        worst = max(range(len(distances)), key=distances.__getitem__)
        if distances[worst] <= tolerance:
            return points[:1]
        return reduce(points[: worst + 2]) + reduce(points[worst + 1 :])

    return reduce(ring[: far + 1]) + reduce(ring[far:] + ring[:1])


def measure_trees(survey: Survey, streets: np.ndarray, buildings: np.ndarray) -> list[Any]:
    """Treetops: x, z and height in meters, and 1 for trees without needles in April."""
    height = np.where(ndimage.binary_dilation(buildings, iterations=2), 0, survey.height)
    smooth = ndimage.gaussian_filter(height, 1)
    # Deep in a wood nobody can tell the trees apart, so fewer will do.
    distance = ndimage.distance_transform_edt(~streets) * CELL
    result = []
    taken = np.zeros(survey.shape, bool)
    for reach, spacing in ((45.0, 4.5), (1e9, 7.0)):
        size = round(2 * spacing / CELL * 0.6) | 1
        peak = (smooth == ndimage.maximum_filter(smooth, size=size)) & (smooth > 4) & (distance < reach) & ~taken
        for row, column in zip(*np.nonzero(peak)):
            box = tuple(slice(max(v - 5, 0), v + 6) for v in (row, column))
            around = height[box]
            tall = float(height[box].max())
            # Poles and wires are thin.
            if np.mean(around > tall * 0.5) < 0.35 or taken[row, column]:
                continue
            is_bare = np.mean(survey.solid[box] > tall * 0.4) < 0.45
            x, z = survey.place(row, column)
            result.append([round(float(x), 1), round(float(z), 1), round(min(tall, 32), 1), int(is_bare)])
            near = round(spacing / CELL)
            taken[max(row - near, 0) : row + near + 1, max(column - near, 0) : column + near + 1] = True
    return sorted(result)


def main(name: str) -> None:
    config_path = map_config(name)
    config = json.loads(config_path.read_text())
    survey = Survey(config, download_folder(name))
    check_elevation(survey, ElevationGrid.load(config_path.parent / config["inputs"]["elevation"]))
    osm = json.loads((config_path.parent / config["inputs"]["osm"]).read_text())
    features = read_features(osm, survey.projection)
    kinds = {element["id"]: element.get("tags", {}).get("highway") for element in osm["elements"]}
    streets = [(road.id, road.line) for road in features.roads if road.is_street]
    measured = measure_streets(survey, streets)
    lines = []
    for road in features.roads:
        if kinds[road.id] in ROAD_WIDTHS:
            lines.append((road.line, measured.get(str(road.id), {}).get("width", road.width) + 1))
    street_mask = survey.line_mask(lines)
    buildings, extra = measure_buildings(
        survey, [(b.id, b.ring) for b in features.buildings], street_mask
    )
    rings = []
    for building in features.buildings:
        found = buildings.get(str(building.id), {})
        if not found.get("gone") and not building.is_canopy:
            dx, dz = found.get("move", (0, 0))
            rings.append([(x + dx, z + dz) for x, z in building.ring])
    built = survey.mask(rings + [[tuple(p) for p in item["ring"]] for item in extra])
    result = {
        "about": "Made by survey/measure.py from public domain data of the U.S. Geological Survey.",
        "streets": measured,
        "buildings": buildings,
        "extraBuildings": extra,
        "pavement": measure_pavement(survey, street_mask, built),
        "trees": measure_trees(survey, street_mask, built),
    }
    text = json.dumps(result, separators=(",", ":"))
    (config_path.parent / config["inputs"]["survey"]).write_text(text + "\n")
    print({name: len(value) for name, value in result.items() if name != "about"}, f"{len(text) / 1024:.0f} KB")


if __name__ == "__main__":
    main(sys.argv[1])
