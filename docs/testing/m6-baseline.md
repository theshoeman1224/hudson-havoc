# M6 measured baseline

Measured 2026-12-31 with `npm run bench`, on the hardware and with the method of [m2-baseline.md](m2-baseline.md). Desktop
only; phone results belong in [mobile-verification.md](mobile-verification.md).

## The pilot map with traffic

| Limit | Vehicles at the end | CPU slowdown | Mean FPS | CPU mean | CPU p95 | Physics p95 |
|---|---|---|---|---|---|---|
| 0 | 0 | none | 60 | 0.78 ms | 1.1 ms | 0.3 ms |
| 16 (Normal) | 15 | none | 60 | 1.02 ms | 1.5 ms | 0.5 ms |
| 28 (Busy) | 19 | none | 60 | 0.88 ms | 1.3 ms | 0.5 ms |
| 0 | 0 | 6x | 59 | 3.57 ms | 5.8 ms | 1.6 ms |
| 16 (Normal) | 15 | 6x | 58 | 4.62 ms | 7.4 ms | 2.2 ms |
| 28 (Busy) | 19 | 6x | 57 | 5.06 ms | 7.2 ms | 2.2 ms |

Each row is one run of 6 s with the same vehicles, so differences of a few tenths are noise. Where the test rides, the streets hold
fewer vehicles than Busy allows. Deciding where vehicles go takes about 0.03 ms per step; the rest is physics and drawing.
The lanes add 81 KB (27 KB with gzip) to the first visit of a map.

## Automated checks

- `tests/integration/traffic.test.ts`: three times ten minutes on the pilot's streets. Vehicles never overlap, none stands for
  25 s, and they appear and vanish 146 m or more from the rider, where the haze hides them. Same seed, same traffic.
- `tests/integration/trafficRide.test.ts`, with real physics: driven bodies go where they are sent; the rider crashes
  against a vehicle and gets up clear of it; a hit never throws the rider faster than 25 m/s or higher than 6 m; standing in the way
  gets a horn and no crash; a four-minute wild ride through town ends every crash within 3 s and leaves no bodies behind.
- `tools/world-generator/tests/test_lanes.py`: right-hand side, all ways through a crossing, order, one-way and split
  streets, dead ends, map edges, and lanes staying on the pavement.
- `tests/e2e/map.spec.ts`: vehicles drive in the browser, the setting applies and is remembered, and a map without lanes still opens.

## Not measured

Phones, and how traffic feels: whether amount, speed, horn and junctions are fun is for a person to judge
([manual checks](manual-checks.md)).
