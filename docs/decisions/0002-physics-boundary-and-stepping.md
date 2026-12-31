# 0002: Physics boundary and fixed-step stepping

Status: accepted for M0 and M1; revisit if phone measurements fail | 2026-12-31

## Context

ARCHITECTURE.md asks for one simulation clock, a 60 Hz fixed step, capped catch-up and no double-stepping. It also
requires checking Babylon's actual timestep behavior first. Reading the 9.40.0 source showed:

| Built-in option | Behavior | Problem |
|---|---|---|
| Default | `Scene.render` steps physics once with the frame's elapsed time | Results depend on frame rate |
| `setSubTimeStep` | Accumulates time and loops until caught up | No separate cap on catch-up steps; hides the clock from game rules |
| `deterministicLockstep` | Fixed steps with a cap, inside scene animation | Ties game time to Babylon's animation loop |

## Decision

- `FixedStepClock` (pure code) turns frame time into whole 1/60 s steps, at most 5 per frame. Excess time is
  dropped, so the game slows down below 12 FPS instead of falling further behind.
- The Havok adapter sets `scene.physicsEnabled = false` and advances the world only through the public
  `HavokPlugin.executeStep`. An integration test proves that rendering does not move bodies.
- Rendering interpolates between the last two poses, so motion stays smooth when display and step rates differ.
- The loop stops while the page is hidden, and partial time is discarded on return.
- Game code uses the `PhysicsWorld` interface with plain-data shapes and poses. Colliders are never derived from
  visual meshes.

## Tradeoffs

- Interpolation shows poses up to one step (16.7 ms) behind the simulation. If scooter handling feels late in M1,
  compare it with extrapolation.
- Babylon helpers that rely on `onBeforePhysicsObservable` or `onAfterPhysicsObservable` will not fire. Drive such
  helpers from our own step.
- The interface covers only what M0 uses. M1 should add contacts, ray casts, forces and velocity as needed.
- Replays are identical for the same build, inputs and machine, as tested. Identical results across different CPUs
  or browsers have not been tested and should not be assumed.
