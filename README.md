# Hudson Scooter Simulator

An original, browser-first 3D scooter arcade sandbox set in a stylized Hudson, New Hampshire. Working title.

**Status: M0, engine spike.** There is no scooter or gameplay yet. The app shows a Babylon.js scene in which
Havok physics bodies fall onto a ramp, plus a panel of live performance numbers. See [ROADMAP.md](ROADMAP.md).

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

URL options: `?bodies=200` sets the number of physics bodies (1–500, default 60), and `?dpr=1` caps rendered
pixel density (0.5–3, default 1.5).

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
| `src/core/` | Fixed-step clock, poses, sample statistics. No Babylon imports (lint-enforced) |
| `src/config/` | Tuning values and URL settings. No Babylon imports (lint-enforced) |
| `src/physics/` | `physicsWorld.ts` is the interface; the Havok adapter and loader sit behind it |
| `src/rendering/` | WebGL 2 engine creation and canvas sizing |
| `src/platform/` | Browser lifecycle |
| `src/spike/` | M0 demo scene. Disposable; M1 replaces it |
| `src/ui/` | Status panel and styles |
| `tests/` | `unit/`, `integration/`, `e2e/` |

## Known limitations

- The scene works on one physical phone, but phone performance has not been measured. See
  [the mobile checklist](docs/testing/mobile-verification.md).
- WebGL 2 is required. Unsupported browsers get an explanatory message.

## Documentation

- [GAME_DESIGN.md](GAME_DESIGN.md), [ARCHITECTURE.md](ARCHITECTURE.md), [ROADMAP.md](ROADMAP.md), [AGENTS.md](AGENTS.md)
- Decisions: [toolchain](docs/decisions/0001-toolchain.md), [physics stepping](docs/decisions/0002-physics-boundary-and-stepping.md)
- Testing: [M0 baseline](docs/testing/m0-baseline.md), [mobile verification](docs/testing/mobile-verification.md)
- [Third-party notices](assets/licenses/README.md)
