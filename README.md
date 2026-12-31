# Hudson Scooter Simulator

An original, browser-first 3D scooter arcade sandbox set in a stylized Hudson, New Hampshire. Working title.

**Status: M3 in progress.** Ride a scooter in a hot dog or pickle costume around a small fictional test block with ramps, a
hill, obstacles and loose props, by keyboard or touch, with retro arcade sounds. Scoring and the Hudson map come later. See [ROADMAP.md](ROADMAP.md).

## Controls

| Action | Keyboard and mouse | Touch |
|---|---|---|
| Steer | A / D or left / right arrows | Left thumb: push the stick sideways; it appears where you touch |
| Accelerate | W or up arrow | Push the stick up |
| Brake, then reverse | S or down arrow | Pull the stick down |
| Jump | Space | Tap on or around **Jump** |
| Look around | Drag the view | Drag the upper part of the view |
| Pause | Escape or the pause button | Pause button |

The game also pauses itself when you switch apps or tabs. The pause menu has the costumes, volume and mute, graphics quality, live
performance numbers and a 30-second performance test. These choices are remembered in the browser; scores never are.

## Setup

Requires Node.js 22.13 or newer (22 is used in CI) and npm. Developed on Linux.

```sh
npm ci
npx playwright install chromium firefox   # once, for browser tests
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
| `npm run test:e2e` | Browser tests (Playwright) against a fresh production build |
| `npm run bench` | Desktop performance baseline; writes `benchmark-results/latest.json` |
| `npm run check` | Every quality gate in sequence |
| `npm run dev:lan` / `npm run preview:lan` | Same servers, **exposed to your local network** for phone testing |

URL options: `?props=200` sets the number of loose props (0–500, default 24), `?dpr=1` overrides the pixel density
cap of the chosen quality (0.5–3), and `?test=600` runs a hands-free performance test of that many seconds (1–900).

### Development preview on Cloudflare Pages

Live at https://hudson-havoc.pages.dev. `npm run deploy` builds and publishes `dist/` there. The page is **public** to
anyone with the address, although search engines are asked not to index it. One-time setup for a
new Cloudflare account (`--force` selects classic Pages; without it, Wrangler creates a Worker instead):

```sh
npx wrangler login
npx wrangler pages project create hudson-havoc --production-branch main --force
```

The sound tests never reach the speakers, but in Firefox they need a sound device to exist. CI uses a virtual one.

### WebKit tests

WebKit is the closest Linux stand-in for iOS Safari. It needs system libraries, so it is off by default
locally and on in CI. To enable it:

```sh
npx playwright install --with-deps webkit   # asks for sudo
E2E_WEBKIT=1 npm run test:e2e
```

## Code layout

| Path | Responsibility |
|---|---|
| `src/core/` | Fixed-step clock, poses, game events, statistics. No Babylon imports (lint-enforced) |
| `src/config/` | All tuning values and URL settings. No Babylon imports (lint-enforced) |
| `src/app/` | Session state: loading, playing, paused, testing, lost graphics, errors |
| `src/input/` | Device-independent input snapshot; keyboard, touch, scripted and camera-drag adapters |
| `src/scooter/` | Handling model: pure functions from input to velocity |
| `src/audio/` | Synthesized sounds, the rules for when they play, and the browser's audio |
| `src/player/` | Rider state machine, crash detection and recovery |
| `src/physics/` | `physicsWorld.ts` is the interface; the Havok adapter and loader sit behind it |
| `src/camera/` | Chase camera math |
| `src/world/` | Test block layout data |
| `src/rendering/` | WebGL 2 engine, world and rider visuals |
| `src/game/` | Wires everything together and runs the loop |
| `src/platform/`, `src/ui/` | Page lifecycle and saved settings; HUD, menu and styles |
| `tests/` | `unit/`, `integration/` (real Havok), `e2e/` |

To tune the ride, edit `HANDLING`, `RIDER` and `CHASE_CAMERA` in `src/config/gameConfig.ts`.

## Known limitations

- Checked on one physical phone, a Samsung S24 Ultra in Firefox (66 FPS). Long sessions and iPhones are untested. See [the mobile checklist](docs/testing/mobile-verification.md).
- Handling values are proposals. The user found scooter movement smooth on desktop; jumps, crashes and camera have had no specific feedback.
- Browsers allow sound only after an input, and a touch counts when the finger lifts. On a phone the first ride is silent until then.
- WebGL 2 is required. Unsupported browsers get an explanatory message.

## Documentation

- [GAME_DESIGN.md](GAME_DESIGN.md), [ARCHITECTURE.md](ARCHITECTURE.md), [ROADMAP.md](ROADMAP.md), [AGENTS.md](AGENTS.md)
- Decisions: [toolchain](docs/decisions/0001-toolchain.md), [physics stepping](docs/decisions/0002-physics-boundary-and-stepping.md),
  [rider controller](docs/decisions/0003-rider-controller.md),
  [mobile controls and lifecycle](docs/decisions/0004-mobile-controls-and-lifecycle.md),
  [character and costumes](docs/decisions/0005-character-and-costumes.md), [sound](docs/decisions/0006-sound.md)
- Testing: [M3 baseline](docs/testing/m3-baseline.md), [M2](docs/testing/m2-baseline.md), [M1](docs/testing/m1-baseline.md), [M0](docs/testing/m0-baseline.md), [mobile verification](docs/testing/mobile-verification.md)
- [Third-party notices](assets/licenses/README.md)
