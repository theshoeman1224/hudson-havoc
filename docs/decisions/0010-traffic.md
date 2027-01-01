# 0010: Traffic on lanes that are worked out in advance

Date: 2026-12-31. Status: accepted for M6; amounts, speeds and the horn are proposals to be judged by riding.

## Context

The town needs moving vehicles that keep to the streets, get along with each other and with an unpredictable rider, never
appear out of nowhere in view, and cost little on a phone. They are obstacles and scenery, never targets.

## Decision

1. **The map generator works out the lanes**, not the browser. It writes one more file per map, with center lines to the
   right of the middle, a curve for every permitted way through a junction, who goes first, and which curves cross.
   Dead ends and the edge of the map get a loop to turn around.
2. **Vehicles are points moving along those lines**, not simulated cars. Speed depends on the vehicle ahead, the next curve,
   the junction and the rider. This is plain TypeScript without physics or drawing (`src/traffic`), so ten minutes of
   traffic run in a test within a second or two.
3. **One solid box per vehicle, moved by the traffic rules** (an "animated" body in Havok). It pushes the rider and loose
   things but nothing moves it. The rider crashes against it like against a wall, and never gets up on a roof.
4. **Drivers brake for the rider and honk.** A crash is only possible when the rider moves into a vehicle or crosses
   closer than it can stop. Standing in the street is safe. Since 2027-01-01 the horn no longer waits for a near miss:
   braking harder than 1.5 m/s² for the rider, or 0.8 s below 60% of the usual speed because of them, is enough.
5. **Vehicles appear and disappear out of sight only**, on loaded streets, up to a fixed number. The pause menu
   offers Off, Light, Normal and Busy (0, 8, 16 and 28 vehicles). A lower choice lets vehicles in sight drive on first.
6. **No points for vehicles**, in either direction. A crash ends a combo as always.
7. **Five original models** without a real make: a hatchback, a wagon, a pickup, a pickle delivery van and an ice cream truck.

## Alternatives

- *Physical cars with wheels and engines*: more believable collisions, but costly, hard to keep on the road, and able
  to end up stuck or upside down.
- *Working out lanes in the browser*: smaller download (the file has 81 KB, 27 KB compressed), but slower to start, and
  mistakes would show up only while riding.
- *Fixed round trips*: simpler, but they would repeat visibly, and vehicles could not react at junctions.
- *Traffic lights*: the source has little data about them, and they would mostly make vehicles wait.

## Consequences

- Junction rules are simplified. The straighter and busier street goes first, then right turns, then left turns. After a
  while an impatient driver gets a turn, which is what keeps junctions from locking up.
- Vehicles do not overtake, change lanes, park, or use driveways and lots.
- One-way streets and split streets come from the map data; the number of lanes does not. Every street has one per direction.
- After changing roads, run the generator again. A test fails if the committed lanes are out of date.
