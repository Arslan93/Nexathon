# Indore road seed and data provenance

`roads.geojson` contains real road geometry from the official OpenStreetMap API, bounded to 75.887–75.910°E and 22.743–22.763°N (Vijay Nagar, Indore). Each feature preserves its OSM way ID and uses junction nodes or distance breaks to create shorter road segments. Edges outside the extent, private access, area polygons and segments shorter than four metres are excluded. This is a bounded, potentially incomplete extract, not a complete navigable graph.

Source: https://api.openstreetmap.org/api/0.6/map?bbox=75.887,22.743,75.910,22.763

Road geometry and the reduced `indore-roads-source.osm` database are © OpenStreetMap contributors, distributed under ODbL 1.0: https://opendatacommons.org/licenses/odbl/1-0/ . Attribution: https://www.openstreetmap.org/copyright . The extract's retrieval time is in `roads.geojson.area.extractedAt`. The bundled source omits unrelated places and contributor-account metadata.

Regenerate the seed with `python3 scripts/build_road_seed.py`. The full raw XML download is development-only and is excluded from distribution.

**`scenario-inputs.json` is synthetic.** Rainfall, elevation exposure, drainage condition, historical flooding and reviewed citizen signals are illustrative fixtures. Zone assignment does not describe those real roads' actual conditions. The scenario date/time is fictional and is not a claim about a past flood. Scenario factors never use the user's real local observations.

`model.json` configures the PRD weights and thresholds. Rainfall is normalized by a configurable illustrative saturation of 40mm/h. The other factors are already normalized to 0–100. This is a transparent prototype heuristic, not a calibrated physical or statistical flood forecast. Missing factors yield an unknown score; they are never replaced by zero or reweighted away.

Phase 03 preserves `fromNode`, `toNode` and OSM one-way/access/roundabout tags. The router uses actual node IDs; geometric crossings alone do not create intersections. The reduced source includes these tags and remains reproducible without the full XML. Turn restrictions are not loaded. `routing.json` configures risk penalties, the 60 m maximum snap and an illustrative journey on the actual geometry. Local simulated closures are stored separately in SQLite.
