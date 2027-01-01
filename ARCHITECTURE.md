# Hudson Scooter Simulator — Software Architecture
Status: proposed technical baseline | 2026-12-31

## 1. Technology selection

- TypeScript in strict mode; Babylon.js (WebGL 2 baseline; optional WebGPU only after testing).
- Vite and npm, with committed lockfile. Select and pin compatible dependency versions when implementation starts.
- Babylon Havok integration behind a physics interface; benchmark on mobile before expanding content. Do not implement a complex simulated two-wheel balance system.
- Blender and glTF/GLB for original models and animations.
- Python 3 for offline geographic/asset generation; introduce GIS dependencies only when needed.
- Vitest for unit and deterministic simulation tests; Playwright for browser smoke/integration tests.
- Static hosting (e.g. Cloudflare Pages), PWA distribution after core gameplay; Capacitor as a later packaging option. No backend initially.
- Linux-native development; Android packaging can be developed on Linux. Native iOS packaging/signing needs macOS/Xcode or an appropriate build service. Validate actual devices before release.

This stack is a recommendation. A short engine/physics/device spike must test WebGL, loading, performance and touch behavior before committing to expensive world generation.

## 2. System structure

```mermaid
flowchart TD
    Input[Keyboard / touch input] --> Actions[Input actions]
    Actions --> Loop[Fixed-step simulation]
    Loop --> Rider[Scooter and rider state]
    Loop --> Physics[Physics adapter]
    Loop --> Traffic[Traffic system]
    Loop --> World[World chunk manager]
    Rider --> Events[Gameplay events]
    Physics --> Events
    Events --> Scoring[Session scoring]
    Events --> Audio[Sound effects]
    Events --> Discoveries[Easter eggs]
    Rider --> Scene[Render scene and camera]
    Physics --> Scene
    Traffic --> Scene
    World --> Scene
    Scoring --> HUD[HUD and menus]
```

Dependencies flow from orchestration to components. Keep game rules independent of Babylon objects where practical. Rendering should consume simulation state, not own authoritative scores or recovery logic.

### Simulation and timing

- Use a fixed simulation timestep (proposed 60 Hz) and render as often as practical, interpolating when helpful.
- Establish one simulation clock for score combos, crashes and traffic.
- Clamp excessive elapsed time and cap catch-up steps; pause simulation on page hide to avoid runaway physics.
- Ensure one consistent physics stepping strategy with Babylon/Havok. Verify the integration's actual timestep API before implementing; avoid double-stepping.
  - Implemented in M0: `FixedStepClock` is the only clock, automatic scene stepping is disabled, and rendering interpolates. See [ADR 0002](docs/decisions/0002-physics-boundary-and-stepping.md).
- Separate state changes from visual effects. Seed random sources for repeatable tests where practical.

## 3. Proposed repository layout

```text
AGENTS.md
README.md
GAME_DESIGN.md
ARCHITECTURE.md
ROADMAP.md
package.json
package-lock.json
tsconfig.json
src/
  main.ts
  core/            # Game loop, game/session lifecycle, events
  input/           # Action abstraction and device adapters
  scooter/         # Handling, stunt detection
  player/          # Rider state, recovery, animations
  physics/         # Adapter, collision groups, query interfaces
  world/           # Asset manifest, chunk management
  traffic/         # Lane graph, simplified vehicle simulation
  scoring/         # Pure event-based score rules
  easter-eggs/     # Triggers and session discoveries
  audio/           # Web audio/effect lifecycle
  ui/              # HUD, screens, controls
  config/          # Validated game configuration
  platform/        # Browser capabilities, local settings
assets/
  source/          # Original reusable source assets (LFS if needed)
  licenses/        # Asset provenance and notices
public/
  assets/          # Runtime assets, or generated/copied at build
tools/
  world-generator/ # GIS import, processing, manifests and tests
tests/
  unit/
  integration/
  e2e/
docs/
  decisions/
  testing/
.github/workflows/
```

As of M8, `src/` contains `app` (session state), `offline` (service worker), `audio`, `traffic`, `geography` (generated maps), `core`, `config`, `input`, `scooter`, `scoring`, `easter-eggs`, `player`, `physics`, `camera`, `world`, `rendering`, `game` (session rules in `Sandbox`, composition and loop), `platform` and `ui`.

Since 2027-01-01, `src/people` holds the families and kids in town. `Crowd` moves them with the fixed step from a fixed seed, and is part of
`Sandbox`. A group exists only near the rider and where the ground below all of it is loaded; its time stands still otherwise. People have
no physics bodies: `Crowd` compares distances and reports hits, and `Sandbox` turns them into `bonked` events for score and sound. A flight is
only drawn; its place in the simulation stays where the person stood. `postureOf` turns a person's state into the angles of a body, and `PeopleView` draws it: one mesh each for the body, arm
and leg of a look, shared by everybody who has it. Ways and looks are data in `src/world/townsfolk.ts` and `src/people/looks.ts`.

No folders should be created solely to match the layout before they have a purpose. Prefer straightforward modules over premature framework abstractions.

## 4. Interfaces and state

Define typed and testable contracts:
- InputSnapshot: normalized steering, throttle, brake, jump/trick edges, camera input, pause.
- RiderState: authoritative pose, velocity, grounded status, riding/crashed/recovering mode.
- GameEvent: type, unique event ID, fixed-step timestamp, stable object ID when relevant, event-specific data.
- ScoreState: current score, combo, recently handled event IDs; session-scoped.
- WorldManifest: schema version, local coordinate origin, chunk bounds, asset IDs/URLs, colliders, traffic graph references.
- `Appearance` pairs typed `character` and `costume` IDs. The menu and renderer share these IDs. Physics and scoring receive neither.
- EasterEggDefinition: stable ID, trigger type and region/object, effect, score and repeatability.
- LocalSettings: versioned volume, camera motion, graphics and control preferences.

Implemented in M4: `GameEvent`, `SessionScore`, `EasterEgg` and `SessionSummary`. Every discovery can be found once per session, so there is no repeatability field.

Validate content manifests at load/build. Reject invalid references clearly. Use a minimal event dispatcher with explicit ownership; avoid an untyped event bus.

### Session lifecycle
Boot -> menu -> playing <-> paused -> menu/end. As built, the game boots straight into playing, and a ride ends from the pause menu with a summary.
Within playing: riding -> crashed -> recovering -> riding.
Scene destruction must release physics bodies, sound nodes, listeners and loaded assets. Ending a session resets score/discoveries. The only intended persistent game data is preferences, including the last rider and outfit.

## 5. Scooter physics and character

The garage and `RideGame` share the typed catalog in `src/config/scooters.ts`. The saved preference is a scooter
ID. Missing or unknown IDs select Classic. During a swap, `RiderSimulation.setHandling` replaces the validated
handling parameters in place. The camera and motor use the active top speed. `RiderView` replaces the deck
and bars on the existing pivots and disposes the old meshes. The physics capsule and crash proxies stay the same.
The test block extends its four fence colliders upwards to contain high jumps, as the town already does at map edges.
See [the scooter decision](docs/decisions/0013-scooters.md).

Use a pragmatic arcade controller: a single simplified rider/scooter body or shape, grounded checks, authored acceleration and air control, and predictable collision recovery. Keep contact geometry separate from visual meshes. Physics parameters are configurable.

For the MVP:
1. Create primitive scooter/body shapes with no final art.
2. Validate riding and ramps.
3. Add one shared rig and costume animation.
4. Add a visual/comedic ragdoll on crash, with a safe recovery pose chosen from nearby clear navigable positions.
5. Evaluate full skeletal ragdoll cost on mobile; use a lightweight simplified equivalent when needed.

The [wardrobe](docs/decisions/0008-wardrobe.md) swaps the meshes attached to a single animated rig.
The preview sheet is generated offline from the same rig. The menu shares the existing pause dialog and stops
keyboard events from reaching driving controls. Closing the picker leaves the session paused.

Never tie physics collision dimensions to silly costume geometry. Avoid complex per-building triangle collision bodies when simple boxes or simplified meshes suffice.

## 6. Offline world generation

Keep geographic processing out of the browser.

```mermaid
flowchart LR
    OSM[Licensed map extract] --> Import[Offline GIS importer]
    DEM[USGS elevation data] --> Import
    Import --> Local[Metric local coordinates]
    Local --> Build[Terrain + road + building meshes]
    Build --> Chunk[Chunk + LOD + collider generator]
    Custom[Original gameplay props and landmarks] --> Chunk
    Chunk --> Artifacts[GLB assets + manifests]
    Artifacts --> Runtime[World streaming]
```

- Obtain permitted map data extracts, not scraped commercial map imagery or public tile servers. Preserve source metadata, attribution, dataset date and licensing obligations, including applicable ODbL rules for database derivatives.
- Consider USGS 3DEP terrain data when world generation starts; verify local coverage and metadata.
- Use a suitable local projected CRS (meters) for source processing and a local scene origin to maintain precision. Record transforms, units and axis conventions.
- Keep fictional gameplay placements separate from geographic source data.
- Build terrain and road mesh continuity across chunks, including grade transitions; use procedural building footprints and generic heights when real data is absent.
- Generate simplified colliders, instanced props, LODs and lane-path information. Record missing data and allow corrections/overrides.
- Output stable chunk IDs, bounds, dependency manifests and deterministic generated artifacts given fixed inputs/configuration.
- Initial chunk size proposal: about 128–256 m, tune after profiling. Load nearby chunks asynchronously; unload distant chunks with hysteresis and cancel irrelevant in-flight loads.
- If a chunk fails to load, prevent travel into unloaded geometry or provide safe fallback recovery.
- Do not use exact private interiors, identifiable real people, or sensitive real sites as targets. World assets are exterior scenery.

Implemented in M5 (details in [decision 0009](docs/decisions/0009-geographic-data-and-streaming.md)):

- `tools/world-generator` (Python, standard library only, except for the rarely used scripts in `survey`) writes a manifest and one JSON file per 128 m chunk. JSON replaces the proposed GLB, because no model loader is needed for plain triangles.
- `src/geography`: `mapData` checks files on load, `ChunkStreamer` decides what to load, `StreamedGround` owns colliders and barriers, and `chunkMesh` prepares one mesh per chunk. `rendering/mapView` draws them.
- `PhysicsWorld` accepts static triangle meshes. `Place` (`src/world/place.ts`) holds the hand-placed objects of a session, separate from map data.

Added in M7 (details in [decision 0011](docs/decisions/0011-town-map-and-play-areas.md)):

- A `Place` is a list of `PlayArea`s: statics, props, landmarks, gadgets and eggs, with heights relative to the ground.
- `game/playAreas` adds an area once `StreamedGround.isLoaded` holds for all of its spots, and removes it with the ground. It owns the
  bodies and remembers what was already toppled. `PlaygroundView` draws whatever areas are live.
- No LODs: the haze bounds what is drawn.

Reference sources to verify at implementation:
- https://www.openstreetmap.org/copyright
- https://apps.nationalmap.gov/downloader/
- https://www.usgs.gov/3dep-product-news

## 7. Traffic approach

Run vehicles on a lightweight lane/path graph rather than expensive fully simulated drivers. Use route segments, progress along segment and simple traffic state. Add spacing/yield behavior and conservative junction rules. Keep vehicle collision proxy shapes simple. Spawn/despawn only within loaded gameplay areas, respecting visibility, clear positions and a hard cap. Pause/despawn gracefully at chunk boundaries. Use a deterministic test route for regression.

Implemented in M6 (details in [decision 0010](docs/decisions/0010-traffic.md)):

- `tools/world-generator/worldgen/lanes.py` writes the lanes, the curves through junctions, their order and which of them cross.
- `src/traffic`: `laneGraph` checks that file, `vehicles` lists sizes, and `trafficSimulation` decides where every vehicle goes in
  each fixed step. It knows the rider only as a moving obstacle and has no Babylon imports. All chance comes from a seed.
- `game/trafficBodies` moves one driven box per vehicle through `PhysicsWorld`; `rendering/trafficView` draws instances of shared models.
- `Pickups` (`src/pickups`) knows where objects lie and when one is taken, and `Sandbox` turns that into `collected` events and effects. Spots are data in
  `src/world/pickupSpots.ts`. `Boost` (`src/scooter/boost.ts`) changes handling values and throttle for a while, so the riding rules stay as they are. `Hiccups`
  does the same with the steering, and `Digestion` (`src/player/digestion.ts`) counts down after a kiwi. What the rider says is in
  `src/player/riderRemarks.ts`.
- `Sandbox` runs traffic before the physics step and reports `honked` events. `StreamedGround.isLoaded` limits where vehicles may be.

## 8. Asset and performance strategy

- glTF/GLB with shared materials, textures and skeletal rigs.
- Bake static lighting when possible; limit dynamic shadows, expensive transparent surfaces and post-processing on mobile.
- Use mesh instancing, texture compression supported by target devices, LOD and frustum culling after measuring.
- Prefer low-poly generic assets and stylized featured landmarks.
- Serve immutable versioned assets with cache headers; split assets by chunk. Check static host size limits before committing to large bundles.
- Offline caching (M8): all files of the game and the 150 map pieces used last; never the entire map.
- Benchmark on a real Android and iPhone, not just a desktop emulator. Track frame time distributions, memory, time-to-play, asset sizes, recovery behavior and thermal stability.

Proposed provisional targets for the first playable map, subject to device testing:
  - 30 FPS sustained mobile baseline (33.3 ms/frame).
  - 60 FPS desktop target (16.7 ms/frame).
  - Target 10-minute continuous mobile play test without crash or runaway memory.
  - No abrupt stalls from loading/unloading chunks in normal exploration.
  - Document devices, resolution/quality settings, browser version and test conditions.
Do not promise performance for unspecified hardware or report unmeasured values.

## 9. Verification strategy

- Unit: scooter math/control, score once-only behavior, combo boundaries, state transitions, deterministic traffic and chunk sets, manifest/coordinate validation.
- Integration: DOM/touch action lifecycle, scene disposal, physics adapter contacts/recovery, asset loading and chunk seams, traffic route behavior, audio mute.
- Browser E2E: boot, costume choice, play, keyboard/mobile viewport controls, pause/resume, crash recovery, score updates, reset session, graphics failure recovery.
- GIS fixtures: synthetic known coordinates, mesh winding/bounds, elevation conversion, repeatable outputs.
- Real-device acceptance: physical touch, orientation, mobile Safari/Android Chrome, sound after user interaction, 10-minute test, background/resume.
- CI: clean deterministic install, lint, typecheck, unit/integration tests, production build and headless browser smoke test. Use fixed fixture assets instead of external downloads in CI.

## 10. Security, privacy and licensing

No login, analytics, telemetry, server or precise user location by default. No secrets in the client or repo. Request device permissions only for a confirmed feature. Use original/authorized assets; document provenance before distribution. Avoid dependence on remote mutable game assets. Do not assume third-party models, map data or sounds are unrestricted. Review app store requirements at packaging time.

## 11. Decisions requiring validation

Decided in M0: [dependency versions](docs/decisions/0001-toolchain.md) and [physics stepping](docs/decisions/0002-physics-boundary-and-stepping.md). Havok on mobile still needs physical-device measurement.

Decided in M1: [rider controller, crash detection and chase camera](docs/decisions/0003-rider-controller.md).

Decided in M2: [touch controls, pausing, saved settings and graphics recovery](docs/decisions/0004-mobile-controls-and-lifecycle.md).

Decided in M3: [shared character, costume shells and computed animation](docs/decisions/0005-character-and-costumes.md) and
[synthesized sound driven by game events](docs/decisions/0006-sound.md).

Decided in M4: [tricks, event-based scoring and the sandbox](docs/decisions/0007-scoring-and-sandbox.md).
Decided in M5: [geographic data, the generator and streaming](docs/decisions/0009-geographic-data-and-streaming.md).
Decided in M6: [traffic](docs/decisions/0010-traffic.md).
Decided in M7: [town map and play areas](docs/decisions/0011-town-map-and-play-areas.md).
Decided in M8: [website, offline play and phone apps](docs/decisions/0012-release-and-phone-apps.md).

Compressed asset formats, asset budgets and minimum device support remain engineering decisions to be confirmed during implementation. Record significant choices as short ADRs in docs/decisions/. See GAME_DESIGN.md and ROADMAP.md.
