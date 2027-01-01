# Scooter checks

![Five scooter designs with acceleration, top speed, handling and jump height](scooter-lineup.png)

Captured in desktop Chromium with Quackzilla selected. The listed jumps are level-ground estimates
from launch speed squared divided by twice gravity. The speed display rounds to whole km/h.

## Automated checks

- `npm run test -- tests/integration/riderSimulation.test.ts tests/integration/sandbox.test.ts`
  checks acceleration after half a second, steady speed, full-speed turning and jump apex with Havok
  at 60 steps per second. All five jumps peak within 5 cm of their estimates, including Quackzilla’s 5 m jump.
  Switching mid-jump gives one landing. At the test block edge, Quackzilla hits the boundary and
  recovers on solid ground. Before the fence fix the same jump fell out of the world.
- `npm run test -- tests/integration/trafficRide.test.ts` checks that Quackzilla travels 41.67 m in one
  second at full throttle on level ground after accelerating. Traffic receives the same speed and sees
  zero velocity when the rider moves to a safe recovery spot.
- `npm run test:e2e -- tests/e2e/scooters.spec.ts` checks the five choices, stable mesh and physics
  body counts, keyboard navigation, a high jump after switching and speed after reloading. The comparison
  fits 320 × 568, 390 × 844, 568 × 320, 780 × 360, 844 × 390 and 1280 × 720 in Chromium,
  emulated mobile Chromium, Firefox and emulated mobile WebKit. WebKit stopped at the first and last radio
  buttons until the picker handled wrapping explicitly. The test checks focus and selection in both directions.
  The preview sheet adds about 50 KiB.

## Browser speed check

On 2027-01-01, desktop Chromium at 960 × 540 ran the local production build on the synthetic map
with traffic disabled. After selecting Quackzilla in Pause and holding W, the HUD showed 150 km/h
at 41.67 m/s. From step 160 to 218 the rider went from z = −2.88 m to 37.27 m with no crash,
averaging 149.5 km/h along the road across those 58 steps.

## Still to try on a phone

Compare cornering in town on Hornet and Redline. Check trick timing on Moonshot, try Quackzilla near
a map edge and watch for loading pauses at full speed. Check tap targets and safe areas in both
orientations. Physical-device measurements remain open.
