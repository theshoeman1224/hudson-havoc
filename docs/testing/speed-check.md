# Is the shown speed right?

Checked on 2027-01-01, because 50 km/h did not feel that fast. **The number is right.**

| Question | Result |
|---|---|
| Does the rider cover the distance? | Published game, Central Street: 55.9 m in 4.00 s of game time, or 50.3 km/h, while the game showed 50 km/h |
| Does game time run as fast as a clock? | Yes: 4.00 s by the clock for the same ride, at 60 FPS. Only below 12 FPS does the game slow down |
| Is the town to scale? | Yes: one unit is one meter. `tests/integration/hudsonMap.test.ts` compares it with the source coordinates |
| Are the streets to scale? | Yes: widths are measured from laser scans. Central Street is 15 m wide with its shoulders, which makes any speed look lower |

It was measured in desktop Chromium on the development computer, not on a phone. `tests/integration/riderSimulation.test.ts` keeps the
distance and the shown speed together.

## Why it felt slow, and what changed

The view was narrow and never changed, and streets and grass were plain colors, so nothing close to the rider moved past.

- The view widens from 46 to 62 degrees with speed and the camera moves 24% closer (`CHASE_CAMERA` in `src/config/gameConfig.ts`).
  Devices set to reduced motion keep the fixed view.
- Streets, paths and grass of the town have faint spots (`src/rendering/groundGrain.ts`): one generated 256 x 256 texture, no download.

## Cost of the updates of 2027-01-01

Measured on the same desktop in full Chromium with the processor slowed down 6x: the town with Normal traffic for 5 s, three runs each,
alternating between the version before the updates (`4510317`) and the one with all of them (lines, speed, sound, lawn, front flip, swapped
controls).

| | Before | After |
|---|---|---|
| Frame time, mean | 17.4 to 17.5 ms | 17.4 to 17.5 ms |
| CPU per frame, mean | 3.4 to 3.6 ms | 3.8 to 3.9 ms |
| CPU per frame, p95 | 5.7 to 6.0 ms | 6.7 to 7.3 ms |
| Objects in view of the engine | 111 | 205 |

The additional objects are mostly the parts of the lady and the dog. They are instances of the same four shapes, so they add no draw
calls. What the ground texture costs the graphics chip of a phone is not measured.
