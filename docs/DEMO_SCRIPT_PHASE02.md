# Phase 02 recording script — five minutes

Before recording: `npm run setup` once, then `npm start`. Open http://localhost:3000. Use Dark appearance, Fit study area, and optionally Online street basemap under Map layers if internet is available.

## 0:00–0:40 — introduce the scope

“JalRakshak explores street-level flood risk, beyond an ordinary A-to-B map. This Phase 02 prototype connects a real backend to 2,364 actual OpenStreetMap road segments in Vijay Nagar, Indore. The geography is real; risk inputs are clearly labelled simulations.”

Show the DEMO label and How to use. Do not describe the scenario as a current emergency or recorded historical flood.

## 0:40–1:40 — show forecasts working

Click Now, +30, +60, then +90. Pause for each response. The roads and counts update together. At +90 there are 858 high, 698 severe and 51 unknown segments.

“The frontend displays the result; the Python service calculates scores and stores versioned snapshots in SQLite.”

## 1:40–2:50 — explain a road

Scroll the area panel to Inspect a road. Search segment ID `osm-630448017-2029734384-2029734437` and open the result, “bhagyashree colony”.

Show its trend: 53, 63, 76, 85. Click a trend point to update the map. Show weights: rainfall 35%, elevation 25%, drainage 20%, history 10%, citizen signal 10%.

“These are scenario inputs. This is an explainable prototype score, not a validated flood probability.”

## 2:50–3:30 — demonstrate missing data

Close the inspector, clear the search, select Unknown and open a listed road. Point out missing drainage, a dash instead of a score and low confidence.

“Unknown does not mean safe. We do not replace missing evidence with zero.”

## 3:30–4:10 — show backend and mobile support

Open System status for FastAPI, SQLite, revision and 2,364 segments. Optionally show the phone layout: Roads opens details, Fit area returns to the overview, and horizon controls remain available.

The default scenario works offline after dependency installation. Online street tiles and provider features need internet.

## 4:10–5:00 — distinguish live tools and next work

Switch to Live map. Actual weather/search/OSRM routes remain separate and synthetic risk colours disappear.

“Phase 02 completes the backend-connected risk map and forecast interface. Next comes graph routing that excludes severe or closed segments. Genuine live flood prediction needs measured inputs and validation. This build does not claim any route is flood-safe.”
