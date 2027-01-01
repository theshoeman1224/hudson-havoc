# 0011: One town map with play areas that come and go

Date: 2026-12-31. Status: accepted for M7; the area, the objects and the jokes are proposals to be judged by riding.

## Context

The pilot map was one street and its surroundings, with nothing to play with. The town should be big enough to explore, offer
things to do all over, and cost no more on a phone than the pilot did.

## Decision

1. **One map, `hudson`, replaces the pilot.** It is 3328 x 1408 m in 286 chunks: from the old library and the town common in
   the west, past the start in the driveway, to Benson Park in the east. Same generator, same formats, newer map data.
2. **The game opens in town**, where the ride starts in the driveway for everybody, as the user decided. The test block stays in
   the pause menu and at `?map=test-block`.
3. **Hand-placed things are grouped into play areas** (`PlayArea`: ramps, loose props, landmarks, toasters, discoveries). An area
   appears once the ground below all of it has loaded and disappears with it, so the number of objects stays bounded however
   large the map is. Heights in the data are relative; the ground below decides.
4. **Everything scores once per ride**, also when an area has come back. The rules keep the ids, not the objects.
5. **Nine areas with eight discoveries**, all in public parks, fields and ponds. Homes, schools, churches, cemeteries and memorials get
   nothing to play with. All models are original and show no real person, name or logo.
6. **Distances are real.** Nothing was compressed. At top speed the map takes about four minutes from end to end.

## Alternatives

- *Objects as part of the chunk files*: mixes fictional gameplay with data under the ODbL, and an area would be cut at
  chunk edges.
- *All objects always present*: simple, but costs physics and drawing for things a kilometer away.
- *Far scenery with less detail (LOD)*: not needed. Haze ends the view at 165 m and chunks load at 170 m, so the cost does not
  grow with the map. See the [baseline](../testing/m7-baseline.md).
- *A compressed town*: shorter ways, but streets would no longer fit the measured houses, trees and hills.

## Omissions

- The map ends just before the bridges over the Merrimack River. Only a corner of the river is on it.
- Railroad tracks, fences, signs, traffic lights and parked cars are missing. Names of places do not appear.
- Water is flat ground that can be ridden on.
- Most wall colors are invented. The old stone library and the houses near the start have colors of their own.
