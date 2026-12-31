# M4 measured baseline

Measured 2026-12-31 with `npm run bench`, on the hardware and with the method of [m2-baseline.md](m2-baseline.md). Desktop
only; phone results belong in [mobile-verification.md](mobile-verification.md).

"Props" is the number of loose crates and balls. M4 always adds 27 more objects (cones, bins, pins and beach balls), 4
landmarks and 2 gadgets, so the same row is a heavier scene than in M3.

| Props | CPU slowdown | Mean FPS | CPU mean, M3 | CPU mean, M4 | CPU p95, M4 |
|---|---|---|---|---|---|
| 60 | none | 60 | 0.66 ms | 0.82 ms | 1.6 ms |
| 200 | none | 60 | 0.98 ms | 1.41 ms | 2.2 ms |
| 500 | none | 60 | 1.87 ms | 2.36 ms | 3.4 ms |
| 60 | 6x | 59 | 3.63 ms | 4.38 ms | 7.9 ms |
| 200 | 6x | 59 | 5.75 ms | 6.21 ms | 9.5 ms |

First load is about 1.0 MB with gzip. The scene is ready in 0.34-0.96 s from localhost. The slowed-down rows vary by up to
about 1.5 ms between runs.

## Sound

The four new effects were rendered offline and compared with the older ones by their loudest 0.1 s. Their levels were then
set so that all four come out at about 0.106 RMS, the same as the jump, landing, bump and recovery sounds.
