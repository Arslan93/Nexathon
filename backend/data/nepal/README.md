# Nepal pilot data

This is a **bounded central Kathmandu Valley pilot**, not a map or prediction for all of Nepal. `roads.geojson` contains 634 segments derived from actual OpenStreetMap ways inside the bbox `85.310,27.693,85.325,27.706`. `nepal-roads-source.osm` contains the relevant public road and river geometry and tags for reproducibility. The original full OSM API response is excluded from Git and the portable ZIP. Attribution: © OpenStreetMap contributors, ODbL 1.0. The extraction URL and timestamp are recorded in `roads.geojson`.

`scenario-inputs.json` and `model.json` contain **illustrative** rainfall, drainage, elevation exposure, history and citizen-signal values. They are not measurements from Nepal. The scenario date is fictional. The risk map and route suggestions are therefore presentation scenarios, not live flood forecasts or verified evacuation directions. `routing.json` contains a reproducible example across the mapped roads. Simulated closures are stored separately in `.local/risk-nepal.sqlite3`.

The small Nepal country locator in the presentation card uses the [Natural Earth 1:110m countries dataset](https://www.naturalearthdata.com/about/terms-of-use/). It provides geographic orientation only; the coloured risk streets are confined to the bounded Kathmandu pilot.

To rebuild the bundled seed after obtaining an OSM extract, run `python3 scripts/build_road_seed.py --area nepal` from the repository root. The script reads `backend/data/nepal/nepal-osm-source.xml` when present, or the bundled trimmed source otherwise.
