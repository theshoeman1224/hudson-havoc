# M7 measured baseline

Measured 2026-12-31 with `npm run bench`, on the hardware and with the method of [m2-baseline.md](m2-baseline.md). Desktop
only; phone results belong in [mobile-verification.md](mobile-verification.md).

## The town map

3328 x 1408 m: 286 chunks, 1,346 buildings, 15,710 trees, 81 m between the lowest and highest ground, 518 lanes. All chunks together are
15.4 MB, or 4.7 MB with gzip, but only those near the rider are downloaded. A first visit downloads about 1.3 MB with gzip.

| Place | Vehicles at the end | CPU slowdown | Mean FPS | CPU mean | CPU p95 | Ready after |
|---|---|---|---|---|---|---|
| Test block, 60 props | 0 | none | 60 | 1.02 ms | 1.7 ms | 1.56 s |
| Test block, 500 props | 0 | none | 60 | 1.98 ms | 2.7 ms | 1.41 s |
| Test block, 60 props | 0 | 6x | 59 | 4.74 ms | 7.7 ms | 2.14 s |
| Test block, 200 props | 0 | 6x | 59 | 6.77 ms | 11.5 ms | 1.94 s |
| Town | 0 | none | 60 | 0.77 ms | 1.2 ms | 0.41 s |
| Town, Normal traffic | 15 | none | 60 | 0.83 ms | 1.3 ms | 0.44 s |
| Town, Busy traffic | 20 | none | 60 | 1.19 ms | 1.6 ms | 0.38 s |
| Town | 0 | 6x | 59 | 4.05 ms | 6.0 ms | 1.21 s |
| Town, Normal traffic | 15 | 6x | 58 | 4.48 ms | 6.7 ms | 1.22 s |
| Town, Busy traffic | 20 | 6x | 57 | 5.06 ms | 8.3 ms | 1.20 s |

Each row is one run of 6 s from localhost, near the start, so differences of a few tenths are noise. Four times the area costs the
same as the pilot, because haze and chunk loading bound what is there. That is why there are no simpler distant models.

The test block starts about 1 s later than in the M5 table. All of it is this computer's OpenGL driver compiling one
shader, the rider's shadow without haze. With Vulkan or software drawing both places are ready within 0.1 s of each other.

## Accuracy

Against the laser scan, elevations differ by 0.12 m (standard deviation). Roofs of 1,352 buildings, and trees, pavement and the widths of 87
streets were measured as for the pilot.

## Automated checks

- `tests/integration/hudsonMap.test.ts`, with real physics: no holes in the ground or at chunk edges, every public road can be ridden
  from end to end in both directions, and laps leave nothing behind.
- `tests/integration/hudsonAreas.test.ts`, on the real map: every object stands on open ground, clear of houses, trees and streets; every
  ramp launches the rider, who lands it; every discovery can be reached from at least three of six directions; the donut can be cleared
  with a trick, and all ten pins can be bowled over.
- `tests/integration/playAreas.test.ts`: areas wait for their ground, leave no bodies behind, and score once however often they return.
- `tests/integration/traffic.test.ts` and `trafficRide.test.ts` now run on the whole town. The wild ride used to end up pushing against one
  waiting car for minutes; it now moves on to the next, and crashes 11 to 32 times in four minutes with eight different seeds.
- `tests/e2e/map.spec.ts`: the game opens in town, and the menu switches to the test block and back.

## Not measured

Phones, mobile connections, and whether the town is recognizable and fun ([manual checks](manual-checks.md)).
