# Hudson Scooter Simulator — Development Roadmap
Status: proposed initial plan | 2026-12-31

## Execution rules

Implement sequentially in small reviewable slices. Each milestone has an exit gate; do not expand the map or asset inventory before proving the previous milestone. Update README.md and relevant architecture/design/testing documentation with significant changes. Do not claim completion without evidence. Dates and effort estimates are intentionally left open until the engine/device spike establishes complexity.

### M0 — Project foundation and engine spike

- [x] Initialize TypeScript, Vite, Babylon.js with WebGL 2 fallback/baseline and a minimal 3D canvas.
- [x] Select pinned dependency versions and validate Havok loading/disposal on web.
- [x] Set up strict TypeScript, linting, formatting, Vitest, Playwright, CI and lockfile.
- [x] Scaffold only required folders; establish README setup/test/build commands.
- [x] Verify a simple scene opens on desktop and a real Android/iPhone if available. _One phone, reported by the user._
- [x] Record initial measured baseline and device/browser constraints.

Exit gate: production build passes; CI checks can run from clean checkout; test scene presents reliably. If phones are unavailable, clearly record manual device verification as pending rather than falsely passing it. No full world generation.

**Status (2026-12-31): complete; phone performance measurements still open.**
- Lint, typecheck, 37 unit/integration tests and the production build pass, including from a clean copy with `npm ci`.
- 24 browser tests pass: Chromium, emulated mobile Chromium, Firefox and emulated mobile WebKit.
- Baseline: [docs/testing/m0-baseline.md](docs/testing/m0-baseline.md). Phone steps: [docs/testing/mobile-verification.md](docs/testing/mobile-verification.md).

### M1 — Rideable vertical slice

- [x] Create a primitive electric stand-up scooter and test block with ground, slopes, simple ramps and obstacles.
- [x] Shared action input; desktop direction, acceleration/brake and jump.
- [x] Arcade handling with fixed simulation timing and third-person chase camera.
- [x] Implement graphical rider placeholder, grounding, collision and jump/land events.
- [x] Add crash/ragdoll-like visual and automatic recovery through a clear-pose strategy.
- [x] Add configurable handling parameters and automated tests for key state transitions.

Exit gate: ride, steer, jump, land, collide and automatically recover repeatably without getting stuck. Character and scooter art can remain primitive.

**Status (2026-12-31): complete. The user played it on desktop and found the scooter movement smooth.**
- Exit gate evidence: four seeded five-minute random rides through the real physics engine stay in bounds, keep moving
  and recover from every crash. Browser tests ride, jump, crash and recover by keyboard in four browser setups.
- 74 unit/integration tests and 32 browser tests pass. Baseline: [docs/testing/m1-baseline.md](docs/testing/m1-baseline.md).
- Design and tradeoffs: [docs/decisions/0003-rider-controller.md](docs/decisions/0003-rider-controller.md).

### M2 — Mobile-first controls and performance

- [x] Implement multi-touch controls, pause, camera and input cancellation/focus behavior.
- [x] Responsive layout; proposed landscape-first gameplay with safe insets and orientation handling.
- [x] Test simultaneous steer/accelerate/jump, background/resume and graphics/context failure behavior.
- [x] Add basic graphics settings and a repeatable performance scenario.
- [x] Measure on desktop and real phones; adjust quality or physics if necessary. _One Android phone measured; no
  adjustment needed. No iPhone tested._

Exit gate: controls usable and smooth on target devices; benchmark documented. Provisional goals: 30 FPS mobile, 60 FPS desktop and a 10-minute test without crash/runaway memory. If not met, document results and fix or explicitly revise targets with user agreement before expanding.

**Status (2026-12-31): complete; the user accepted the exit gate without the 10-minute run.**
- On the user's Samsung S24 Ultra (Firefox): 66 FPS, no frames below 30 FPS, and the stick and jump "feel good".
- Verified in browsers: steering, going and jumping together with two fingers using real touch injection in Chromium; pointer
  behavior in Chromium, Firefox and WebKit; layouts from 320 px wide in both orientations; background pause; graphics
  loss with and without restoration.
- Baseline and the repeatable test: [docs/testing/m2-baseline.md](docs/testing/m2-baseline.md).
- Not measured: the 10-minute run (the user chose to assume it passes) and any iPhone. Both stay open checks in
  [docs/testing/mobile-verification.md](docs/testing/mobile-verification.md).

### M3 — Character, costumes and audiovisual feedback

- [x] Add one original stylized rig and compatible animations.
- [x] Create or source authorized hot dog and pickle costume visuals.
- [x] Costume selection, all available options unlocked from start, no stat differences.
- [x] Improve crash ragdoll/recovery animation with a mobile-friendly fallback.
- [x] Add motor, surface, landing, environmental and comedic effects; volume/mute.
- [x] Verify asset provenance and license notices.

Exit gate: both costumes use the same handling/colliders, animations work, no score/progression locks, sound works after user interaction and mute is honored. Test switching and scene disposal.

**Status (2026-12-31): implemented; waiting for the user to check the sound on their phone.**
- Both costumes share the skeleton, animations, handling and crash body. Tests cover identical motion, a visible face,
  arms and legs, switching without leaks, and remembering the choice.
- Decision: [docs/decisions/0005-character-and-costumes.md](docs/decisions/0005-character-and-costumes.md).
- The user checked it on their phone and reported that everything looks good.
- Sound: retro arcade style, chosen by the user on a listening page. Tests measure the sound output of real browsers: silent
  before the first input, while paused, muted or in the background, and nothing left playing after a restart.
- Decision: [docs/decisions/0006-sound.md](docs/decisions/0006-sound.md).
- The original M3 build used procedural art and sound. The wardrobe adds local menu art. See [assets/licenses](assets/licenses/README.md).
- Not included: background ambience such as birds or traffic. Environmental sound is the road surface and objects being hit.

### M4 — Scoring and environmental sandbox

- [x] Create event-based session score, combo feedback and simple HUD.
- [x] Add trick/landing validation plus cartoon prop interactions.
- [x] Add data-driven Easter egg definitions, a few original discoveries and trigger tests.
- [x] Implement pause, restart/end session, clear score semantics and optional local settings.
- [x] Ensure no duplicate score for resting/repeated physics contact, no lifetime score or network storage.

Exit gate: fun free-roam slice with tricks, replayable discoveries and current-session points; correct scoring verified against deterministic event fixtures. No target-like real locations or injury scoring.

**Status (2026-12-31): implemented; waiting for the user to play it and judge whether it is fun.**
- Exit gate evidence: scoring is tested against fixed event lists, and whole sessions run with real physics. Each of the
  four discoveries is found by actually riding there. The same input gives the same events and score. In five minutes of
  random riding, nothing pays twice.
- Nothing about the score is stored or sent; a browser test checks storage, cookies and requests.
- 191 unit/integration tests and 90 browser tests pass in Chromium, emulated mobile Chromium and Firefox. WebKit
  runs only in CI, because this computer lacks its system libraries.
- Decision: [docs/decisions/0007-scoring-and-sandbox.md](docs/decisions/0007-scoring-and-sandbox.md). Baseline:
  [docs/testing/m4-baseline.md](docs/testing/m4-baseline.md).
- Not checked: tricks with real thumbs, the new sounds by ear, and performance on a phone.

### Rider and outfit selection — user-requested M3 extension

- [x] Add Man and Woman as independent choices for Hot dog, Pickle, Rocker and Emo.
- [x] Show front and back previews inside Pause, and remember both choices without resetting the ride.
- [x] Verify all eight models against the existing 16,000-vertex limit, shared animation and disposal checks.

Lint, type checking, the production build and 212 unit and integration tests pass. Playwright passed 93 cases in
desktop Chromium, emulated mobile Chromium and desktop Firefox. Six touch-only cases were skipped on desktop.
The wardrobe fits the five tested phone sizes from 320 × 568 through 844 × 390. WebKit remains a CI check.
See [the wardrobe decision](docs/decisions/0008-wardrobe.md). Physical phone verification remains open.

### M5 — Geographic prototype and streaming

- [x] Build offline Python GIS/asset generation tool with synthetic test fixtures and documented input metadata/licensing.
- [x] Obtain licensed/permitted geographic and elevation inputs, generate metric-coordinate terrain, road and generic building meshes.
- [x] Introduce chunk manifest, stable IDs, simplified collisions, async loading/unloading and a failure fallback.
- [x] Pilot a small representative town area; verify geographic resemblance without loading excessive assets.
- [x] Keep fictional gameplay placements independent of source map data.
- [x] Document source attribution, data dates, corrections, generated files and reproducibility.

Exit gate: pilot area is navigable without holes, blocking road seams or uncontrolled memory growth; coordinate transforms and chunk rules tested. If pilot performance fails, optimize or simplify before expansion.

**Status (2026-12-31): implemented for the pilot; waiting for the user to ride it, and not yet tried on a phone.**
- Pilot: 1152 x 1024 m, 72 chunks, streets from OpenStreetMap; hills, roofs, trees and pavement from USGS lidar. Open it with **Hudson** in the pause menu.
- Exit gate evidence: a test with real physics finds no holes, rides every public road in both directions without a bump,
  and ends five laps with the same number of objects as one. Coordinates and chunk rules have their own tests.
- Performance on this desktop is better than on the test block, also with a 6x slowdown.
- Decision: [docs/decisions/0009-geographic-data-and-streaming.md](docs/decisions/0009-geographic-data-and-streaming.md). Baseline:
  [docs/testing/m5-baseline.md](docs/testing/m5-baseline.md).
- Not checked: phones, slow mobile connections, and whether it resembles the place to someone who knows it.

### M6 — Moving traffic

- [x] Construct a simplified fictional lane/path graph from pilot road geometry.
- [x] Implement vehicle following, spacing, simple junction behavior and bounded spawn/despawn.
- [x] Provide simple vehicle collision proxies, safe player recovery and chunk-boundary handling.
- [x] Add repeatable traffic scenarios and adjustable traffic density.
- [ ] Confirm browser/mobile performance under traffic load. (Browser done; phone waits for the user.)

Exit gate: traffic moves coherently through a pilot area; bounded entities and no persistent stuck states, explosive collisions or visible spawn-on-player behavior.

**Status (2026-12-31): implemented; phone performance and feel wait for the user.**
- Exit gate evidence: thirty simulated minutes without overlaps, stuck vehicles or any appearing within 146 m of the rider; crashes
  with real physics stay bounded, and the rider always gets up clear of vehicles.
- Decision: [docs/decisions/0010-traffic.md](docs/decisions/0010-traffic.md). Baseline: [docs/testing/m6-baseline.md](docs/testing/m6-baseline.md).
  What a person should check: [docs/testing/manual-checks.md](docs/testing/manual-checks.md).

### M7 — Hudson map expansion and polish

- [x] Expand the procedurally generated town in stages.
- [x] Add selected benign recognizable exterior landmarks, scenery, ramps and local-inspired original jokes.
- [x] Increase prop variety and optional costume choices only if needed. (Not needed: the town reuses the props of the test block.)
- [x] Optimize mesh/material/texture size, LOD, collider count, streaming, and fixed-day lighting. (Measured: cost does not grow with the map, so no LOD.)
- [x] Verify navigation, camera, controls, scores, traffic and discovery behavior across multiple chunks.
- [ ] Review geographic fidelity vs. travel distance and simplify if it improves play. (Distances are real; whether rides feel too long is for the user.)

Exit gate: sufficient recognizable playable area, reliable traversal and sustained target-device performance. No requirement to model every building or add interiors. Record any map compression or omissions.

**Status (2026-12-31): implemented; phone performance, resemblance and jokes wait for the user.**
- The town is 3.3 x 1.4 km in 286 chunks and replaces the pilot. The game opens there. Nine play areas hold eight discoveries.
- Exit gate evidence: every public road can be ridden in both directions, every ramp and discovery works with real physics, and the
  frame cost equals the pilot's, also with a 6x slowdown.
- Omissions: no bridges over the river, tracks, signs or traffic lights. Nothing is compressed.
- Decision: [docs/decisions/0011-town-map-and-play-areas.md](docs/decisions/0011-town-map-and-play-areas.md). Baseline:
  [docs/testing/m7-baseline.md](docs/testing/m7-baseline.md).

### M8 — Web release and mobile packaging

- [x] Prepare production static asset hosting; smoke test deployed build and attribution.
- [x] Add PWA manifest/icons and optional bounded offline caching if practical; install/update behavior tests.
- [x] Configure Capacitor Android wrapper after browser release quality is acceptable.
- [ ] Configure iOS wrapper with macOS/Xcode access or appropriate build service; physical iOS verification and signing. (Builds and starts on GitHub; a real iPhone and signing wait for the user.)
- [x] Review current store guidelines and platform requirements, accessibility, privacy and asset licenses.
- [x] Update user-facing README, support matrix, release instructions and known limitations.

Exit gate: verified web release; Android/iOS builds only labeled available when actually built/tested. Store approval, accounts, signing credentials and distribution can be separate decisions.

**Status (2026-12-31): website published and checked; both apps build; real phones, signing and stores wait for the user.**
- Exit gate evidence: commit `63db2dc` is live at https://hudson-havoc.pages.dev. All 16 checks of `npm run smoke` passed on it: headers, pages, real
  404s, riding in town, credits and license link, and playing again without a connection.
- The Android app was built and ridden in an emulator. The iOS app was built on GitHub and started in a simulator, where it shows the town, but nobody rode it. Neither was tried on a phone.
- Decision: [docs/decisions/0012-release-and-phone-apps.md](docs/decisions/0012-release-and-phone-apps.md). Baseline:
  [docs/testing/m8-baseline.md](docs/testing/m8-baseline.md). How to release, and what the stores require: [docs/release.md](docs/release.md).

### After M8 — user-requested updates

Requested by the user on 2027-01-01. Each is merged and published separately. Open questions are in
[docs/follow-up-questions.md](docs/follow-up-questions.md).

- [x] **Yellow lines closer together.** Every marked street has a double yellow line in the middle, 0.17 m apart, instead of two lines
  3.4 m apart on wide streets and one thick line elsewhere.
- [x] **Speed checked, and made visible.** The number was right: on the published game, 55.9 m of Central Street passed in 4.00 s at a
  shown 50 km/h, which is 50.3 km/h. It looked slow, so the view now widens with speed and the ground has a faint grain.
  See [the check](docs/testing/speed-check.md).
- [x] **Sound on iPhones.** Three causes of silence found and fixed: the silent switch, sliding thumbs that do not unlock sound, and audio
  that stays dead after a call or in the background. Acted out in browser tests; a real iPhone still has to confirm it.
- [x] **The lady and her dog on the front lawn.** They talk when the rider comes near or hits them. Looks and texts are lists in
  `src/world/neighbors.ts`; see [how to change them](docs/characters.md). Each has a speech bubble that follows their head. Seen in
  desktop and emulated phone browsers, not yet on a phone.
- [x] **Front flip and a page with all tricks.** Hold up (or push the stick up) for the front flip. **Pause → Tricks** explains each trick
  for the controls in use.
- [x] **Swapped touch controls.** **Pause → Swap stick and Jump** moves the stick to the right and Jump to the left, and is remembered.
  Tested with synthetic touches in browsers, not yet on a phone.

### Scooter selection

- [x] Compare and switch between Classic, Hornet, Redline, Moonshot and Quackzilla in Pause.
- [x] Verify acceleration, top speed, turning and jump height with Havok. Check switching, saved preferences and
  the phone layouts in Playwright. See [the lineup and test notes](docs/testing/scooters.md).
- [x] Set Quackzilla to 150 km/h, 150% handling and a 5 m jump. Verified full-speed travel and the velocity
  reported to traffic, including recovery after a crash.
- [ ] Check handling and performance on a physical phone.

### People, honks and things to pick up

Requested by the user on 2027-01-01. Each is merged and published separately. Open questions are in
[docs/follow-up-questions.md](docs/follow-up-questions.md).

- [x] **Families on the sidewalks, and kids on the school's field.** Six families and 20 kids. Tests walk them around on the real map and find
  nobody in a house, a tree or a traffic lane.
- [x] **Points and ridiculous flights.** 1,000 points for a kid and 250 for an adult, per hit. Six ways to fly, and 24 remarks.
- [x] **Honks.** Drivers honk as soon as they brake for the rider and while stuck behind them, with five horns and a hop.
- [x] **Gas cans.** Objects to pick up, and a 5 s boost beyond top speed that wears off slowly.
- [x] **Beer.** Hiccups that make the scooter hop and sway, and eight comments by the rider.
- [x] **Kiwis.** A pile on the street 3 s later, and eight more comments.

All of it together costs about 1 ms of processor time per frame on a processor slowed down 6x, and no frames; see
[the measurement](docs/testing/people-and-pickups.md). It was not tried on a real phone yet.

### Post-release maintenance — SonarQube review (2027-01-01)

- Both web CI jobs install the locked dependencies with lifecycle scripts disabled, matching the phone builds.
- A clean install passed 422 Vitest tests and 80 generator tests. The Hudson map matched the checked-in files
  byte for byte. Traffic tests cover adjacent removals in order and reject non-finite lane speeds and lengths.
- Compared with `1b50d3f`, the scooter and streetwear mesh buffers and both Chromium menu preview sheets matched.
  Synthetic streets, roofs, building offsets, outline turns and photo tiles gave the same survey results.
- Left the empty iOS scene delegate and conditional Chromium multi-touch tests in place. Their existing comments
  explain the platform constraints. Four survey warnings refer to Python's `dataclasses.replace`, which preserved
  the concrete `Features`, `Building` and `Road` types in a local fixture.

## Cross-milestone quality gates

Every significant change should:
1. Build with a clean dependency install; zero type errors and required lint/test gates pass.
2. Add or update relevant automated tests, including regression tests for bugs.
3. Verify functionality against stated acceptance criteria.
4. Update README and relevant design, architecture, roadmap, testing or ADR documents.
5. Record measured performance impacts for world/physics/rendering changes when practical.
6. Identify manual checks not executed, unavailable hardware, assumptions and risks.

Suggested CI checks (implement scripts and keep README exact):
- npm ci --ignore-scripts
- npm run lint
- npm run typecheck
- npm run test
- npm run build
- npm run test:e2e
- world-generator lint/test commands when introduced

Target test coverage is meaningful behavior/branch coverage for core simulation and scoring, not a blanket arbitrary percentage. Report coverage when configured; prevent coverage regressions in mature modules.

## Definition of first playable release

A browser-based third-person single-player free-roam game with:
- Electric scooter arcade handling and jumps.
- Two riders and four interchangeable outfits, immediately available.
- Automatic recovery after comedic crashes.
- Fixed daytime, exterior-only recognizable Hudson-inspired play area, moving fictional traffic.
- Current session score, cartoon prop interactions and discoverable Easter eggs.
- Scooter/environment/comedic effects and volume/mute.
- Usable desktop and mobile controls, verified performance and documented limitations.

Native app binaries, full town fidelity and additional costumes are later releases/optional expansions, not prerequisites for proving the first playable slice.

## Not planned

Multiplayer, account/backend, persistent score, matchmaking, shopping/progression, character creator, interiors, dynamic day/night, photorealistic fidelity or mandatory online gameplay.
