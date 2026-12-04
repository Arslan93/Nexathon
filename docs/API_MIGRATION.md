# API audit and proposed migration

## Implemented in Phase 03

Graph routing and simulated closure writes are now implemented. The gateway exposes `POST /api/risk/routes`, `PATCH /api/risk/segments/{id}/status` and `GET /api/risk/config`. FastAPI uses `/api/routes`, `/api/segments/{id}/status` and `/api/routing-config`, respectively. See [Phase 03](PHASE03.md) and `backend/openapi.json`. This supersedes older statements below that all risk-aware routing/status writes are proposals. Official closures, incident migration and scenario reset/advance remain future work. Node `/api/routes` continues to mean ordinary OSRM routing.

## Implemented in Phase 02

Node remains the browser gateway and live-provider/report service. FastAPI now implements the road-risk service with SQLite snapshots. Browser calls use `/api/risk/health`, `/api/segments?mode=demo&horizon=30` and `/api/segments/{id}?mode=demo&horizon=30`. FastAPI's direct health route is `/api/health`; the Node health route is unchanged. Full response schemas are in `backend/openapi.json`, with TypeScript adapters in `frontend/src/lib/risk.ts`.

Supported horizons: 0, 30, 60, 90. Demo responses explicitly identify synthetic inputs; live responses are unknown with no demo fallback. Invalid inputs return 422, unknown segment IDs 404 and an unavailable upstream service 503 at the gateway. The frontend verifies horizon, mode, road ID and revision before displaying responses. See [Phase 02](PHASE02.md) for exact behaviour. The later routing, closure, incident and scenario-mutation contracts below remain proposals.

The existing live server is `server.cjs`, using Node and JSON persistence. Types in `frontend/src/lib/api.ts` describe those live responses, separately from the implemented risk-service contract.

## Current, implemented endpoints

| Endpoint | Current behaviour |
| --- | --- |
| `GET /api/health` | Actual backend version/mode |
| `GET /api/state` | `{ reports: [...] }` from local JSON |
| `GET /api/weather?lat=…&lng=…` | Open-Meteo model values, hourly data, timezone and retrieval time |
| `GET /api/search?q=…&lat=…&lng=…` | Photon GeoJSON features |
| `GET /api/places?lat=…&lng=…` | Nearby OSM hospital listings |
| `GET /api/radar` | RainViewer host and available frame paths/times |
| `POST /api/routes` | Start/end points → OSRM driving alternatives, geometry, directions, road-snap distances and local report conflicts |
| `POST /api/route-weather` | Five positions per route → actual forecast samples and aggregated precipitation evidence |
| `POST /api/reports` | Category, severity, coordinates, note and observed-consent flag; saved as pending |
| `PATCH /api/reports/{id}` | Local verified/rejected/resolved status |

The word `verified` in the legacy API means local review on this computer. It is not official verification. Coordinates use `{ lat, lng }` at input; GeoJSON geometry uses `[longitude, latitude]`. Longitudes are normalized in the client. API requests still validate coordinates and route distance.

## Original PRD migration contract — partially implemented

The segment and health contracts are implemented as described above. Remaining endpoints/fields are design requirements for later phases; do not assume their presence.

| PRD endpoint | Minimum information the frontend needs |
| --- | --- |
| `GET /api/health` | Version, actual database state, mode, active scenario, seed state and successful-update time |
| `GET /api/segments?horizon=30` | GeoJSON segment IDs/geometry; selected horizon; score/classification or explicit unknown; confidence; road status; data source and timestamp |
| `GET /api/segments/{id}` | Same identity plus backend-computed factor contributions, evidence freshness and reason text |
| `POST /api/routes` | Journey inputs and horizon → connected path, backend recommendation, avoided segments/reasons, known distance/time, confidence and explicit no-safe-route result |
| `GET /api/safe-places` | Stable ID, position, type, verification/source time; capacity/reachability only if known |
| `POST /api/incidents` | Category, location, water-level category, description, optional image and consent → ID and unverified status |
| `PATCH /api/incidents/{id}` | Verify/reject/request-field-validation → persisted status and affected snapshot revision |
| `PATCH /api/segments/{id}/status` | Open/restricted/closed → persisted official status and affected revision |
| `GET /api/scenarios` | IDs, descriptions, deterministic seed/version, steps and current scenario state |
| `POST /api/scenarios/{id}/reset` | Restored seed state, revision, step, simulated timestamp and horizon |
| `POST /api/scenarios/{id}/advance` | Next actual scenario state and revision, including changed risks and closures |

Agree HTTP error behaviour and JSON schema in FastAPI/OpenAPI. Generate or validate TypeScript DTOs from that specification. Never silently reinterpret the live OSRM response as the new risk-aware route response. Return explicit unavailable/unknown values; do not use zero for missing rainfall, risk, confidence or capacity.

## Backend-owned rules

The PRD prototype weights are rainfall 35%, elevation 25%, drainage 20%, historical hotspot 10% and citizen evidence 10%. Thresholds: 0–29 low, 30–59 moderate, 60–79 high, 80–100 severe. Input normalization and confidence must be defined and tested in the backend. These weights are a prototype model, not a scientifically validated flood predictor.

Official closures override model scores. Severe or officially closed roads must be excluded from recommended paths. High/moderate roads receive the PRD penalties. Lack of a connected acceptable path produces an explicit no-safe-route result. The frontend displays this decision and never replaces it with an ordinary driving alternative labelled safe.

Confidence is separate from risk. Unverified reports do not become official closures. Scenario mutation responses should identify the snapshot revision so stale route/weather results cannot overwrite newer state. Route recomputation must use the new backend revision before the UI presents an updated recommendation.

## Migration order

1. Bundle licensed road GeoJSON and deterministic test inputs for one locality.
2. Implement FastAPI health/segments and SQLite storage, with an OpenAPI schema.
3. Connect a separately labelled offline demo mode while preserving the existing live adapter.
4. Add graph routing and demonstrate severe/closed/disconnected cases with backend tests.
5. Migrate reporting/review and add official road status.
6. Add deterministic scenario reset/advance, then playback and motion.
7. Package and test Docker with internet disconnected on the required operating systems.

The frontend never generates synthetic data to conceal unavailable endpoints.
