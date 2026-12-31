# M5 measured baseline

Measured 2026-12-31 with `npm run bench`, on the hardware and with the method of [m2-baseline.md](m2-baseline.md). Desktop
only; phone results belong in [mobile-verification.md](mobile-verification.md).

## The pilot map

1152 x 1024 m around a stretch of Central Street: 72 chunks, 326 buildings, 4,547 trees, 3.1 MB before compression (1.0 MB with gzip), 38 m between the lowest
and highest ground. The user chose the area; an earlier pilot further south was replaced before anyone else saw it.

| Place | CPU slowdown | Mean FPS | CPU mean | CPU p95 | Ready after |
|---|---|---|---|---|---|
| Test block, 60 props | none | 60 | 0.87 ms | 1.5 ms | 0.50 s |
| Test block, 200 props | none | 60 | 1.30 ms | 2.2 ms | 0.34 s |
| Test block, 500 props | none | 60 | 2.16 ms | 3.3 ms | 0.35 s |
| Test block, 60 props | 6x | 59 | 5.04 ms | 8.0 ms | 0.98 s |
| Test block, 200 props | 6x | 59 | 4.84 ms | 8.7 ms | 0.80 s |
| Pilot map | none | 60 | 0.64 ms | 1.1 ms | 0.37 s |
| Pilot map | 6x | 59 | 2.83 ms | 5.5 ms | 1.25 s |

Other programs were busy at the start of this run. Compare rows within the table only.
Each row is one run of 6 s from localhost. A first visit that starts on the map downloads about 1.2 MB with gzip.

## Accuracy

Against about 6,000 points of the laser scan, the elevations differ by 0.13 m (standard deviation), without a shift that would
fit better. Before a fix on the same day it was 4 m. The ground beside roads differs more, because the game levels it.

## Automated checks of the pilot

`tests/integration/pilotMap.test.ts`, with real physics:

- Ground below every point of a 3.7 m grid and every 0.9 m along all inner seams.
- Every point of every public road in the source data is paved in the game. The test uses its own, simpler projection.
- A rider follows every residential, tertiary and secondary road from end to end in both directions, at up to 9 m/s, without
  a bump or crash. An obstacle placed on one road for a trial made the test fail at that spot.
- Five laps around the map end with the same number of physics objects, meshes and geometries as one lap.

The projection matches the published UTM position of the CN Tower to within 1 m, the precision of that value.

## Not measured

Phones, slow or unreliable real connections, long sessions, and memory of the graphics driver.
