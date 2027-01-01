# 0009: Geographic data, map generator and streaming

Status: accepted for the M5 pilot; distances, sizes and colors are proposals to be tuned by playing | 2026-12-31

## Decision

- **Sources:** roads, buildings, parking and water from OpenStreetMap; elevation from the USGS 3D Elevation Program;
  roofs, trees, pavement and street widths measured from USGS laser scans and aerial photos (see below). All
  are downloaded once by hand and kept in the repository. The game, the tests and CI never contact those services.
- **The generator is plain Python** (`tools/world-generator`, standard library only). It is not needed to run or build the game.
- **Coordinates:** a transverse Mercator projection centered on the map, WGS 84, scale 1. x is east, z is north, y is up,
  in meters. Height 0 is the ground at the origin.
- **One height grid for the whole map**, every 4 m, stored in whole centimeters. Chunks copy their part, so shared edges are
  equal by construction. The ground below roads is leveled and smoothed; roads are cut along the terrain triangles and lie
  exactly on it. The wheels touch only the terrain, so there is no seam between road pieces to trip over.
- **Chunks of 128 m** with ids from their grid position (`-1_2`). Files are named after their content and can be cached
  forever; only the manifest has a fixed address. The same input always gives the same bytes, and CI checks that.
- **Loading:** chunks within 170 m load, nearest first, four downloads at a time; beyond 215 m they are dropped and open
  downloads are cancelled. Failed downloads are repeated after 2 s, then after growing pauses of up to 30 s.
- **Barriers:** wherever the next chunk is missing there is a fence with a high invisible wall. Nobody can ride into a
  hole, whether the map ends there or a download failed. The ride starts only once the ground at the start has loaded.
- **Drawing:** one mesh per chunk with colors per corner, and haze that hides the loading edge.
- **Gameplay objects stay separate.** `Place` (`src/world/place.ts`) lists what a session is played with. The generator
  knows nothing about it. The pilot has no objects or discoveries yet.

## Measured details

The user asked for a more accurate street between the middle school and the gas station near the cemetery, and suggested
Google Maps as the source. Its terms do not allow building a map from its content, and this project does not copy
protected imagery, so nothing was taken from there. The public domain has better data for this purpose:

- `survey/download.py` gets the USGS laser scan of April 2020 (about two points per square meter and more) and the newest USGS aerial photos.
- `survey/measure.py` turns them into `survey.json`: height, pitch and direction of roofs, roof colors, small shifts of outlines,
  buildings that are missing on the map or gone, street widths, driveways and lots, and treetops with their height and
  whether the tree had needles in April. Thresholds were tuned by eye against the scan.
- These two scripts need numpy, scipy, laspy, lazrs and pillow. They are run by hand, rarely; the generator, the game,
  the tests and CI need only `survey.json`. The raw downloads (about 160 MB) are not kept in the project.
- `measure.py` stops if the elevations do not fit the scan. That check exists because the elevation service had
  silently stretched the requested area, which misplaced hills by up to 13 m in height until it was noticed.
- Tree density away from streets is reduced, to about one per 7 m. Lane lines are made up: a white line along each edge, and a
  double yellow line in the middle since 2027-01-01, at the user's request. Before, wide streets had two yellow lines 3.4 m apart.

## Pilot area

The user chose the area and the start in a driveway. It now reaches from the middle school to the gas station, both at the user's
request. It therefore contains a school, a day-care center, a dental practice and a cemetery. They are unnamed scenery
without signs or logos. Gameplay objects must stay away from them and
from the houses.

## Licenses

- OpenStreetMap data is under the ODbL. The credit is on screen during every ride on the map, and the pause menu links to
  the copyright page. The trimmed extract, the generator and the generated files are all in this repository, so the
  derived database is available to anyone.
- USGS data is in the public domain. A credit is requested and given.
- The Overpass service permits occasional manual queries, not use as a backend. `worldgen.fetch` accepts a saved answer.
- Names, addresses and contact details are removed on import.
- This is our reading of the published terms, not legal advice.

## Known gaps in the pilot

- Water made of several outlines, tracks, tunnels and bridges as such are not drawn. The generator lists them.
- The scan is from 2020: newer buildings have guessed heights and flat roofs, and trees may have been cut or planted since.
- Roofs are one ridge or flat; wings, dormers and hips are not modeled. Wall colors are invented, also those of the school
  and the gas station.
- Windows and doors are invented: rows of windows per storey, and one door in the wall that faces the nearest street.
  They are shapes on the wall without depth. Buildings under 45 m² get a garage door instead.
- Driveways below trees or of light concrete are often missing. Two lots are drawn by hand (`corrections.add` in
  `map.json`), with USGS aerial photos as the reference.
- One house is modeled by hand (`houses` in `map.json`, `worldgen/houses.py`) at the user's request, from a photo they showed.
  The photo is not part of the project. The flagpole, basketball hoop and plants around it are scenery in
  `src/world/hudson.ts` and score nothing. The sides and the back of the house are guesses.
- Buildings that cross the outer edge of the map are left out.

## Alternatives

| Alternative | Why not |
|---|---|
| GDAL, Shapely or pyproj | Heavy to install for a few hundred lines of geometry that tests can check |
| glTF files | Would need a loader in the browser; a checked JSON file of up to 275 KB, a third of that when compressed, is enough so far |
| Separate meshes for roads, buildings and trees | Several times as many draw calls on a phone |
| Road surfaces as colliders of their own | Edges and overlaps between them could stop the wheels |
| Letting riders fall and rescuing them | Works, but looks like a bug; a fence explains itself |
