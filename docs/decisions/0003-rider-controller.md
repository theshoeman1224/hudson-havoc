# 0003: Rider controller, crashes and chase camera

Status: accepted for M1; tuning values are proposals | 2026-12-31

## Decision

- **One upright capsule** represents rider and scooter. It never rotates, sleeps or uses friction. Each step, pure
  functions in `src/scooter/handling.ts` turn input into a velocity, and Havok resolves collisions.
- **Crash detection compares velocities.** If the horizontal velocity after a physics step differs from the one
  requested by 5 m/s or more, the rider hit something. Ramps and landings push mostly upwards, so they do not count.
- **A crash swaps bodies.** The capsule is replaced by two free boxes (rider and scooter) that tumble, with animated
  arms. This is the lightweight stand-in for a ragdoll; M3 can improve it.
- **Recovery uses remembered safe poses.** The rider returns to a recent spot on level ground at least 2.5 m from the
  crash. Each candidate is rechecked for ground and room, then the spawn area is tried.
- **Falling out of the world or being wedged** for one second also triggers recovery, so no state is permanent.
- **Jumps** have a short buffer before landing and a short grace period after leaving an edge.
- **The chase camera** is pure math with time-based smoothing. It moves in when scenery blocks the view.
- **The view widens with speed** (added 2027-01-01): from 46 to 62 degrees at top speed, while the camera moves closer so that the
  rider keeps most of their size. The ride itself is unchanged. Devices set to reduced motion keep the fixed view.
- **Gravity is 18 m/s²**, not 9.81, so exaggerated jumps still land quickly.

## Alternatives

| Alternative | Why not now |
|---|---|
| Two-wheel physical scooter | Ruled out by ARCHITECTURE.md; unpredictable and hard to tune |
| Babylon's character controller | Built for walking; momentum, ramps and crashes would fight it |
| Contact callbacks for crashes | Need filtering for floors, ramps and props; the velocity check covers all of them |
| Jointed ragdoll | Cost on phones is unmeasured; planned for evaluation in M3 |

## Known tradeoffs

- Ground is found with a single ray, so narrow edges can briefly count as airborne.
- Glancing hits slide along walls instead of crashing, by design.
- If every recovery pose is blocked, the spawn point is used even if something is in the way.
