# Scooter preview checks

![Five scooter designs with acceleration, top speed, handling and jump height](scooter-lineup.png)

Captured in desktop Chromium with Quackzilla selected. The listed jumps are level-ground estimates
from launch speed squared divided by twice gravity. The speed display rounds to whole km/h.

## Automated checks

- `npm run test -- tests/integration/riderSimulation.test.ts tests/integration/sandbox.test.ts`
  checks acceleration after half a second, steady speed, full-speed turning and jump apex with Havok
  at 60 steps per second. Measured apexes in lineup order were 2.24, 1.95, 1.68, 4.82 and 8.97 m.
  Switching mid-jump gives one landing. At the test block edge, Quackzilla hits the boundary and
  recovers on solid ground. Before the fence fix the same jump fell out of the world.
- `npm run test:e2e -- tests/e2e/scooters.spec.ts` checks the five choices, stable mesh and physics
  body counts, keyboard navigation, a high jump after switching and speed after reloading. The comparison
  fits 320 × 568, 390 × 844, 568 × 320, 780 × 360, 844 × 390 and 1280 × 720 in Chromium,
  emulated mobile Chromium and Firefox. The preview sheet adds about 50 KiB.

## Still to try on a phone

Compare cornering in town on Hornet and Redline. Check trick timing on Moonshot, try Quackzilla near
a map edge and watch for loading pauses at full speed. Check tap targets and safe areas in both
orientations. No physical-device measurements or WebKit results for this preview yet.
