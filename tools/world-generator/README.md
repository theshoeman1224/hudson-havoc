# World generator

Turns map and elevation data into the chunks the game loads. Needs Python 3.10 or newer and nothing else, except for the
scripts in `survey`. Run all
commands in this folder.

```sh
python3 -m unittest                                              # tests, without network
python3 -m worldgen.build hudson-pilot             # writes public/world and public/assets/world
python3 -m worldgen.build hudson-pilot --check     # only checks that they are up to date
python3 -m tests.fixture                                         # rebuilds the invented map in tests/fixtures/world
```

`npm run test:world` in the project folder runs the tests and the check.

## A map

| File | Content |
|---|---|
| `map.json` | Origin, size, start, credits, data dates, and corrections. Written by hand |
| `osm.json` | Trimmed OpenStreetMap extract, © OpenStreetMap contributors, ODbL 1.0 |
| `elevation.json` | USGS bare-earth heights every 4 m, NAVD 88 meters, public domain |
| `survey.json` | Optional: roofs, trees, pavement and street widths measured from USGS data, public domain |

To leave out something wrong or unwanted, add its id to `corrections.exclude.ids` with a reason, and build again.
`corrections.add` holds roads and driveways drawn by hand, with negative ids and points in game coordinates (x east, z north).
`houses` gives a building colors of its own, or a hand-made model. `clearings` drops measured trees inside an outline.

## New data

```sh
python3 -m worldgen.fetch hudson-pilot          # asks both services
python3 -m worldgen.fetch hudson-pilot --saved  # with a saved Overpass answer, .downloads/hudson-pilot/overpass.json
```

Run this rarely: the public Overpass server is meant for occasional manual queries. Afterwards update the dates in
`map.json`, look for sensitive places in the area, build, and run `npm test`: it rides along every public road of the pilot.

To measure roofs, trees, pavement and street widths again (about 160 MB of downloads, kept in `.downloads`, which git ignores):

```sh
python3 -m venv /tmp/survey-env && /tmp/survey-env/bin/pip install numpy scipy laspy lazrs pillow
python3 survey/download.py hudson-pilot
/tmp/survey-env/bin/python survey/measure.py hudson-pilot
```

## Modules

`projection` (coordinates) · `elevation` and `osm` (inputs) · `geometry` · `terrain` (heights, level roads) · `survey` (applies measurements) · `shells` (walls, roofs, canopies)
· `facades` (windows, doors) · `houses` (hand-made models) · `markings` (lane lines) · `lanes` (where traffic drives, and who goes first) · `chunks`
(meshes, trees, surfaces) · `maps` (finds a map by name) · `build` (files and manifest) · `fetch` (the only one that uses the network)

See [decision 0009](../../docs/decisions/0009-geographic-data-and-streaming.md).
