"""Geographic coordinates to local meters.

A transverse Mercator projection on the WGS 84 ellipsoid, centered on the map (Snyder, "Map
Projections: A Working Manual", 1987, equations 8-9 to 8-15). With a scale of 1 at the center, a
town-sized map is true to scale within a few millimeters per kilometer.

Game axes: x points east, z points north and y points up.
"""

from math import cos, radians, sin, sqrt, tan

WGS84_RADIUS = 6378137.0
WGS84_FLATTENING = 1 / 298.257223563
_E2 = WGS84_FLATTENING * (2 - WGS84_FLATTENING)
_EP2 = _E2 / (1 - _E2)


def _meridian_arc(lat: float) -> float:
    e2, e4, e6 = _E2, _E2**2, _E2**3
    return WGS84_RADIUS * (
        (1 - e2 / 4 - 3 * e4 / 64 - 5 * e6 / 256) * lat
        - (3 * e2 / 8 + 3 * e4 / 32 + 45 * e6 / 1024) * sin(2 * lat)
        + (15 * e4 / 256 + 45 * e6 / 1024) * sin(4 * lat)
        - (35 * e6 / 3072) * sin(6 * lat)
    )


class LocalProjection:
    def __init__(self, lat: float, lon: float, scale: float = 1.0) -> None:
        if not (-80 <= lat <= 80 and -180 <= lon <= 180):
            raise ValueError(f"origin out of range: {lat}, {lon}")
        self.lat = lat
        self.lon = lon
        self._scale = scale
        self._arc = _meridian_arc(radians(lat))

    def to_local(self, lat: float, lon: float) -> tuple[float, float]:
        """Returns (x, z): meters east and north of the origin."""
        phi = radians(lat)
        n = WGS84_RADIUS / sqrt(1 - _E2 * sin(phi) ** 2)
        t = tan(phi) ** 2
        c = _EP2 * cos(phi) ** 2
        a = radians(lon - self.lon) * cos(phi)
        x = n * (a + (1 - t + c) * a**3 / 6 + (5 - 18 * t + t**2 + 72 * c - 58 * _EP2) * a**5 / 120)
        north = n * tan(phi) * (
            a**2 / 2
            + (5 - t + 9 * c + 4 * c**2) * a**4 / 24
            + (61 - 58 * t + t**2 + 600 * c - 330 * _EP2) * a**6 / 720
        )
        z = _meridian_arc(phi) - self._arc + north
        return x * self._scale, z * self._scale

    def to_geographic(self, x: float, z: float) -> tuple[float, float]:
        """Returns (lat, lon). Found by iteration, so that it always agrees with `to_local`."""
        lat, lon = self.lat, self.lon
        for _ in range(20):
            at_x, at_z = self.to_local(lat, lon)
            dx, dz = (x - at_x) / self._scale, (z - at_z) / self._scale
            if abs(dx) < 1e-7 and abs(dz) < 1e-7:
                return lat, lon
            phi = radians(lat)
            w = sqrt(1 - _E2 * sin(phi) ** 2)
            meridian_radius = WGS84_RADIUS * (1 - _E2) / w**3
            lat += dz / meridian_radius / radians(1)
            lon += dx * w / (WGS84_RADIUS * cos(phi)) / radians(1)
        raise ValueError(f"no geographic position for {x}, {z}")
