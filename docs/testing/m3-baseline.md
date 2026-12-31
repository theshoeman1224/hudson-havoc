# M3 measured baseline

Measured 2026-12-31 with `npm run bench`, on the hardware and with the method of [m2-baseline.md](m2-baseline.md), after
adding the character and costumes (hot dog worn). Desktop only; phone results belong in
[mobile-verification.md](mobile-verification.md).

| Props | CPU slowdown | Mean FPS | CPU mean, M2 | CPU mean, M3 | CPU p95, M3 |
|---|---|---|---|---|---|
| 60 | none | 60 | 0.52 ms | 0.66 ms | 1.2 ms |
| 200 | none | 60 | 0.79 ms | 0.98 ms | 1.7 ms |
| 500 | none | 60 | 1.61 ms | 1.87 ms | 2.6 ms |
| 60 | 6x | 59 | 2.80 ms | 3.63 ms | 6.1 ms |
| 200 | 6x | 59 | 4.68 ms | 5.75 ms | 8.7 ms |

First load is about 1.0 MB with gzip, 10 KB more than M2. The scene is ready in 0.33-0.88 s from localhost.

## Sound

Measured 2026-12-31. `npm run bench` never provides an input, so it runs without sound; its results stayed within normal
variation. For sound itself, a 10-second ride with 100 props and a 6x slower CPU was run twice each way in desktop Chromium:

| | Frame p95 | CPU mean per frame |
|---|---|---|
| Without sound | 17.5 ms, 17.5 ms | 2.85 ms, 2.85 ms |
| With sound | 17.5 ms, 17.5 ms | 2.84 ms, 2.94 ms |

First load is about 1.0 MB with gzip, 3 KB more than before sound. The six effects and the ride loop were compared sample
by sample with the listening page the user chose from, and are identical.
