# Hudson Scooter Simulator

An original, browser-first 3D scooter arcade sandbox set in a stylized Hudson, New Hampshire. Working title.

**Status: M8 implemented: a playable web release, and phone apps to build yourself.** Play at https://hudson-havoc.pages.dev. Choose a rider and one of four outfits, then explore 3.3 x 1.4 km of the real town by keyboard or
touch: streets, hills, trees, simple buildings, moving traffic, families on the sidewalks and kids on the school's lawn. Parks and fields hold ramps, things to knock over, giant toasters
and eight hidden jokes for a session score. Ride into people and they fly off in ridiculous ways, unharmed: 1,000 points for kids, 250 for
adults. Gas cans on the streets push any scooter beyond its top speed for a few seconds. Beer gives it the hiccups, and a kiwi has consequences. The pause menu also opens a small fictional test block. See [ROADMAP.md](ROADMAP.md).

## Controls

| Action | Keyboard and mouse | Touch |
|---|---|---|
| Steer | A / D or left / right arrows | Left thumb: push the stick sideways; it appears where you touch |
| Accelerate | W or up arrow | Push the stick up |
| Brake, then reverse | S or down arrow | Pull the stick down |
| Jump | Space | Tap on or around **Jump** |
| Trick | Space again in the air; hold up for a front flip, down for a backflip, left or right to spin, nothing for a tailwhip | Tap Jump again in the air; the stick picks the same way |
| Look around | Drag the view | Drag the upper part of the view |
| Pause | Escape or the pause button | Pause button |

Finish a trick before landing, or you wipe out. Doing different things in a row builds a combo of up to ×5; a crash ends it
but keeps the score. **Pause → Tricks** lists every trick and how to do it. **End ride** in the pause menu shows the result, with hints for the discoveries you missed.

On a phone, **Pause → Swap stick and Jump** puts the stick on the right and **Jump** on the left.

Open **Pause → Scooters** to [compare five rides](docs/testing/scooter-lineup.png). Classic keeps the original
handling. Try Hornet for tight turns, Redline for straightaways, Moonshot for tricks or Quackzilla for all three.
Quackzilla reaches 150 km/h, steers at 150% of Classic’s turn rate and jumps about 5 m on level ground.
Selecting a scooter keeps your position, momentum and score. **Done** or Escape returns to Pause.
Your browser remembers the scooter. The scripted performance test always uses Classic.

Open **Pause → Rider & outfit** to choose **Man** or **Woman** and **Hot dog**, **Pickle**, **Rocker** or **Emo**.
Use **Show back** to see the chase view. Changes apply immediately. **Done** or Escape returns to Pause.
The game remembers both choices on this browser. All eight combinations ride the same.

The game also pauses itself when you switch apps or tabs. The pause menu has volume and mute, graphics quality, the amount of traffic, live
performance numbers and a 30-second performance test. These choices are remembered in the browser; scores never are.

## Install and play offline

- **Website:** after one visit the game also opens without a connection, with the parts of town you have seen. Install it with the icon
  in the address bar (Chrome, Edge), **Add to Home screen** (Android), or **Share → Add to Home Screen** (iPhone).
- **Android and iOS apps:** the same game with the whole town on board. They are not in any store; see [releasing](docs/release.md).

| Where | State |
|---|---|
| Chrome, Edge, Firefox on a computer | Tested automatically in Chromium and Firefox with every change |
| Firefox on Android | An earlier version checked by a person on a Samsung S24 Ultra |
| Chrome on Android | Emulated only |
| Safari on iPhone and Mac | Its engine is tested automatically on Linux; never tried on a real device |
| Android app | Built, and ridden in an Android 17 emulator; never tried on a phone. Needs Android 8 or later |
| iOS app | Built, and started in a simulator; never tried on an iPhone. Needs iOS 16 or later |

## Setup

Requires Node.js 22.13 or newer (22 is used in CI) and npm. Developed on Linux.

```sh
npm ci --ignore-scripts                   # same install as CI
npm run prepare                           # once, turns on the Git hooks
npx playwright install --with-deps         # once, for browser tests; asks for sudo
npm run dev                               # http://localhost:5317
```

## Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Development server, localhost only |
| `npm run build` | Typecheck, then production build into `dist/` |
| `npm run preview` | Serve `dist/` at http://localhost:4173 |
| `npm run lint` / `npm run format` | Check / fix ESLint and Prettier |
| `npm run typecheck` | Strict TypeScript check |
| `npm test` | Unit and integration tests (Vitest, real Havok module, no browser) |
| `npm run test:world` | Tests of the map generator, and whether the generated map is up to date. Needs Python 3.10 or newer |
| `npm run test:e2e` | Browser tests (Playwright) against a fresh production build |
| `node tools/render-wardrobe.mjs` | Regenerate the wardrobe previews from the 3D rig in local Playwright Chromium after art or option order changes |
| `npm run bench` | Desktop performance baseline; writes `benchmark-results/latest.json` |
| `npm run deploy` / `npm run smoke` | Publish the website / check what is published; see [releasing](docs/release.md) |
| `npm run app:android` | Android app for testing; needs the Android SDK and Node.js 24 |
| `npm run app:sync` | Copy a fresh build into `android/` and `ios/` |
| `node tools/render-icons.mjs` | Redraw all icons from `public/icons/icon.svg` |
| `npm run check` | Every quality gate, with all four browser setups. Takes a few minutes |
| `npm run check:fast` | The same without browsers, in about half a minute |
| `npm run dev:lan` / `npm run preview:lan` | Same servers, **exposed to your local network** for phone testing |

URL options: `?props=200` sets the number of loose crates and balls on the test block (0–500, default 24) besides the fixed cones, bins, pins and beach balls, `?dpr=1` overrides the pixel density
cap of the chosen quality (0.5–3), `?map=test-block` starts on the test block instead of in town, `?traffic=40` sets the largest number of vehicles there (0–60), and `?test=600` runs a hands-free performance test of that many seconds (1–900).

### Website on Cloudflare Pages

Live at https://hudson-havoc.pages.dev. `npm run deploy` builds and publishes `dist/` there. The page is **public** to
anyone with the address, although search engines are asked not to index it. One-time setup for a
new Cloudflare account (`--force` selects classic Pages; without it, Wrangler creates a Worker instead):

```sh
npx wrangler login
npx wrangler pages project create hudson-havoc --production-branch main --force
```

The sound tests never reach the speakers, but in Firefox they need a sound device to exist. CI uses a virtual one.

### WebKit tests

WebKit is the closest Linux stand-in for iOS Safari. It needs system libraries, so `npm run test:e2e` leaves it out
unless `E2E_WEBKIT=1` is set. `npm run check`, the pre-push hook and CI always include it.

```sh
npx playwright install --with-deps webkit   # asks for sudo
E2E_WEBKIT=1 npm run test:e2e
```

### Git hooks

`npm run prepare` switches on the hooks in `.githooks/`. Installing with `--ignore-scripts` does not do that by itself.

- **Before a commit:** formatting and lint of the files in it.
- **Before a push:** `npm run check` on a clean copy of the pushed commit, so files that were never committed are noticed and you can go on
  working. Without browsers if only documentation, native projects, workflows, unit tests or the map generator changed.

`git push --no-verify` skips the checks in an emergency.

## Code layout

| Path | Responsibility |
|---|---|
| `src/core/` | Fixed-step clock, poses, game events, statistics. No Babylon imports (lint-enforced) |
| `src/config/` | All tuning values and URL settings. No Babylon imports (lint-enforced) |
| `src/app/` | Session state: loading, playing, paused, testing, lost graphics, errors |
| `src/input/` | Device-independent input snapshot; keyboard, touch, scripted and camera-drag adapters |
| `src/scooter/` | Handling model and trick timing, independent of physics and drawing |
| `src/scoring/` | Session score and combos, computed from game events |
| `src/easter-eggs/` | Discovery definitions, their validation and triggers |
| `src/audio/` | Synthesized sounds, the rules for when they play, and the browser's audio |
| `src/player/` | Rider state machine, crash detection and recovery |
| `src/physics/` | `physicsWorld.ts` is the interface; the Havok adapter and loader sit behind it |
| `src/camera/` | Chase camera math |
| `src/geography/` | Generated maps: checked files, chunk loading, solid ground and barriers. No Babylon imports (lint-enforced) |
| `src/people/` | Who is out and about, where they walk and how they hold themselves. No Babylon imports (lint-enforced) |
| `src/traffic/` | Lanes, and where every vehicle goes. No Babylon imports (lint-enforced) |
| `src/world/` | Play areas of the town and the test block: objects, gadgets and discoveries as data; topple detection |
| `src/rendering/` | WebGL 2 engine, world and rider visuals |
| `src/game/` | `sandbox.ts` holds one session's rules; `rideGame.ts` runs the loop and draws |
| `src/offline/` | Service worker: which files to save, and when to use them |
| `src/platform/`, `src/ui/` | Page lifecycle, saved settings, offline support and phone apps; HUD, menu and styles |
| `android/`, `ios/` | Native projects around the web build (Capacitor) |
| `tools/world-generator/` | Offline map generator in Python with its data; see its [README](tools/world-generator/README.md) |
| `public/world/`, `public/assets/world/` | Generated files. Do not edit; run the generator |
| `tests/` | `unit/`, `integration/` (real Havok), `e2e/` |

Tune individual rides in `src/config/scooters.ts`. For the base ride, edit `HANDLING`, `RIDER` and `CHASE_CAMERA` in `src/config/gameConfig.ts`; for points and combos, `SCORE`.
The lady and the dog at the start, the families and the kids are described in [docs/characters.md](docs/characters.md).
Objects, gadgets and discoveries are lists in `src/world/hudson.ts` for the town and `src/world/playground.ts` for the test block.

## Known limitations

- The new wardrobe still needs a physical phone check. An earlier build was checked on one physical phone, a Samsung S24 Ultra in Firefox (66 FPS). Long sessions and iPhones are untested. See [the mobile checklist](docs/testing/mobile-verification.md).
- Handling values are proposals. The user found scooter movement smooth on desktop; jumps, crashes and camera have had no specific feedback.
- Trick timing, points and combo rules are proposals; the user has asked for one change so far (no points for plain jumps).
- Browsers allow sound only after an input, and a touch counts when the finger lifts. On a phone the first ride is silent until then, and a
  yellow sound button shows that. On iPhones the game is also heard with the silent switch on; this was built from Safari's documented
  behavior and never checked on a real iPhone. See [the steps](docs/testing/mobile-verification.md#sound-on-an-iphone).
- The town map shows roofs, trees and pavement as measured in 2020; windows, doors, lane lines and most wall colors are invented. Water can be ridden on. The map has not been tried on a phone.
- Traffic follows simplified rules: no overtaking, parking or traffic lights, and one lane per direction everywhere.
- The game is not playable with a screen reader or without seeing the ride. Menus work with the keyboard alone.
- WebGL 2 is required. Unsupported browsers get an explanatory message.
- On machines without a GPU, Firefox sometimes refuses to start WebGL for a moment. The browser tests then load the game again; a player sees a
  message that offers a restart. See [CI reliability](docs/testing/ci-reliability.md).

## Documentation

- [GAME_DESIGN.md](GAME_DESIGN.md), [ARCHITECTURE.md](ARCHITECTURE.md), [ROADMAP.md](ROADMAP.md), [AGENTS.md](AGENTS.md)
- Decisions: [toolchain](docs/decisions/0001-toolchain.md), [physics stepping](docs/decisions/0002-physics-boundary-and-stepping.md),
  [rider controller](docs/decisions/0003-rider-controller.md),
  [mobile controls and lifecycle](docs/decisions/0004-mobile-controls-and-lifecycle.md),
  [character and costumes](docs/decisions/0005-character-and-costumes.md), [sound](docs/decisions/0006-sound.md),
  [scoring and sandbox](docs/decisions/0007-scoring-and-sandbox.md), [rider selection](docs/decisions/0008-wardrobe.md),
  [geographic data and streaming](docs/decisions/0009-geographic-data-and-streaming.md), [traffic](docs/decisions/0010-traffic.md),
  [town map and play areas](docs/decisions/0011-town-map-and-play-areas.md),
  [release and phone apps](docs/decisions/0012-release-and-phone-apps.md)
- Testing: [M8 baseline](docs/testing/m8-baseline.md), [M7](docs/testing/m7-baseline.md), [M6](docs/testing/m6-baseline.md), [M5](docs/testing/m5-baseline.md), [M4](docs/testing/m4-baseline.md), [M3](docs/testing/m3-baseline.md), [M2](docs/testing/m2-baseline.md), [M1](docs/testing/m1-baseline.md), [M0](docs/testing/m0-baseline.md), [mobile verification](docs/testing/mobile-verification.md), [checks for a person](docs/testing/manual-checks.md), [CI reliability](docs/testing/ci-reliability.md)
- [Changing the characters on the lawn](docs/characters.md)
- [Follow-up questions](docs/follow-up-questions.md) from the latest updates
- [Third-party notices](assets/licenses/README.md)

The town map contains information from OpenStreetMap, © OpenStreetMap contributors, available under the
[Open Database License](https://www.openstreetmap.org/copyright).
