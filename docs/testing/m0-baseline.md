# M0 measured baseline

Measured 2026-12-31 with `npm run bench`. **Desktop only. These numbers do not predict phone performance**; phone
results belong in [mobile-verification.md](mobile-verification.md).

_Historical: M1 replaced this scene. Current numbers are in [m1-baseline.md](m1-baseline.md)._

## Environment

- AMD Ryzen 9 9950X, NVIDIA GeForce RTX 5060 Ti, Linux, Node 22.22.1
- Chromium 161.0.8219.4, headless, using the real GPU (ANGLE on OpenGL)
- 1280 × 720, pixel ratio 1, production build served from localhost

## Method

Each scenario loads a new page and drops the bodies onto a ramp. Statistics cover the latest 300 frames, read once
330 physics steps have run, so falling and colliding are included. Scenarios run one at a time. "CPU" is
main-thread time per frame for simulation plus draw submission; it excludes GPU time. "6x" uses Chromium's CPU
throttling, which is a stress test and not a phone simulation.

## Frame results

| Bodies | CPU slowdown | Mean FPS | Frame p95 | CPU mean | CPU p95 | Physics step p95 |
|---|---|---|---|---|---|---|
| 60 | none | 60 | 16.8 ms | 0.41 ms | 0.6 ms | 0.3 ms |
| 200 | none | 60 | 16.8 ms | 0.91 ms | 1.4 ms | 0.9 ms |
| 500 | none | 60 | 16.8 ms | 1.83 ms | 2.3 ms | 1.7 ms |
| 60 | 6x | 60 | 17.5 ms | 1.52 ms | 3.4 ms | 1.4 ms |
| 200 | 6x | 60 | 17.4 ms | 3.15 ms | 6.1 ms | 2.7 ms |

FPS is capped at 60 by the display rate, so compare CPU times rather than FPS. One run per scenario; an earlier run
the same day differed by up to 1.3 ms at CPU p95.

## Load results

- First load: 8 requests, 3.51 MB raw, about 1.0 MB with gzip. The Havok module is about 0.66 MB of that and the
  main script about 0.30 MB.
- Page start to first scene: 0.37–0.49 s from localhost, so network time is not included.

## Browser constraints

- WebGL 2 and WebAssembly are required.
- The browser suite passed on Chromium 161, Firefox and WebKit from Playwright 1.66.1, on Linux. In this
  environment the WebKit run used system libraries unpacked to a temporary folder rather than installed.
- Memory use, thermal behavior, long sessions and graphics-context loss have not been measured. The last three are
  M2 work.
