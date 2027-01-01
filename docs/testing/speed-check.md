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
