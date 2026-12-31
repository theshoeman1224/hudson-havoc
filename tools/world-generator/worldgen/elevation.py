"""Elevation samples on a regular grid of latitudes and longitudes."""

import json
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class ElevationGrid:
    """`rows` run from south to north, and each row from west to east. Values are meters."""

    south: float
    west: float
    lat_step: float
    lon_step: float
    rows: list[list[float]]

    def __post_init__(self) -> None:
        if self.lat_step <= 0 or self.lon_step <= 0:
            raise ValueError("elevation steps must be positive")
        if len(self.rows) < 2 or len(self.rows[0]) < 2:
            raise ValueError("elevation needs at least 2 x 2 samples")
        if any(len(row) != len(self.rows[0]) for row in self.rows):
            raise ValueError("elevation rows differ in length")
        for row in self.rows:
            for value in row:
                # Also catches NaN and the huge negative numbers that mark missing data.
                if not -500 < value < 9000:
                    raise ValueError(f"missing or impossible elevation: {value}")

    @staticmethod
    def load(path: Path) -> "ElevationGrid":
        data = json.loads(path.read_text())
        return ElevationGrid(
            data["south"], data["west"], data["latStep"], data["lonStep"], data["rows"]
        )

    def at(self, lat: float, lon: float) -> float:
        row = (lat - self.south) / self.lat_step
        column = (lon - self.west) / self.lon_step
        last_row, last_column = len(self.rows) - 1, len(self.rows[0]) - 1
        if not (0 <= row <= last_row and 0 <= column <= last_column):
            raise ValueError(f"no elevation data at {lat}, {lon}")
        r, c = min(int(row), last_row - 1), min(int(column), last_column - 1)
        dr, dc = row - r, column - c
        low, high = self.rows[r], self.rows[r + 1]
        return (low[c] * (1 - dc) + low[c + 1] * dc) * (1 - dr) + (
            high[c] * (1 - dc) + high[c + 1] * dc
        ) * dr
