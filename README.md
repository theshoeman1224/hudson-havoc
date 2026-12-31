# Hudson Scooter Simulator

An original, browser-first 3D scooter arcade sandbox set in a stylized Hudson, New Hampshire. Working title.

**Status: M1, rideable vertical slice.** Ride a placeholder scooter around a small fictional test block with
ramps, a hill, obstacles and loose props. Crash into something and you tumble, then recover automatically. The
Hudson map, costumes, scoring and sound come later. See [ROADMAP.md](ROADMAP.md).

## Controls

| Action | Keys |
|---|---|
| Steer | A / D or left / right arrows |
| Accelerate | W or up arrow |
| Brake, then reverse | S or down arrow |
| Jump | Space |

A keyboard is required. Touch controls are M2, so phones can show the scene but not ride yet.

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

URL options: `?props=200` sets the number of loose props (0–500, default 24), and `?dpr=1` caps rendered pixel
density (0.5–3, default 1.5).

### Development preview on Cloudflare Pages

Live at https://hudson-havoc.pages.dev. `npm run deploy` builds and publishes `dist/` there. The page is **public** to
anyone with the address, although search engines are asked not to index it. One-time setup for a
new Cloudflare account (`--force` selects classic Pages; without it, Wrangler creates a Worker instead):

```sh
npx wrangler login
npx wrangler pages project create hudson-havoc --production-branch main --force
```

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
| `src/input/` | Device-independent input snapshot and the keyboard adapter |
| `src/scooter/` | Handling model: pure functions from input to velocity |
| `src/player/` | Rider state machine, crash detection and recovery |
| `src/physics/` | `physicsWorld.ts` is the interface; the Havok adapter and loader sit behind it |
| `src/camera/` | Chase camera math |
| `src/world/` | Test block layout data |
| `src/rendering/` | WebGL 2 engine, world and rider visuals |
| `src/game/` | Wires everything together and runs the loop |
| `src/platform/`, `src/ui/` | Page lifecycle; status panel and styles |
| `tests/` | `unit/`, `integration/` (real Havok), `e2e/` |

To tune the ride, edit `HANDLING`, `RIDER` and `CHASE_CAMERA` in `src/config/gameConfig.ts`.

## Known limitations

- The scene works on one physical phone, but phone performance has not been measured. See
  [the mobile checklist](docs/testing/mobile-verification.md).
- Handling values are proposals. The user found scooter movement smooth on desktop; jumps, crashes and camera have had no specific feedback.
- WebGL 2 is required. Unsupported browsers get an explanatory message.

## Documentation

- [GAME_DESIGN.md](GAME_DESIGN.md), [ARCHITECTURE.md](ARCHITECTURE.md), [ROADMAP.md](ROADMAP.md), [AGENTS.md](AGENTS.md)
- Decisions: [toolchain](docs/decisions/0001-toolchain.md), [physics stepping](docs/decisions/0002-physics-boundary-and-stepping.md),
  [rider controller](docs/decisions/0003-rider-controller.md)
- Testing: [M1 baseline](docs/testing/m1-baseline.md), [M0 baseline](docs/testing/m0-baseline.md), [mobile verification](docs/testing/mobile-verification.md)
- [Third-party notices](assets/licenses/README.md)
