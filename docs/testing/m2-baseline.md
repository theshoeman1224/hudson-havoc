# M2 measured baseline

Measured 2026-12-31 on desktop. These numbers do not predict phone performance; phone results are in
[mobile-verification.md](mobile-verification.md).

## Repeatable scenario

The performance test restarts the scene, rides a fixed script (ramps, turns, jumps, crashes) and measures every frame.
It runs from the pause menu (30 seconds, 100 props), from the address (`?test=600&props=100`), and from `npm run bench`,
which uses 6 seconds per scenario. Simulated time is the same on every device, so a device below 12 FPS takes longer.

## Results from `npm run bench`

Hardware and browser are those of [m0-baseline.md](m0-baseline.md): 1280 x 720, production build, one run each.

| Props | CPU slowdown | Mean FPS | Frame p95 | CPU mean | CPU p95 | Rider and physics step p95 |
|---|---|---|---|---|---|---|
| 60 | none | 60 | 16.8 ms | 0.52 ms | 0.9 ms | 0.4 ms |
| 200 | none | 60 | 16.8 ms | 0.79 ms | 1.4 ms | 0.6 ms |
| 500 | none | 60 | 16.8 ms | 1.61 ms | 2.2 ms | 1.5 ms |
| 60 | 6x | 60 | 17.5 ms | 2.80 ms | 5.7 ms | 1.9 ms |
| 200 | 6x | 59 | 17.6 ms | 4.68 ms | 8.5 ms | 3.3 ms |

First load is about 0.99 MB with gzip. The scene is ready in 0.26-0.69 s from localhost.

## Memory

One minute of scripted riding with 100 props and 10 crashes, sampled every 10 seconds after garbage collection: the
JavaScript heap stayed between 10.9 and 11.2 MB, and native physics objects returned to 118 after every crash.
WebAssembly and GPU memory were not measured.

## Not verified

- Any iPhone, and heat on any phone.
- The 10-minute run from the exit gate, on desktop or phone. The user accepted M2 without it.
- One unexplained WebKit browser crash while loading the page, in a heavily parallel test run on Linux. It did not recur
  in 152 further loads of the game. Watch for reloads or crashes on a real iPhone.

## WebKit screenshots under load

With many WebKit instances in parallel on Linux, some browser screenshots showed an empty canvas. Reading pixels from
the graphics buffer straight after each frame showed that the game had drawn all 1,776 sampled frames; Chromium showed
no empty screenshots in 250. The browser tests therefore retry the visibility check. A real iPhone should still be
checked for flicker.
