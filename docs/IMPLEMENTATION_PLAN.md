# JalRakshak implementation plan

**Latest: Phase 03 routing is implemented.** See [Phase 03](PHASE03.md) for directed NetworkX paths, severe/unknown/closed exclusions, persistent simulated closures, route explanations and no-route states. Official municipal closure feeds remain unavailable. Earlier status notes below are historical.

**Current status: Phase 02 is implemented.** See [Phase 02](PHASE02.md) for the FastAPI/SQLite service, actual OSM seed, backend-owned Now/30/60/90 scores, basic road inspector and verification. Risk inputs remain explicitly synthetic. Phase 03 graph routing and closure handling are still pending. The architecture and gaps below are the original Phase 01 audit, retained as historical context; statements that FastAPI, road-risk snapshots or offline seed geometry are missing are superseded by Phase 02.

Prepared 4 December 2026. This delivery completes the Phase 01 foundation requested in the design brief. It is not a declaration that the full flood-prediction PRD is complete.

## Source of requirements

The audit used the complete 16-page `output/pdf/JalRakshak_Product_Requirements_Document.pdf` and the user's premium UI/UX design brief. Existing working live-data features are preserved during migration.

## Repository audit

| Area | Before this phase | Phase 01 result |
| --- | --- | --- |
| Frontend | Plain JavaScript, Leaflet, long dashboard page | React + TypeScript + Vite; full-height map workspace |
| Styling | Several legacy stylesheets and decorative introduction | Semantic tokens, original SVG identity, local fonts, dark/light/system themes |
| Maps | Real OSM tiles and normalized world coordinates | Same real geography; contextual controls and responsive panels |
| Weather | Open-Meteo current model and hourly forecasts | Typed adapter, map-centre updates, compact interactive hourly timeline |
| Routing | OSRM alternatives and local report conflict checks | New journey panel; real route geometry and sampled weather evidence |
| Reports | Local JSON storage, pending/verified/rejected/resolved | Citizen form and explicitly local review interface preserved |
| Backend | Node HTTP server | Retained as the migration adapter; FastAPI is not implemented |
| Flood model | No production risk service | Explicit “not assessed” state; no fabricated road scores |
| Offline scenario | No deterministic graph/snapshot engine | Documented contract and future phase boundaries |
| Portability | Local Node launch | Prebuilt React assets included; `npm start` does not require a frontend build |

The unused historical schematic engine is not evidence that PRD risk logic is implemented. It is not served or included in the Phase 01 package.

## Design direction

A cartographic workspace with a calm navy dark theme and warm neutral light theme. The map carries the main visual weight. Glacier blue identifies actions and selected routes; risk colours remain reserved for actual backend risk classifications. Unknown road conditions are stated in text. No marketing hero, invented KPI cards, fabricated confidence or synthetic flooding animation.

Desktop: compact horizontal navigation, left area briefing, contextual right inspector and a bottom weather timeline. Tablet: hide the briefing when an inspector needs the space. Mobile: search and map controls above a draggable/clickable bottom sheet, with a persistent five-action navigation bar. The advisory remains visible in expanded-map mode.

## Component architecture

```text
frontend/src/
  main.tsx                 Root, error boundary, local font/style imports
  App.tsx                  Workspace state and current live API coordination
  components/
    MapCanvas.tsx          One Leaflet instance; independent map layers
    Weather.tsx            RainChart and selectable hourly Forecast
    ui.tsx                 Brand, Icon, Button, IconButton, PanelHeading,
                           Empty, Notice, native Modal
  lib/
    api.ts                  Typed live API adapter, coordinate normalization,
                           display formatting, existing evidence ordering
    api.test.ts             Coordinate, missing-data and ordering checks
  styles/
    tokens.css              Theme, colour, spacing, type and motion tokens
    workspace.css           Desktop, tablet and mobile compositions
    fonts.css               Local variable font faces
frontend/public/brand/      Original application icon and wordmark
frontend/public/licenses/   Font licence notices
```

The frontend does not implement a flood model. The existing live adapter orders OSRM alternatives by local conflicts, available forecast evidence and travel time; it cannot generate flood-avoidance paths. Phase 03 will replace this ordering with authoritative server decisions.

Before expanding the application, extract domain views from `App.tsx` into `CitizenWorkspace`, `RoadInspector`, `RoutePlanner`, `IncidentForm`, `AuthorityWorkspace`, `ScenarioControls` and `SystemStatus`. They should share typed domain hooks and presentation primitives, while `MapCanvas` remains mounted.

```mermaid
flowchart LR
  U[Citizen / presenter] --> UI[React map workspace]
  UI --> A[Typed API adapter]
  A --> N[Current Node service]
  N --> W[Open-Meteo / OSRM / Photon]
  N --> J[Local report JSON]
  UI --> T[OSM / RainViewer tiles]
  A -. planned migration .-> F[FastAPI service]
  F -. planned .-> G[Bundled road graph + NetworkX]
  F -. planned .-> D[SQLite incidents and closures]
  F -. planned .-> S[Deterministic scenario snapshots]
```

## Phase boundaries and acceptance gates

| Phase | Scope | Exit gate |
| --- | --- | --- |
| **01 — Foundation (this delivery)** | Audit, design system, SVG brand, reusable controls, React layouts, preserve current live features, document API gaps | Build/tests pass; desktop/mobile screenshots; no invented risk or health data |
| **02 — Citizen map** | FastAPI health and segment contracts; licensed seed GeoJSON for one locality; 0/30/60/90-minute snapshots; true risk legend and forecast timeline | Every styled segment and selected horizon matches the server snapshot, including unknown/missing values |
| **03 — Road intelligence and routing** | Explainable risk inspector, confidence, NetworkX routing, closure exclusion, real reroute and no-safe-route states | Severe/closed edges excluded; disconnected routes fail explicitly; backend determines recommendation |
| **04 — Reporting and authority** | SQLite incidents, water level, optional photo, consent, evidence inspector, review/field-validation statuses, deliberate official-closure confirmation | Only eligible evidence affects the score; confirmed closures update map/routes; no implied dispatch |
| **05 — Simulation and motion** | Deterministic seed/reset/advance, scenario controls, actual snapshot playback, route drawing and change explanations | Replay and reset produce identical scenario states; simulation is labelled everywhere |
| **06 — Accessibility refinement** | Complete keyboard journey, contrast review, reduced-motion testing, phone/tablet interaction polish | 360 × 800 citizen journey; no horizontal overflow; critical touch controls ≥44px; accessibility audit documented |
| **07 — Release QA** | Integration/e2e checks, offline demo, Docker, 2 operating systems, performance and teammate reproduction | PRD AC-01–AC-10, offline startup, deterministic replay, two successful demo rehearsals, measured performance |

Existing live weather, reports and routing have been connected in Phase 01 to make the design usable. Their presence does not mean the later flood-intelligence phases have passed.

## P0 implementation gaps

- S1 onboarding: a concise guide exists; offline/demo/live environment selection awaits backend support.
- S2 risk map: real map exists; road-risk snapshots, confidence and flood horizons are missing.
- S3 road/route intelligence: real driving alternatives exist; no risk explanation or validated lower-risk recommendation.
- S4 reporting: local category/severity/note/consent works; PRD water-level, image and duplicate handling are pending.
- S5 authority: local report review works; municipal authentication, evidence prioritization, field validation and official road status are pending.
- S6 scenario: only a truthful availability explanation exists; there is no working simulation engine.
- S7 status: actual Node/API/weather/local-storage status is shown; SQLite, seed and scenario status require the future service.
- Docker, offline map assets, reproducible graph fixtures and cross-platform release evidence are still required.

Do not present the current build as a completed evacuation system. The next implementation milestone is Phase 02's actual road-segment data contract and offline seed geography.
