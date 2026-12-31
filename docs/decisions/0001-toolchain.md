# 0001: Toolchain and pinned versions

Status: accepted | 2026-12-31

## Decision

Exact versions are pinned in `package.json` (`save-exact`) and locked in `package-lock.json`.

| Package | Version | Note |
|---|---|---|
| `@babylonjs/core` | 9.40.0 | Deep imports only; lint rejects the barrel import |
| `@babylonjs/havok` | 1.3.14 | WebAssembly physics |
| `typescript` | 6.0.3 | **Not 7.x**, see below |
| `vite` / `vitest` | 8.4.6 / 5.1.2 | |
| `@playwright/test` | 1.66.1 | |
| `eslint` / `typescript-eslint` / `prettier` | 10.17.0 / 8.79.0 / 3.10.3 | Strict type-checked rules |

The only runtime dependencies are the two Babylon packages.

## Rationale and tradeoffs

- **TypeScript 6 rather than 7.** `typescript-eslint` 8.79.0 declares support for TypeScript below 6.1. Using 7
  would mean losing type-aware linting or overriding the peer range. Revisit when `typescript-eslint` supports 7.
- **WebGL 2 is required, with no WebGL 1 fallback.** The architecture sets WebGL 2 as the baseline. Supporting
  both would double the graphics test matrix. The app shows a clear message instead.
- **Havok's `.wasm` URL is passed explicitly** (`?url` import) so that the dev server and production build resolve
  it the same way.
- **Relative asset URLs** (`base: './'`) work on any static host path and suit a later Capacitor wrapper.
- **Tools are plain `.mjs`.** Debian and Ubuntu's packaged Node 22 cannot run `.ts` files directly.
- **Markdown is excluded from Prettier** to preserve the authored formatting of the design documents.
