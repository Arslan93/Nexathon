# Phase 02 — road-risk map and backend forecasts

Implemented 4 December 2026. This phase connects the citizen map to a working local risk service. The scenario is a transparent prototype demonstration, not a validated flood forecast.

## What works

- 2,364 actual OSM road segments from a bounded extract of Vijay Nagar, Indore.
- FastAPI health, GeoJSON snapshots and individual road details.
- SQLite cache with eight snapshots: demo/live × Now/30/60/90.
- Server-computed factors, classifications, reason text, confidence and trend.
- Persistent map, road selection, searchable list, filters and unknown states.
- Phone layouts, dark/light appearance, optional online basemap and an offline default.
- Demo/live separation, cancellation of stale requests and backend-error retry.
- One startup command for Node and Python; portable source/runtime ZIP.

## Data flow

```mermaid
flowchart LR
    U[Choose horizon or road] --> R[React workspace]
    R --> N[Node gateway :3000]
    N --> F[FastAPI :8000]
    F --> S[(SQLite snapshots)]
    G[Bundled real OSM roads] --> E[Backend risk engine]
    D[Labelled synthetic factors] --> E
    C[Model configuration] --> E
    E --> S
    F --> P[GeoJSON, counts, factors and revision]
    P --> R
    R --> M[Road colours and inspector]
```

Existing live providers and local observation JSON remain separate. No citizen report or official closure is invented by the scenario.

## Model and missing data

Normalized inputs are 0–100. The PRD heuristic is:

`score = round(0.35 × rainfall + 0.25 × elevation exposure + 0.20 × drainage risk + 0.10 × flood history + 0.10 × citizen signal)`

Rainfall normalization is `min(100, mm/h ÷ 40 × 100)`, using a configurable illustrative saturation of 40 mm/h. Other inputs are already normalized fixtures. Positive scores round to the nearest whole number, with half values rounding up. Weights sum to one. Non-finite, negative/out-of-range inputs and invalid configurations are rejected.

| Score | Classification |
| --- | --- |
| 0–29 | Low |
| 30–59 | Moderate |
| 60–79 | High |
| 80–100 | Severe |
| Any required factor missing | Unknown; score `null` |

Missing factors are not zero-filled or reweighted away. The inspector identifies the absent factor. Confidence is low because scenario factors are illustrative and the model is unvalidated. Road status is `unverified`. A score is not a flood probability, water depth or permission to travel.

All five factor sources are **synthetic**, including rainfall and citizen signals. Spatial fixture zones do not describe measured elevation or actual drainage. The scenario date is fictional: 15 July 2026, 09:00–10:30 IST. Horizon buttons select snapshots; they do not advance wall-clock time or replay a recorded event.

## Reproducible results

| Horizon | Low | Moderate | High | Severe | Unknown | Total |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Now | 757 | 1,279 | 277 | 0 | 51 | 2,364 |
| +30 min | 757 | 858 | 698 | 0 | 51 | 2,364 |
| +60 min | 757 | 858 | 421 | 277 | 51 | 2,364 |
| +90 min | 757 | 0 | 858 | 698 | 51 | 2,364 |

Example: `osm-630448017-2029734384-2029734437`, labelled “bhagyashree colony” in OSM, changes **53 → 63 → 76 → 85**. Its geometry is real; these scores describe only its simulation profile.

## API contract

| Gateway endpoint | Result |
| --- | --- |
| `GET /api/risk/health` | Actual version, SQLite check, seed count/revision and readiness |
| `GET /api/segments?mode=demo&horizon=30` | GeoJSON, matching horizon/mode, revision, scenario timestamps and counts |
| `GET /api/segments/{id}?mode=demo&horizon=30` | Road feature, five contributions, four-horizon trend and explanation |

Direct FastAPI health uses `/api/health`; Node retains its own `/api/health`. Horizons are `0,30,60,90`; invalid horizons/modes return 422, missing IDs 404 and gateway transport failures 503. No fabricated fallback exists.

`mode=live` returns unknown scores for all bundled roads with `syntheticInputs=false`. `mode=demo` includes `syntheticInputs=true` and a scenario label. The frontend rejects mismatched horizon/mode responses and details for a different revision/road. Pydantic validates public payloads; schema: `backend/openapi.json`.

The SQLite revision hashes geometry, fixtures, configuration and engine version. Changing inputs and restarting replaces old cache entries. `fetchedAt` is retrieval time; `issuedAt`/`validAt` are scenario time, never live observations.

## Verification

- **27 backend tests passed**: normalization, thresholds, invalid/missing values, deterministic snapshots, mode separation, factor/trend consistency, revisions, storage and API errors. A socket-blocking test reads all four scenario horizons without network access. One upstream TestClient deprecation warning remains; no failures.
- **11 Node tests passed**: provider/report/coordinate regressions and risk proxy, including unavailable-service behaviour.
- **11 frontend tests passed**: adapter checks, snapshot identity/mode checks and scenario time formatting.
- TypeScript and production Vite build passed. The documented `npm run setup` command succeeded in the existing project environment.
- A fresh ZIP extraction launched both services on temporary ports, served all frontend entry assets and returned all four expected snapshots, the 53/63/76/85 trend and an all-unknown live result. Its local report store started empty. This reused installed Python dependencies via `JAL_PYTHON`; it is not a fresh-Python or second-OS installation test. See `phase02-package-smoke.json`.
- Browser: all horizon counts; map-road click; explanation/trend; unknown drainage; outage UI; mobile expand/fit; dark/light views. No main-preview console warnings/errors during these checks.
- Responsive widths: 320, 360, 390, 430, 768, 1024, 1280, 1440 and 1920 px. Document width matched viewport width. Mobile screenshot: 390 × 844.
- Local gateway measurements: approximately 25–29 ms median per horizon over three samples, 24.62–66.79 ms range, approximately 1.32 MB JSON. See `phase02-performance.json`. These are warmed local HTTP + JSON-parse timings, not browser load, cold-start, FPS or cross-machine claims.

Screenshots: `screenshots/phase02/desktop-risk.jpg` and `screenshots/phase02/mobile-risk.jpg`. Online OSM tiles were enabled for these views; default scenario rendering does not require them.

## Remaining scope

The seed covers one locality, not worldwide flood-risk coverage. Live prediction needs measured rainfall/nowcasts, suitable elevation/drainage inputs, historical labels, calibration and evaluation. Current live hourly weather cannot establish 30-minute street-level flooding.

Phase 03 owns graph routing, closure exclusion and no-acceptable-route results. Phase 04 owns authority verification; Phase 05 owns reset/advance/playback. Docker, a second operating-system run, full accessibility audit and production load/security evaluation are incomplete. Existing live OSRM alternatives must not be presented as flood-safe routes.
