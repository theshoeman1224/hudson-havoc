# M1 measured baseline

Measured 2026-12-31 with `npm run bench`. **Desktop only. These numbers do not predict phone performance.**

Environment and method match [m0-baseline.md](m0-baseline.md), with two differences: the scene is the M1 test block,
and the accelerate key is held so that riding is included. Scenarios run one at a time, one run each.

| Props | CPU slowdown | Mean FPS | Frame p95 | CPU mean | CPU p95 | Rider and physics step p95 |
|---|---|---|---|---|---|---|
| 60 | none | 60 | 16.8 ms | 0.51 ms | 0.9 ms | 0.3 ms |
| 200 | none | 60 | 16.8 ms | 0.93 ms | 1.5 ms | 0.6 ms |
| 500 | none | 60 | 16.8 ms | 1.62 ms | 2.2 ms | 1.5 ms |
| 60 | 6x | 60 | 17.5 ms | 2.20 ms | 3.8 ms | 1.4 ms |
| 200 | 6x | 60 | 17.5 ms | 3.37 ms | 5.9 ms | 2.5 ms |

First load is about 0.99 MB with gzip, and the scene is ready in 0.26–0.54 s from localhost.

## Not verified

- Detailed handling feel. The user reported smooth movement on desktop; nothing more specific was recorded.
- Phone performance, memory use, long sessions and graphics-context loss.
