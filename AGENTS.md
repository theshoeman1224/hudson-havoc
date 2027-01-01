# AGENTS.md — Hudson Scooter Simulator

## Mission

Develop and maintain an original browser-first 3D scooter arcade sandbox. Follow GAME_DESIGN.md for requirements, ARCHITECTURE.md for proposed technical boundaries, and ROADMAP.md for ordered milestones. User decisions take precedence. Ask before making major changes to game scope, engine, hosting, data licensing or distribution.

## Working agreements

- Use TypeScript strict mode, Babylon.js, Vite and a WebGL 2 baseline unless an approved ADR changes the stack.
- Develop in small independently testable slices; implement the earliest unmet milestone rather than jumping to a full town.
- Use Linux-compatible tools and commands where practical; keep native iOS work isolated as a later packaging milestone.
- Prefer simple, maintainable code and typed boundaries. Avoid premature frameworks, ECS refactors, global mutable state and needless abstractions.
- Keep rendering, input, physics, game rules, scoring and UI appropriately decoupled. Do not make visual assets authoritative for character collisions.
- Preserve user changes. Inspect existing repo state; do not overwrite unrelated work or credentials.
- Do not introduce a backend, user accounts, analytics, multiplayer, persistent leaderboard, progression, or locked outfits unless explicitly requested.
- Game is cartoon mischief, not realistic harm simulation; use original fictional NPCs and props and avoid identifiable people or real locations as harm targets.
- Use original or appropriately licensed art, sounds and maps. Keep provenance and attribution; do not scrape protected imagery/audio.
- Keep secrets out of version control and browser bundles. Do not expose dev servers publicly by default.
- Do not add unrequested packages, heavyweight asset pipelines or remote dependencies; justify necessary dependencies and commit lockfiles.

## Code and testing

- Stable fixed-step simulation concept, testable pure functions and data validation; verify the physics API before selecting its stepping mechanism.
- Prefer explicit types, stable event IDs, validated config and predictable state transitions.
- Test scoring for duplicates, crash recovery, session reset, input cancel/focus loss, chunk load/unload and bounded traffic.
- Use Vitest for unit/integration checks, Playwright for browser E2E/smoke, and physical-device validation for mobile responsiveness and performance.
- Design tests using synthetic fixtures and deterministic random seeds; CI must not depend on live geographic endpoints.
- Write regression tests for defects whenever practical; tests must assert real expected behavior, not merely run without error.
- Do not modify tests just to conceal a defect. Document unresolved failures and risks.
- Use the exact repo-defined scripts; initial expected scripts are npm run lint, typecheck, test, build, and test:e2e. If they do not exist yet, establish them at M0 and document them.
- Run `npm run check` before opening or updating a pull request, and do not merge until it and CI pass. The pre-push hook runs it; do not skip the hook without the user's consent.
- Browser tests must also pass on slow machines: follow the rules in docs/testing/ci-reliability.md, and repeat new or changed ones 5 times on two cores.
- Run targeted tests during development and all applicable quality gates before declaring a milestone complete. Report commands/results and identify tests not run. Never claim native device testing from a browser emulator.

## Documentation is required

Keep README.md up to date for setup, local development, commands, testing, build and known limitations. For significant changes update the affected:
- GAME_DESIGN.md: confirmed user-facing decisions.
- ARCHITECTURE.md: interfaces, dependencies, system structure and constraints.
- ROADMAP.md: actual status and exit gate evidence.
- docs/decisions/: short ADRs with alternatives, rationale and tradeoffs.
- docs/testing/: benchmark method, hardware/browser versions, data and manual testing findings.
- assets/licenses/: source and license/attribution for each nontrivial asset or dataset.

Do not silently turn a prototype assumption into a requirement. Clearly label proposed tuning values. Maintain geographic source/version/coordinate metadata and distinguish generated data from original inputs.

## Performance and user experience

- Measure on actual target hardware, not just dev desktop. A 30 FPS mobile baseline and 60 FPS desktop are provisional objectives, not guarantees.
- Prioritize responsive handling, reliable input, short recovery and stable frame times.
- Keep first map limited. Use simple collider geometry, instancing, caching, bounded streaming, LOD and configurable quality as demonstrated by profiling.
- Avoid expensive dynamic lighting/weather simulation; fixed daytime and exterior-only buildings.
- Respect audio mute and reduce-motion settings. Do not persist session scores.

## Milestone workflow

1. Read this file and the current roadmap; inspect repository status and current tests.
2. State the intended milestone/slice, acceptance criteria and dependencies.
3. Make the smallest coherent implementation and corresponding tests.
4. Run quality gates and verify the user-visible behavior, including manual checks where possible.
5. Update documentation and roadmap with evidence. Summarize changes, test results, unresolved risks and next milestone.
6. Stop and seek user input if a material tradeoff changes scope or a blocker cannot be safely resolved. Continue through ordinary implementation details without excessive clarification.

## Initial start

On a blank repository, begin M0 only. Establish the project foundation with a small rendering/physics spike, reliable development commands and a documented mobile verification plan. Do not download Hudson data or generate the full world until the roadmap gates justify it.
