# Phase 01 verification report

Executed 4 December 2026 on the current macOS workspace. Scope: the React foundation and preserved live integrations. Full PRD acceptance is **not complete**.

## Executed checks

| Check | Result and scope |
| --- | --- |
| TypeScript and production build | Passed: `npm run build` |
| Frontend unit tests | 7 passed: coordinate wrapping, invalid coordinates, dateline distance, complete/incomplete weather ordering, missing/zero/trace amounts and API error preservation |
| Backend and legacy regression tests | 10 passed: geometry/conflicts, report freshness, normalized coordinates, weather race protection, route sampling, zero/missing/stale forecasts, persistence, provider failure and static isolation |
| React production serving | Passed in backend integration test: root HTML, referenced JS, brand icon, cache/MIME headers and `/classic`; private source paths return 404 |
| Portable ZIP | Passed on this Mac: fresh temporary extraction, Node startup without npm installation, compiled React HTML and referenced assets, API health, empty observation state, classic interface and bundled Leaflet. The first smoke harness timed out reading buffered startup logs; correcting the harness to read the pipe directly produced the passing result |
| Live search | Photon returned actual Bombay Hospital Indore results; destination selected from the Scheme 94/95 listing |
| Live routing | Two OSRM road routes returned: approximately 4 min / 2.1km and 4 min / 1.7km at the time of the check |
| Route weather | 5/5 samples available for each tested route; actual 0mm values displayed without a safe-road claim |
| Weather selection | Selecting a forecast hour updates its selected state; model timestamps/timezone displayed |
| Hospitals | Actual OSM hospital results returned near the tested Indore location |
| Reporting | Location selection opened the actual form; an empty submission was blocked by native validation. No invented observation was saved to the user's running app |
| Local review | Empty queue and explicit local-only authority limitation displayed |
| Guide/status/scenario | Guide opens and Escape closes it; status reflects backend 0.2 and real provider data; scenario view explicitly says the engine is not connected |
| Appearance | Dark, light and system selections tested; system applied the host's dark preference |
| Mobile route journey | Search → destination → calculate → collapsed map → fit route → expand details tested at 360 × 800 |
| Dialog naming | Native guide dialog is discoverable by its accessible title after the final accessibility fix |
| Console | No captured error or warning entries in the tested browser session |

No device-location permission was granted during QA. The browser report-submission success path was not exercised with fictional observations; create/review/persist behaviour is covered by isolated backend fixtures.

## Responsive checks

Measured document and body widths matched the viewport at **320, 360, 390, 430, 768, 1024, 1280, 1440 and 1920px**. Heights were 800px for phone widths and 900px for the others. No page-level horizontal overflow was found. Panel content intentionally scrolls vertically. Detailed measurements are in `screenshots/layout-measurements.json`.

The citizen journey was manually inspected at 360 × 800. Desktop route/map views were inspected at 1440 × 900. All six mobile map toolbar controls measured 44 × 44px after refinement. The desktop briefing keeps its primary actions visible while data scrolls. The phone sheet has an accessible button alternative to dragging.

Actual screenshots:

- `screenshots/desktop-dark.jpg` — 1440 × 900, live route and weather.
- `screenshots/desktop-light.jpg` — 1440 × 900, live route and weather.
- `screenshots/mobile-dark.jpg` — 360 × 800, fitted live route and collapsed sheet.
- `screenshots/mobile-light.jpg` — 360 × 800, expanded route sheet.

## Accessibility evidence and limits

Calculated WCAG contrast for primary, secondary and muted text against primary surfaces, muted text against secondary surfaces, and primary-action text in both themes. All ten sampled combinations exceeded 4.5:1; lowest was **4.91:1**. Measurements are in `screenshots/contrast-measurements.json`. This is a token-level check, not a complete accessibility certification or map-tile contrast audit.

Keyboard Escape dismissal, accessible dialog naming, button labels, native required-field validation and selectable forecast buttons were checked. CSS disables animation/transitions under `prefers-reduced-motion`; explicit map moves/zoom also consult that preference. A complete screen-reader journey, OS-level reduced-motion session, 200% zoom audit and every focus-order path remain Phase 06 work.

## Build performance

The final Vite production build transformed 40 modules in approximately **0.47s**, excluding TypeScript checking. Reported output sizes:

| Output | Raw | Gzip estimate |
| --- | --- | --- |
| App + React DOM JS | 225.35kB | 71.41kB |
| Leaflet JS | 149.70kB | 43.39kB |
| React JS | 11.69kB | 4.17kB |
| CSS | 49.56kB | 13.77kB |

The total JavaScript gzip estimate is about 119kB. These are Vite size estimates; the Node server does not currently enable response compression. Fonts are local assets: Inter variable 48.26kB, Manrope variable 24.84kB, IBM Plex Mono WOFF2 14.71kB, plus its WOFF fallback. The Leaflet instance remains mounted as weather/panel state changes.

No formal browser load-time, FPS, cold-cache, Lighthouse or throttled-device benchmark was run. The PRD's sub-three-second offline map and sub-two-second risk/route targets cannot be signed off before the local engine exists.

## Remaining release gates

- Road-risk snapshots, confidence, explanations, closure-aware graph routing and no-safe-route logic are not implemented.
- Deterministic scenario reset/playback and offline map assets are not implemented.
- Docker CLI exists, but the engine is not running; container startup was not verified. No working Compose stack is claimed.
- Windows/Linux runtime checks, teammate reproduction and two full PRD demo rehearsals remain outstanding.
- Public provider availability is not guaranteed by a successful browser check.

This report supports delivery of **Phase 01**, not production emergency use or completion of Phases 02–07.
