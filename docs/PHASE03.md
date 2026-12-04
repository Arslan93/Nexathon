# Phase 03 — backend flood-aware routing

Implemented 4 December 2026. Phase 03 uses bounded Nepal (central Kathmandu Valley) and Indore (Vijay Nagar) pilots with actual graph search, road exclusions, explainable comparisons and persistent simulated closures. Road geometry is real; risk factors and closure actions are simulated. These are not validated evacuation directions. The Nepal pilot opens by default for presentations; switch areas at the top left of the map.

## Routing behaviour

1. Read one consistent risk/closure snapshot for Now, +30, +60 or +90.
2. Check both coordinates are inside the bundled study area.
3. Snap each endpoint to a road within 60 m, using actual polyline projection. Do not silently move an endpoint away from a severe, closed or unknown segment. Only a shared OSM junction permits choosing a touching eligible edge; an overpass is not a junction.
4. Create a NetworkX directed multigraph using OSM node IDs. Preserve parallel roads and one-way direction, including reverse one-way and roundabouts. Exclude restricted access and conditional rules the prototype cannot evaluate.
5. Remove severe, closed and unknown segments. Closure overrides even a low risk score.
6. Minimize `travelled length × risk multiplier`: low 1, moderate 3, high 10. Return a shortest-distance eligible alternative only when its path differs.
7. Return geometry, distance, distance-weighted mean risk, peak risk, exposure by classification, road steps, exclusions and snapshot identity. Travel time is explicitly unavailable.

The engine splits road edges at snapped positions, so routes can begin/end partway along a road. Geometry follows each traversed road in its allowed direction. It never draws a straight-line fallback across missing geography. Equal coordinates with different OSM node IDs do not create a connection. The seed is incomplete, and very short segments were excluded in Phase 02; a disconnected result may reflect limited coverage.

The distance-only reference is used to explain which excluded roads a shortest path would cross. Its geometry is never returned to the frontend. Only eligible paths can be selected. The recommended option minimizes weighted cost; it is not a guarantee of minimum flood probability or physical safety. It may include high-risk segments when no lower-cost acceptable path exists, and those metres are disclosed.

Algorithm references: [NetworkX Dijkstra](https://networkx.org/documentation/stable/reference/algorithms/generated/networkx.algorithms.shortest_paths.weighted.dijkstra_path.html) and [directed multigraphs](https://networkx.org/documentation/stable/reference/classes/multidigraph.html).

## User flow

```mermaid
flowchart TD
    A[Find a safer route] --> B[Choose A and B or try Forecast detour]
    B --> C[POST route request with horizon and revision]
    C --> D{Revision matches current road state?}
    D -- No --> E[Refresh map and retry]
    D -- Yes --> F[Snap to real roads and apply exclusions]
    F --> G{Acceptable connected path?}
    G -- No --> H[No safe route found; no fallback line]
    G -- Yes --> I[Recommended path and eligible alternative]
    I --> J[Show risk, distance and avoided roads]
    J --> K[Change forecast or simulate a closure]
    K --> L[Hide previous route; fetch current snapshot]
    L --> C
```

Use the map to select points, drag A/B, or search a road in the area panel and select Start here / Destination here. Road-inspector endpoints use the midpoint along the actual line. My location is opt-in and may be outside this bounded area. The bundled example is a journey, not a hospital or verified shelter.

## Closures and consistency

`demo_closures` and a monotonic closure revision are persisted separately in `.local/risk.sqlite3` for Indore and `.local/risk-nepal.sqlite3` for Nepal. The existing report JSON is untouched. A PATCH uses an immediate SQLite transaction and an expected revision; conflicting updates return 409. Repeated identical status updates do not advance the revision. Removing a closure restores **unverified**, never verified-open status.

The frontend hides the prior route while a horizon, endpoint or closure update is pending. Requests are cancellable; returned mode, horizon, revision and endpoint coordinates must match. Every returned segment is checked against the displayed snapshot for closed/severe/unknown/missing data. Active journeys refresh the map every 30 seconds to notice changes made in another local tab. This is polling, not live emergency monitoring.

Scenario closures appear as dotted, contrasting road strokes, with a legend and inspector notice. Simulate closure on this route closes a middle segment of the selected path. The backend may return a detour or no acceptable route. Remove closure reverses only that local simulated status.

## API

| Gateway | FastAPI | Purpose |
| --- | --- | --- |
| `GET /api/risk/config?area=nepal` | `GET /api/routing-config?area=nepal` | Configured penalties, snap limit, bundled example |
| `POST /api/risk/routes` | `POST /api/routes` | Risk-aware graph search |
| `PATCH /api/risk/segments/{id}/status` | `PATCH /api/segments/{id}/status` | Simulated closure / restore unverified |

Route body: `{area:"nepal"|"indore", start:{lat,lng}, end:{lat,lng}, horizon:0|30|60|90, mode:"demo"|"live", revision:"…"}`. Closure body: `{status:"closed"|"unverified", revision:"…"}` with `?area=nepal` for the Nepal pilot. Segment reads and health use the same query. Omitted area defaults to Indore for old clients. `backend/openapi.json` contains the Pydantic schemas.

200 route responses distinguish `ok`, `no_acceptable_route` and `unavailable`. Reasons include outside coverage, excessive snapping distance, excluded endpoint, same point and disconnected graph. Invalid coordinates/horizons return 422; unknown roads 404; stale revisions 409; upstream transport failures 503. There is no fallback to OSRM. Live risk mode returns unavailable with no route. The existing Node `/api/routes` stays the separate ordinary OSRM feature.

## Reproducible example

With no scenario closures, **Try forecast detour** selects Service Road at 22.7487932, 75.9054976 and a residential road at 22.7599671, 75.9016578.

| Horizon | Recommendation | Mean risk | Shortest eligible option | Mean risk |
| --- | ---: | ---: | ---: | ---: |
| Now | 1,746.0 m | 16.0/100 | 1,712.4 m | 18.3/100 |
| +90 | 2,170.7 m | 34.5/100 | 1,920.4 m | 38.0/100 |

At +90, the distance-only reference crosses three severe segments. Neither returned option includes them. Simulating a closure on the middle of the recommended route changes the path; reopening it restores the original result. Different manually selected closures may make a route impossible.

## Verification and limits

- 49 backend tests: model/snapshot regression, Nepal pilot selection, exclusions, penalties, partial-edge geometry, one-way direction, restricted access, disconnected networks, overpass topology/snapping, endpoint checks, API validation, closure persistence, stale revisions and offline route calculation.
- 11 Node tests: gateway query/method/body forwarding, bad JSON, origin guard, unavailable routing backend and existing live features.
- 23 frontend tests: live/forecast adapters, pilot-area isolation and routing identity/exclusion checks.
- Production TypeScript/Vite build passes. One upstream Starlette TestClient deprecation warning remains.
- Browser checks cover forecast recalculation, alternative paths, closure/reroute/restore, manual map selection, a no-route result with zero route strokes, and mobile expand/collapse/fit. Widths 320, 360, 390, 430, 768, 1024, 1280, 1440 and 1920 showed no document overflow. Screenshots are in `screenshots/phase03/`.
- Local HTTP timings over three requests per horizon: medians 39–49 ms, range 38.98–72.94 ms. These include gateway response and JSON parsing on this machine, not browser rendering or production load. Raw measurements: `phase03-performance.json`.
- Fresh ZIP extraction smoke check passed: both packaged services started, all four horizons returned valid routes, closure rerouting/restoration worked, stale revisions returned 409, live mode returned no synthetic path, report storage started empty and all frontend entry assets loaded. The check reused installed Python dependencies through `JAL_PYTHON`; it does not establish fresh-machine or second-OS portability. Details: `phase03-package-smoke.json`.

This phase does not add authenticated municipal controls, official closure feeds, validated live flood forecasts, turn-by-turn navigation, turn restrictions, shelter verification/capacity or a travel-time model. No verified refuge data is bundled, so the no-route screen says so. The package excludes local reports, closures, machine-specific Python environments and the original full OSM XML. Docker and a second operating system have not been tested.
