# JalRakshak — Phase 03

## Temporary auth (replace with real provider)

`server.cjs` and `auth.cjs` include a switchable **temporary login / sign-up gate** (`login.html`, served at `/login` and `/signup`) marked with `TEMPORARY AUTH - replace with real provider`.

- Off by default in local development and tests (`AUTH_ENABLED` unset or `false`).
- When `AUTH_ENABLED=true`, all routes except `/login`, `/signup`, `/logout`, `/healthz`, login brand assets, and `/api/auth/*` redirect to `/login` (pages) or return `401` JSON (`/api/*`).
- Users are stored in `$JAL_DATA_DIR/users.json` (`.local/users.json` locally) with salted `crypto.scrypt` hashes and verified via `crypto.timingSafeEqual`. Sessions use `HttpOnly`, `SameSite=Lax`, `Secure` (HTTPS) HMAC-signed cookies with a 24-hour expiry.
- Environment variables (see `.env.example`; never commit real secrets):
  - `AUTH_ENABLED` (`true` to enable gate; `false` or unset to disable)
  - `SESSION_SECRET` (random hex secret for HMAC cookie signing)
  - `TEMP_LOGIN_EMAIL` & `TEMP_LOGIN_PASSWORD` (optional bootstrap account that survives ephemeral container restarts)

## EC2 deployment

The `deploy/` folder runs this project on an **Ubuntu 24.04 ARM64 t4g.small** with Docker Compose. Caddy serves HTTPS and requires a password before either the map or its editable demo controls can be used. Only ports 80 and 443 need to be public; the Node and FastAPI services stay inside Docker. Use a DNS name pointed at the instance's Elastic IP. For a temporary presentation name, `jalrakshak.<IP-with-hyphens>.sslip.io` resolves to that IP.

On the instance, after cloning the repository to `/opt/jalrakshak`:

```sh
sudo SITE_HOST=jalrakshak.1-2-3-4.sslip.io bash /opt/jalrakshak/deploy/ec2-install.sh
```

Replace the example hostname with the actual DNS name. The script installs Ubuntu's Docker and Compose packages, creates swap space for the image build, generates a password, builds the ARM64 app image and starts Caddy. Read the password with `sudo cat /root/jalrakshak-access.txt`; the username is `judge`. The password is never checked into Git. To deploy a later commit, run `sudo git -C /opt/jalrakshak pull --ff-only`, then rerun the install script with the same `SITE_HOST`. It keeps the password and the Docker volume holding SQLite data and reports.

Set the EC2 root EBS volume to at least 30 GiB. Keep an Elastic IP associated so the DNS name and TLS certificate remain valid after a restart. Use an SSM instance profile for terminal access; SSH does not need an inbound rule. Back up the `jal_data` Docker volume before replacing the instance. Cloud services, EBS storage and the public IPv4 address all incur charges. This deployment remains an educational scenario: the two road-risk pilots use simulated flood inputs, even though the roads and separate live weather map use real sources.

The application uses the project owner's supplied JalRakshak Flood Intelligence System logo in the header and app icon.

A responsive road-risk map with a working FastAPI backend, SQLite snapshot cache and **Now / +30 / +60 / +90 minute** controls. Click an actual OpenStreetMap road to inspect its backend-computed score, contributing factors and forecast trend.

**Real roads; simulated flood-risk inputs.** The opening Nepal pilot covers 634 road segments in central Kathmandu Valley, with a mapped OSM river for context. Switch to the Vijay Nagar, Indore pilot for another 2,364 segments and a forecast-detour example. These are bounded pilots, not full-country flood coverage. Rainfall, elevation exposure, drainage, flood history and citizen signals are illustrative fixtures, not field measurements. The backend computes risk-aware scenario routes that exclude severe, closed and unknown roads. This build does not provide validated live flood predictions, official closures or guaranteed safe evacuation routes. The separate **Live map** retains real weather, search and ordinary driving routes.

## After cloning on another computer

Install **Node.js 20+** and **Python 3.12+**, then run these commands in Terminal, PowerShell or Command Prompt:

```sh
git clone https://github.com/Arslan93/Nexathon.git
cd Nexathon
npm ci
npm ci --prefix frontend
npm run setup
npm run build
npm start
```

Open **http://localhost:3000**. Keep the terminal open while using the app; press Ctrl+C to stop it. The first setup needs internet to download Node and Python packages. After that, the bundled flood scenario and graph routing work offline. The optional street basemap and the separate Live map need internet.

If `git clone` asks you to sign in, use an account with access to the repository. For Windows, install Python with its launcher and make sure `node`, `npm` and `py` are on PATH. The `npm run setup` command creates `.venv` locally; it is not copied from this computer.

## Run the ZIP instead

Install **Node.js 20+** and **Python 3.12+**. Extract the entire `output/JalRakshak_Phase03.zip`, then open a terminal in the extracted folder:

```sh
npm run setup
npm start
```

Open **http://localhost:3000**. Keep the terminal running; Ctrl+C stops both services. On Windows, `start-windows.bat` runs setup when the Python environment is missing, then starts the app. Install Python with its launcher and add Node to PATH.

Upgrading from Phase 02: run `npm run setup` again to install NetworkX, then restart `npm start`.

First setup downloads pinned Python packages and needs internet. The ZIP includes the compiled frontend, fonts, road geometry and Leaflet runtime; no frontend build or API key is needed. After setup, the default scenario and graph routing work without internet. **Online street basemap** is optional under Map layers. Live weather, search, OSRM routing and radar need internet and available providers.

Ports 3000 (web gateway) and 8000 (risk service) must be free. To change them on macOS/Linux:

```sh
PORT=3002 RISK_PORT=8002 npm start
```

In PowerShell, set `$env:PORT=3002` and `$env:RISK_PORT=8002`, then run `npm start`. Open the chosen web port. If Python has a custom location, set `JAL_PYTHON` to its absolute executable path when running setup; normal startup uses the created `.venv`.

## Try Phase 03

1. Start in **Nepal / Kathmandu Valley** and select **Explore +90 min** on the map story card. Switch to **India / Vijay Nagar** with the area selector for a second pilot.
2. Compare **Now**, **+30**, **+60** and **+90**. The backend supplies new classifications and counts for each horizon.
3. Click a coloured road, or search its name in **Inspect a road**. On phones, open **Roads** for the list.
4. Inspect five factor contributions and the road's four-point trend. The score is an index, not a flood probability.
5. Select **Unknown** in the area counts. Missing drainage keeps 14 Nepal segments and 51 Indore segments unassessed; it never becomes zero risk.
6. Open **System status** for FastAPI, SQLite and seed status. **Demo controls** explains the scenario and later features.
7. Click **Find a safer route**, then **Try Kathmandu pilot route**. The backend excludes severe, closed and unknown roads. Switch to Indore and try **Forecast detour** to show a changed path between Now and +90.
8. Use **Simulate closure on this route** to persist a scenario closure and recalculate. **Remove closure** restores unverified status. Click any road for start/destination and closure actions.
9. Switch to **Live map** for worldwide geography and the existing weather/route tools. Synthetic risk disappears.

Both pilots use a fictional 15 July 2026 timeline beginning at 09:00 IST, not an actual historical event. The Nepal pilot is a small central Kathmandu area, not all of Nepal. Theme preference persists in the browser. Mobile panels expand/collapse using the handle or navigation controls. Reduced-motion preferences are respected.

## Develop from source

For a checkout without prebuilt assets:

```sh
npm ci
npm ci --prefix frontend
npm run setup
npm run build
npm start
```

Keep `npm start` running and run `npm run frontend` in a second terminal for Vite on port 5173, proxying `/api` to port 3000. Rebuild and refresh the production preview after changes. The previous interface remains at `/classic`.

```sh
npm run test:backend
npm test
npm test --prefix frontend
npm run build
python3 scripts/package_phase03.py
```

The Node gateway serves the UI and proxies `/api/segments` to FastAPI. All weighting, normalization, classification and missing-data decisions live in `backend/engine.py`. `backend/data/model.json` holds configuration. Restart after changing model/seed files; a content-derived revision invalidates the cache. Swagger documentation: **http://127.0.0.1:8000/docs**.

`.local/risk.sqlite3` and `.local/risk-nepal.sqlite3` store separate reproducible snapshot caches and persistent simulated closures. Existing observations remain in `.local/live-state.json`; scenario risk never consumes them. Neither local data nor the machine-specific `.venv` is distributed. Optional settings: `JAL_RISK_DB`, `JAL_DATA_DIR`, `RISK_API_URL`, `RISK_PORT`, `PORT`, and existing `OSRM_URL`, `WEATHER_URL`, `PHOTON_URL`.

## Live data and limits

| Feature | Source and meaning |
| --- | --- |
| Geography | OpenStreetMap; worldwide panning in Live map |
| Weather | Open-Meteo model estimates and 12 hourly forecasts; not street sensors |
| Search | Photon search of OSM locations |
| Routes | OSRM driving geometry, distance/time and directions; no live traffic |
| Route evidence | Five Open-Meteo samples per returned alternative; local reviewed observation conflicts |
| Hospitals | OSM listings within 6 km; access, capacity and shelter status unknown |
| Radar | Latest available RainViewer precipitation frame; not flood depth |
| Observations | Local JSON; pending, locally reviewed, rejected or resolved |

Live alternatives are ordered by recent local report conflicts, available rainfall evidence and travel time. This does not generate paths around flooded roads. No option is represented as flood-safe. Genuine zero rainfall stays zero, provider failures show errors, and missing values remain unknown. Location is requested only after an explicit action. Search terms and chosen coordinates go to the relevant providers. Reports are not shared between computers; local review has no municipal authentication.

Both servers bind to localhost. NetworkX risk-aware routing is implemented for the study-area scenario, with OSM junction IDs, directed roads and conservative snapping. Turn restrictions, live road access, official closures, validated flood prediction, playback/reset, Docker and testing on a second operating system remain incomplete. Mean risk is weighted by travelled distance; it is not a probability. ETA is unavailable.

- [Phase 03 implementation, model and verification](docs/PHASE03.md)
- [Five-minute recording script](docs/DEMO_SCRIPT_PHASE03.md)
- [Implementation plan and phase gates](docs/IMPLEMENTATION_PLAN.md)
- [API and migration boundaries](docs/API_MIGRATION.md)
- [OSM seed provenance and licence](backend/data/README.md)
- [Design system](docs/DESIGN_SYSTEM.md)
- Original PRD: `output/pdf/JalRakshak_Product_Requirements_Document.pdf`

Sources: [OpenStreetMap](https://www.openstreetmap.org/copyright), [Open-Meteo](https://open-meteo.com/en/docs), [OSRM](https://project-osrm.org/docs/v5.24.0/api/), [Photon](https://github.com/komoot/photon), [RainViewer](https://www.rainviewer.com/api/weather-maps-api.html).
