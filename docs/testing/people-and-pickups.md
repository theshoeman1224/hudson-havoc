# People and things to pick up: cost

Measured on 2027-01-01 on the development desktop, in full Chromium with the processor slowed down 6x. Production builds of the version
before (`f7776e7`) and the one with all of it: families, hits, honks, gas cans, beer and kiwis. Town with Normal traffic, 6.5 s of riding,
1280 x 720, two runs each, one after the other.

| | Start, before | Start, after | School field, before | School field, after |
|---|---|---|---|---|
| Frame time, mean | 16.9 to 17.0 ms | 17.1 ms | 16.7 to 16.9 ms | 16.7 ms |
| CPU per frame, mean | 4.2 to 4.7 ms | 5.0 to 5.8 ms | 3.2 to 3.3 ms | 3.7 to 5.4 ms |
| CPU per frame, p95 | 5.5 to 6.3 ms | 7.4 to 8.5 ms | 4.9 to 5.2 ms | 7.2 to 7.9 ms |
| Simulation step, mean | 1.1 to 1.3 ms | 1.1 to 1.4 ms | 1.0 to 1.1 ms | 0.8 to 1.3 ms |
| Objects in view of the engine | 201 to 204 | 309 to 311 | 71 to 73 | 274 |

The game stays at 60 FPS. People are instances of shared shapes: everybody with the same look shares draw calls. The main script grew by
29 KB (2.6%) before compression.

Nobody was hit during these runs, other programs were running on the computer, and no phone was measured. The phone is what counts; see
[mobile-verification.md](mobile-verification.md).
