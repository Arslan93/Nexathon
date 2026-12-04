'use strict';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const shapes = {
 map:'<path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16M15 5v16"/>',
 route:'<circle cx="5" cy="5" r="2"/><circle cx="19" cy="19" r="2"/><path d="M5 7v8a4 4 0 004 4h3M19 17V9a4 4 0 00-4-4h-3"/>',
 pin:'<path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1116 0z"/><circle cx="12" cy="10" r="2.5"/>',
 shield:'<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6zM8 12l3 3 5-6"/>',
 waves:'<path d="M2 7c3-4 5 4 8 0s5 4 8 0 4 0 4 0M2 12c3-4 5 4 8 0s5 4 8 0 4 0 4 0M2 17c3-4 5 4 8 0s5 4 8 0 4 0 4 0"/>',
 info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v.1"/>',
 refresh:'<path d="M3 10a9 9 0 119 11M3 4v6h6"/>',
 rain:'<path d="M6 14a4 4 0 01-1-8 6 6 0 0111-1 4.5 4.5 0 011 9M8 16l-1 3m6-3-1 3m6-3-1 3"/>',
 sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1"/>',
 cloud:'<path d="M7 18a5 5 0 01-1-10 6 6 0 0111-1 5.5 5.5 0 011 11z"/>',
 locate:'<circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/><path d="M12 2v4m0 12v4M2 12h4m12 0h4"/>',
 swap:'<path d="M4 8h16m-4-4 4 4-4 4M20 16H4m4-4-4 4 4 4"/>',
 search:'<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',
 close:'<path d="m6 6 12 12M6 18 18 6"/>',
 building:'<path d="M5 21V3h14v18M9 7h1m4 0h1M9 11h1m4 0h1M9 15h1m4 0h1M10 21v-3h4v3"/>'
};
function icon(name) { return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor">${shapes[name] || shapes.info}</svg>`; }
$$('[data-icon]').forEach(el => el.innerHTML = icon(el.dataset.icon));
$$('[data-view]').forEach(el => el.title = el.getAttribute('aria-label'));
const cities = { dubai: { lat: 25.2048, lng: 55.2708, name: 'Dubai', country: 'United Arab Emirates' }, indore: { lat: 22.7533, lng: 75.8937, name: 'Indore', country: 'India' } };
let city = cities.dubai, weather = null, selectedHour = 0, reports = [], reportsAvailable = false, places = [], searchResults = [], routeData = null, selectedRoute = 0, view = 'overview', pick = null, reportPoint = null;
let start = { ...city, name: 'Dubai centre · selected point' }, end = null;
let map, endpoints, routeLayer, reportLayer, placesLayer, radarLayer = null, toastTimer;
let weatherRequest = 0, routeRequest = 0, searchRequest = 0, placesRequest = 0, radarRequest = 0;
let weatherTimer, weatherTargetKey = null;
const normalizePoint = JalCoordinates.normalizePoint;
function toast(text) { clearTimeout(toastTimer); $('#toast').textContent = text; $('#toast').hidden = false; toastTimer = setTimeout(() => $('#toast').hidden = true, 5500); }
async function request(path, method = 'GET', data) {
  const response = await fetch(path, { method, headers: data ? { 'Content-Type': 'application/json' } : {}, body: data ? JSON.stringify(data) : undefined, signal: AbortSignal.timeout(25000) });
  const result = await response.json(); if (!response.ok) throw new Error(result.error || 'Request failed. Please try again.'); return result;
}
function coordinate(p) { const point = normalizePoint(p); return point ? `${point.lat.toFixed(5)}, ${point.lng.toFixed(5)}` : 'Location unavailable'; }
function params(p) { const point = normalizePoint(p); if (!point) throw new Error('Choose a location between 85°S and 85°N.'); return `lat=${point.lat.toFixed(4)}&lng=${point.lng.toFixed(4)}`; }
const unit = v => typeof v === 'number' && Number.isFinite(v) ? v.toFixed(1) : '—';
const rainAmount = v => typeof v === 'number' && v > 0 && v < .1 ? '<0.1' : unit(v);
function time(value, zone, date = false) { return new Intl.DateTimeFormat('en-GB', { timeZone: zone || weather?.timezone || undefined, ...(date ? { day: 'numeric', month: 'short' } : {}), hour: '2-digit', minute: '2-digit' }).format(new Date(typeof value === 'number' ? value * 1000 : value)); }
function nearbyReports() { const center = map.getCenter(); return reports.filter(r => map.distance(center, [r.lat, r.lng]) <= 20000); }
function recent(r) { return Date.now() - Date.parse(r.createdAt) < 21600000; }
function scrollBehavior() { return document.body.classList.contains('motion-off') || window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'; }
function navigate(next, scroll = true) {
  view = next;
  $$('[data-view]').forEach(el => { const active = el.dataset.view === view; el.classList.toggle('active', active); if (active) el.setAttribute('aria-current', 'page'); else el.removeAttribute('aria-current'); });
  $('#view-label').textContent = $(`[data-view="${view}"]`).getAttribute('aria-label'); renderReports();
  const target = { routes: '#map-workspace', weather: '#weather-section', facilities: '#locations-section', reports: '#reports-section', review: '#reports-section' }[view];
  if (scroll) { if (target) $(target).scrollIntoView({ behavior: scrollBehavior(), block: 'start' }); else window.scrollTo({ top: 0, behavior: scrollBehavior() }); }
}
function setPick(mode) { pick = mode; $('#cancel-pick').hidden = false; $('#map-action-label').textContent = `Select ${mode === 'start' ? 'a starting point (A)' : mode === 'end' ? 'a destination (B)' : 'the incident location'} on the map`; $('#map-action-label').classList.add('picking'); $('#real-map').classList.add('picking'); document.querySelector('.map-card').scrollIntoView({ behavior: scrollBehavior(), block: 'center' }); }
function clearPick() { pick = null; $('#cancel-pick').hidden = true; $('#map-action-label').textContent = 'Click the map to set a point'; $('#map-action-label').classList.remove('picking'); $('#real-map').classList.remove('picking'); }
function clearRoute() { routeRequest++; routeData = null; routeLayer.clearLayers(); $('#route-evidence').innerHTML = '<p class="helper">Compare routes to see forecast precipitation and reported incidents.</p>'; $('#route-results').innerHTML = `<div class="route-empty">${icon('route')}<p>${end ? 'Ready to compare' : 'Choose your destination'}</p><small>${end ? 'Compare routes using the selected locations.' : 'Search for a place or select a point on the map.'}</small></div>`; $('#find-route').disabled = false; $('#find-route').innerHTML = icon('route') + 'Compare routes'; }
function setEndpoint(which, p, name) { const point = normalizePoint(p); if (!point) return toast('Choose a location between 85°S and 85°N.'); if (which === 'start') start = { ...point, name: name || coordinate(point) }; else end = { ...point, name: name || coordinate(point) }; clearPick(); clearRoute(); renderEndpoints(); map.closePopup(); }
function renderEndpoints() {
  $('#start-name').textContent = start?.name || 'Select on the map'; $('#end-name').textContent = end?.name || 'Select on the map'; endpoints.clearLayers();
  for (const [point, label] of [[start, 'A'], [end, 'B']]) if (point) {
    L.marker([point.lat, point.lng], { draggable: true, icon: L.divIcon({ className: 'endpoint-pin', html: `<span class="${label === 'B' ? 'destination' : ''}">${label}</span>`, iconSize: [30, 30], iconAnchor: [15, 15] }), title: `${label}: ${point.name}` }).addTo(endpoints).on('dragend', e => { setEndpoint(label === 'A' ? 'start' : 'end', e.target.getLatLng()); });
  }
}
function openReport(p) { const point = normalizePoint(p); if (!point) return toast('Choose a location between 85°S and 85°N.'); reportPoint = point; clearPick(); map.closePopup(); $('#report-location').textContent = `Selected location: ${coordinate(point)}`; $('#report-error').textContent = ''; $('#report-dialog').showModal(); }
function inspectPoint(p) {
  const anchor = p; p = normalizePoint(p); if (!p) return toast('Choose a location between 85°S and 85°N.');
  const html = `<div class="point-popup"><strong>Selected map location</strong><p>${coordinate(p)}</p><div><button data-point="start" data-lat="${p.lat}" data-lng="${p.lng}">Start here</button><button data-point="end" data-lat="${p.lat}" data-lng="${p.lng}">Go here</button></div><button data-point="report" data-lat="${p.lat}" data-lng="${p.lng}">Report observation here</button></div>`;
  L.popup().setLatLng(anchor).setContent(html).openOn(map);
}
function setupMap() {
  if (!window.L) { $('#map-error').hidden = false; $('#map-error').textContent = 'Map library missing. Run npm install, then npm start.'; return false; }
  map = L.map('real-map', { zoomControl: false, worldCopyJump: true, minZoom: 2 }).setView([city.lat, city.lng], 13);
  L.control.zoom({ position: 'topright' }).addTo(map);
  const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' }).addTo(map);
  tiles.on('tileerror', () => { $('#map-error').hidden = false; $('#map-error').textContent = 'Some map tiles could not load. Check your connection; zoom or pan to retry.'; });
  tiles.on('tileload', () => { $('#map-error').hidden = true; });
  routeLayer = L.layerGroup().addTo(map); placesLayer = L.layerGroup().addTo(map); reportLayer = L.layerGroup().addTo(map); endpoints = L.layerGroup().addTo(map);
  map.on('click', e => { if (pick === 'report') openReport(e.latlng); else if (pick) setEndpoint(pick, e.latlng); else inspectPoint(e.latlng); });
  map.on('moveend', () => {
    const centre = map.getCenter(), point = normalizePoint(centre);
    if (point && Math.abs(centre.lng - point.lng) > 0.000001) { map.setView([point.lat, point.lng], map.getZoom(), { animate: false }); return; }
    renderReports(); queueMapWeather();
  }); renderEndpoints(); return true;
}
function showWeatherArea(point) {
  const preset = point && Object.entries(cities).find(([, place]) => map.distance(point, place) < 1000);
  $('#city-select').value = preset ? preset[0] : 'map';
  $('#city-label').textContent = preset ? `${preset[1].name}, ${preset[1].country}` : point ? `map centre (${coordinate(point)})` : 'this map area';
}
function clearWeather(message) {
  weather = null;
  $('#temperature').textContent = $('#rain-value').textContent = $('#rain-probability').textContent = '—';
  $('#weather-condition').textContent = message; $('#rain-time').textContent = message;
  $('#forecast-description').textContent = message; $('#forecast-hours').innerHTML = `<p class="helper">${esc(message)}</p>`;
  $('#weather-updated').textContent = 'Waiting for source timestamp';
  $('#forecast-explanation').textContent = 'Awaiting source data for this area. No flood assessment is available.';
}
function queueMapWeather() {
  const point = normalizePoint(map.getCenter()); showWeatherArea(point);
  if (!point || map.getZoom() < 7) {
    clearTimeout(weatherTimer); weatherTargetKey = null; weatherRequest++;
    clearWeather(point ? 'Zoom in to load local weather.' : 'Weather is available between 85°S and 85°N.');
    return;
  }
  const key = params(point); if (key === weatherTargetKey) return;
  clearTimeout(weatherTimer); weatherTargetKey = key; weatherRequest++;
  clearWeather('Map moved · updating weather for this area…');
  // Wait for panning to settle. Invalidating the token immediately also prevents
  // a slower response for the previous city from replacing the new area's data.
  weatherTimer = setTimeout(() => loadWeather(point), 800);
}
function weatherDescription(code) { if (code === 0) return 'Clear sky'; if (code <= 3) return 'Cloudy conditions'; if (code <= 48) return 'Fog'; if (code <= 67) return 'Rain or drizzle'; if (code <= 77) return 'Snow'; if (code <= 86) return 'Showers'; return 'Thunderstorms'; }
function hours() { if (!weather) return []; return weather.hourly.time.map((t, i) => ({ t, rain: weather.hourly.precipitation[i], probability: weather.hourly.precipitation_probability[i] })).filter(h => h.t >= weather.current.time).slice(0, 12); }
function renderWeather() {
  if (!weather) return;
  const items = hours(), selected = items[selectedHour] || items[0], stale = Math.abs(Date.now() / 1000 - weather.current.time) > 5400;
  $('#temperature').textContent = unit(weather.current.temperature_2m); $('#weather-condition').textContent = `${weatherDescription(weather.current.weather_code)} · ${stale ? 'Older source data' : 'Model estimate'}`;
  $('#rain-value').textContent = rainAmount(selected?.rain); $('#rain-probability').textContent = selected?.probability ?? '—'; $('#rain-time').textContent = selected ? `Hour ending ${time(selected.t)} · ${weather.timezone}` : 'No hourly forecast available';
  const max = Math.max(1, ...items.map(h => h.rain || 0));
  $('#forecast-hours').innerHTML = items.map((h, i) => `<button class="forecast-hour ${i === selectedHour ? 'selected' : ''}" data-hour="${i}" aria-pressed="${i === selectedHour}"><span>${time(h.t)}</span><span class="hour-chart"><i style="height:${h.rain === 0 || h.rain == null ? 0 : Math.max(3, h.rain / max * 60)}px;min-height:0"></i></span><strong>${esc(rainAmount(h.rain))}<small> mm</small></strong><small>${h.probability ?? '—'}% chance</small></button>`).join('');
  $('#forecast-explanation').innerHTML = `${items.length && items.every(h => h.rain === 0) ? '<strong>No precipitation forecast.</strong> The model returns 0 mm for the hours below.' : 'Hourly model forecast. Missing values appear as —; trace amounts as &lt;0.1 mm.'} Road conditions remain unverified. <a href="/api/weather?${params(weather.requested)}" target="_blank" rel="noopener">View source data</a>`;
  $('#forecast-description').textContent = `Hourly precipitation at ${coordinate(weather.requested)} · ${weather.timezone}`;
  $('#weather-updated').textContent = `${stale ? 'Source timestamp is old · ' : ''}Model time: ${time(weather.current.time, weather.timezone, true)} · Retrieved ${time(weather.fetchedAt, weather.timezone)}`;
}
async function loadWeather(p = map.getCenter()) {
  clearTimeout(weatherTimer); const token = ++weatherRequest; p = normalizePoint(p); showWeatherArea(p);
  if (!p) { weatherTargetKey = null; clearWeather('Choose a location between 85°S and 85°N.'); return; }
  weatherTargetKey = params(p); clearWeather(`Loading weather for ${coordinate(p)}…`);
  $('#forecast-hours').innerHTML = '<p class="helper">Connecting to Open-Meteo…</p>';
  try { const data = await request('/api/weather?' + params(p)); if (token !== weatherRequest) return; weather = data; selectedHour = 0; renderWeather(); }
  catch (e) { if (token !== weatherRequest) return; $('#weather-condition').textContent = 'Weather unavailable'; $('#forecast-description').textContent = e.message; $('#forecast-hours').innerHTML = '<p class="helper">No substitute or simulated weather is shown. Use Refresh data to retry.</p>'; }
}
function maneuver(step) { const type = step.type.replaceAll('_', ' '), modifier = step.modifier.replaceAll('_', ' '); if (type === 'depart') return 'Start driving'; if (type === 'arrive') return 'Arrive at destination'; return (type === 'turn' ? 'Turn' : type[0].toUpperCase() + type.slice(1)) + (modifier ? ' ' + modifier : '') + (step.exit ? `, exit ${step.exit}` : ''); }
function drawRoutes() {
  routeLayer.clearLayers(); if (!routeData) return;
  const order = routeData.routes.map((r, i) => ({ r, i })).sort((a, b) => (a.i === selectedRoute ? 1 : 0) - (b.i === selectedRoute ? 1 : 0));
  for (const { r, i } of order) {
    const selected = i === selectedRoute, color = r.conflicts.length ? '#c86f4e' : selected ? '#356f9b' : '#a0adbb';
    L.geoJSON(r.geometry, { style: { color: '#fff', weight: selected ? 10 : 7, opacity: .9 }, interactive: false }).addTo(routeLayer);
    L.geoJSON(r.geometry, { style: { color, weight: selected ? 6 : 4, opacity: selected ? .95 : .6, dashArray: r.conflicts.length ? '8 7' : undefined } }).addTo(routeLayer).on('click', () => { selectedRoute = i; renderRoutes(); });
  }
  const evidence = routeData.weather?.routes.find(r => r.id === routeData.routes[selectedRoute].id);
  for (const [i, s] of (evidence?.samples || []).entries()) L.circleMarker([s.requested.lat, s.requested.lng], { radius: 7, color: '#fff', weight: 2, fillColor: s.complete ? '#356f9b' : '#8b9297', fillOpacity: 1 }).addTo(routeLayer).bindPopup(`<strong>Weather sample ${i + 1}</strong><p>${s.complete ? esc(rainAmount(s.totalMm)) + ' mm over the displayed 3-hour period' : 'Forecast unavailable'}</p><p>Model grid point: ${esc(s.cell.lat)}, ${esc(s.cell.lng)}<br>Flood depth: unknown</p>`);
}
function routeRain(r) { return routeData.weather?.routes.find(w => w.id === r.id); }
function renderEvidence() {
  const w = routeData.weather;
  if (!w) { $('#route-evidence').innerHTML = `<p class="helper">${routeData.weatherError ? esc(routeData.weatherError) + ' Route weather is unavailable; flood conditions remain unknown.' : 'Checking current forecast data at five distance-spaced points per route…'}</p>`; return; }
  const complete = w.routes.every(r => r.complete), sameRain = complete && new Set(w.routes.map(r => r.maxTotalMm.toFixed(3))).size === 1;
  $('#route-evidence').innerHTML = `<p class="evidence-period"><strong>${time(w.periodStart, 'UTC', true)}–${time(w.periodEnd, 'UTC')} UTC</strong> · Three hourly periods, including the current hour</p><div class="evidence-scroll"><table><thead><tr><th>Road option</th><th>Max 3-hour precipitation*</th><th>Peak hourly precipitation</th><th>Weather samples</th><th>Reported incidents</th><th>Flood assessment</th></tr></thead><tbody>${routeData.routes.map((r, i) => { const e = routeRain(r); return `<tr class="${i === selectedRoute ? 'chosen' : ''}"><td><button data-route="${i}">Route ${r.id + 1} · ${Math.ceil(r.duration / 60)} min</button></td><td>${esc(rainAmount(e.maxTotalMm))} mm</td><td>${esc(rainAmount(e.peakMm))} mm/h</td><td>${e.availableSamples}/5 · ${e.modelCells} grid point(s)</td><td>${r.conflicts.length ? r.conflicts.length + ' conflict(s)' : 'No matched local report'}</td><td><strong>Unknown</strong></td></tr>`; }).join('')}</tbody></table></div><p class="helper">${sameRain ? 'The sampled forecasts show no precipitation difference between these routes. There is no weather-based reason here to prefer one route.' : complete ? 'Routes are ordered by local report conflicts, then the lowest maximum forecast precipitation, then driving time. This is a weather comparison, not a flood-safety recommendation.' : 'Some forecast samples are missing or stale. Weather is excluded from ranking; only local report conflicts and driving time are compared.'}</p><details class="method-note"><summary>How this comparison is calculated</summary><p class="source-caption">*Highest total at any of five sampled locations, not a sum across the route. Nearby roads may share the same weather grid point. Unsampled sections, drainage, flood depth and official closures are unassessed. <a href="${w.source}" target="_blank" rel="noopener">Open-Meteo methodology</a> · Retrieved ${time(w.fetchedAt, 'UTC', true)} UTC.</p></details>`;
}
function renderRoutes() {
  if (!routeData) return; drawRoutes();
  const allConflict = routeData.routes.every(r => r.conflicts.length), route = routeData.routes[selectedRoute];
  $('#route-results').innerHTML = `${allConflict ? '<p class="route-warning"><strong>No conflict-free option returned.</strong> Every returned route intersects a locally reviewed incident. No route is recommended.</p>' : ''}<div class="route-options">${routeData.routes.map((r, i) => { const w = routeRain(r); return `<button class="real-route ${i === selectedRoute ? 'selected' : ''}" data-route="${i}" aria-pressed="${i === selectedRoute}"><span><strong>${Math.ceil(r.duration / 60)} min</strong><small>Route ${r.id + 1} · ${(r.distance / 1000).toFixed(1)} km</small></span><span class="route-check ${r.conflicts.length ? 'has-conflict' : ''}">${r.conflicts.length ? `${r.conflicts.length} local report conflict(s)` : 'Flood status unknown'}</span><span class="route-rain">${w ? `${esc(rainAmount(w.maxTotalMm))} mm · max sampled 3-hour precipitation` : routeData.weatherError ? 'Route weather unavailable' : 'Checking forecast along route…'}</span></button>`; }).join('')}</div><p class="helper">${routeData.activeReportsChecked === 0 ? 'No recent reviewed reports are available. Road conditions have not been verified.' : `${routeData.activeReportsChecked} recent reports in local storage checked. No match does not establish road safety.`}</p><p class="route-unknown">Flood depth, drainage and official closures: <strong>not connected</strong>.</p><details class="directions"><summary>Road-by-road directions (${route.steps.length})</summary><ol>${route.steps.map(s => `<li><strong>${esc(maneuver(s))}</strong><span>${esc(s.name || 'Unnamed road')} · ${s.distance < 1000 ? Math.round(s.distance) + ' m' : (s.distance / 1000).toFixed(1) + ' km'}</span></li>`).join('')}</ol></details><p class="source-caption">OSRM · Retrieved ${time(routeData.fetchedAt)}<br>Map points snapped to roads: ${routeData.waypoints.map(w => Math.round(w.distance) + ' m').join(' / ')}</p>`;
  renderEvidence();
}
async function loadRoutes(fit = true) {
  if (!start || !end) return toast('Choose both a start and destination first.');
  const token = ++routeRequest; $('#find-route').disabled = true; $('#find-route').textContent = 'Comparing routes…'; routeData = null; routeLayer.clearLayers(); $('#route-evidence').innerHTML = '<p class="helper">Loading route data…</p>'; $('#route-results').innerHTML = '<p class="helper loading-state">Finding road options and checking the forecast…</p>';
  try {
    const data = await request('/api/routes', 'POST', { start, end }); if (token !== routeRequest) return; routeData = data; selectedRoute = 0; renderRoutes(); if (fit) map.fitBounds(L.geoJSON(data.routes[0].geometry).getBounds(), { padding: [40, 55], maxZoom: 16 });
    try {
      const evidence = await request('/api/route-weather', 'POST', { routes: data.routes.map(r => ({ id: r.id, points: r.weatherPoints })) });
      if (token !== routeRequest) return; routeData.weather = evidence;
      const allComplete = evidence.routes.every(r => r.complete);
      routeData.routes.sort((a, b) => a.conflicts.length - b.conflicts.length || (allComplete ? routeRain(a).maxTotalMm - routeRain(b).maxTotalMm : 0) || a.duration - b.duration);
      selectedRoute = 0;
    } catch (e) { if (token !== routeRequest) return; routeData.weatherError = e.message; }
    renderRoutes();
  }
  catch (e) { if (token === routeRequest) { $('#route-results').innerHTML = `<p class="route-warning">${esc(e.message)}</p>`; $('#route-evidence').innerHTML = '<p class="helper">No route available to assess.</p>'; } }
  finally { if (token === routeRequest) { $('#find-route').disabled = false; $('#find-route').innerHTML = icon('route') + 'Compare routes'; } }
}
function resultPoint(f) { return { lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], name: f.properties.name || f.properties.street || 'Map location' }; }
async function searchPlaces(e) {
  e.preventDefault(); const query = $('#search-query').value.trim(), token = ++searchRequest, button = $('#search-form button'); button.disabled = true; $('#search-results').innerHTML = '<p class="helper">Searching OpenStreetMap places…</p>';
  try { const data = await request(`/api/search?${params(map.getCenter())}&q=${encodeURIComponent(query)}`); if (token !== searchRequest) return; searchResults = data.features;
    $('#search-results').innerHTML = searchResults.length ? searchResults.map((f, i) => `<div class="search-result"><strong>${esc(resultPoint(f).name)}</strong><p>${esc([f.properties.street, f.properties.city, f.properties.country].filter(Boolean).join(', '))}</p><div><button data-result="${i}" data-which="start">Set start</button><button data-result="${i}" data-which="end">Set destination</button></div></div>`).join('') : '<p class="helper">No matching places. Try adding the city name or select a point on the map.</p>';
  } catch (error) { if (token === searchRequest) $('#search-results').innerHTML = `<p class="route-warning">${esc(error.message)}</p>`; }
  finally { button.disabled = false; }
}
async function loadHospitals() {
  const token = ++placesRequest; $('#load-hospitals').disabled = true; $('#hospital-list').innerHTML = '<p class="helper">Querying real hospital listings within 6 km…</p>'; places = []; placesLayer.clearLayers();
  try { const data = await request('/api/places?' + params(map.getCenter())); if (token !== placesRequest) return; places = data.places;
    $('#hospital-list').innerHTML = places.length ? places.slice(0, 12).map((p, i) => `<article class="hospital-card"><span class="hospital-symbol">${icon('building')}</span><div><h3>${esc(p.name)}</h3><p>OSM listing · Emergency service: ${esc(p.emergency)}</p><a href="${p.source}" target="_blank" rel="noopener">View source</a></div><button class="button secondary small" data-hospital="${i}">Route here</button></article>`).join('') : '<p class="helper">No hospital listings returned in this area. Try moving the map or use place search.</p>';
    for (const [i, p] of places.entries()) L.marker([p.lat, p.lng], { icon: L.divIcon({ className: 'hospital-pin', html: '+', iconSize: [28, 28] }), title: p.name }).addTo(placesLayer).bindPopup(`<strong>${esc(p.name)}</strong><p>OpenStreetMap hospital listing. Access not verified.</p><button class="popup-button" data-hospital="${i}">Route here</button>`);
  } catch (e) { if (token === placesRequest) $('#hospital-list').innerHTML = `<p class="route-warning">${esc(e.message)} You can also search for a hospital by name in the route planner.</p>`; }
  finally { $('#load-hospitals').disabled = false; }
}
function renderReports() {
  if (!reportsAvailable) { $('#report-total').textContent = '—'; $('#report-caption').textContent = 'Observations unavailable'; return; }
  if (!map) return; reportLayer.clearLayers(); const nearby = nearbyReports(); $('#report-total').textContent = nearby.filter(r => !['rejected', 'resolved'].includes(r.status) && recent(r)).length;
  $('#report-caption').textContent = 'Submitted locally · Last 6 hours';
  for (const r of nearby.filter(r => !['rejected', 'resolved'].includes(r.status) && recent(r))) {
    const reviewed = r.status === 'verified', color = reviewed ? '#c27651' : '#d6ab53';
    L.circle([r.lat, r.lng], { radius: r.radius, color, weight: 2, fillOpacity: .18, dashArray: reviewed ? undefined : '4 4' }).addTo(reportLayer).bindPopup(`<strong>${esc(r.category)}</strong><p>${esc(r.note)}</p><p>${reviewed ? 'Locally reviewed' : 'Unreviewed'} · ${time(r.createdAt, undefined, true)}</p><small>User observation, not an official advisory.</small>`);
  }
  $('#reports-heading').textContent = view === 'review' ? 'Local incident review' : 'Community observations';
  $('#reports-description').textContent = view === 'review' ? 'Review observations on this computer. This is not a government authority account.' : 'Reports within 20 km of the map centre. Stored on this device.';
  $('#report-list').innerHTML = nearby.length ? nearby.map(r => `<article class="report-row"><span class="report-symbol">${icon('pin')}</span><div><h3>${esc(r.category)} · ${esc(r.severity)}</h3><p>${esc(r.note)}</p><small>${coordinate(r)} · ${time(r.createdAt, undefined, true)} · Local user</small></div><span class="status-badge ${r.status}">${!recent(r) ? 'Expired' : r.status === 'verified' ? 'Locally reviewed' : r.status === 'pending' ? 'Unreviewed' : r.status}</span><div class="report-row-actions"><button class="button secondary small" data-observation="${r.id}">View</button>${view === 'review' && recent(r) && r.status === 'pending' ? `<button class="button primary small" data-review="${r.id}" data-status="verified">Confirm</button><button class="button subtle small" data-review="${r.id}" data-status="rejected">Reject</button>` : ''}${view === 'review' && r.status === 'verified' ? `<button class="button secondary small" data-review="${r.id}" data-status="resolved">Resolve</button>` : ''}</div></article>`).join('') : '<div class="empty-state"><strong>No local observations yet</strong><br>Reports submitted near this area will appear here. Road conditions remain unverified.</div>';
}
async function loadReports() { try { const data = await request('/api/state'); reports = data.reports; reportsAvailable = true; $('#connection').innerHTML = '<i></i>Local server connected'; renderReports(); } catch (e) { reportsAvailable = false; reportLayer.clearLayers(); renderReports(); $('#connection').textContent = 'Local server unavailable'; $('#report-list').innerHTML = `<p class="route-warning">${esc(e.message)} Reports could not be loaded.</p>`; } }
async function reviewReport(id, status) {
  try { const data = await request('/api/reports/' + id, 'PATCH', { status }); reports = data.reports; reportsAvailable = true; renderReports(); if (routeData) await loadRoutes(false); toast('Report status updated. Route comparisons refreshed.'); }
  catch (e) { toast(e.message); }
}
async function toggleRadar() {
  if (radarLayer) { map.removeLayer(radarLayer); radarLayer = null; radarRequest++; $('#radar-toggle').setAttribute('aria-pressed', 'false'); $('#radar-status').textContent = 'Radar off'; return; }
  const token = ++radarRequest; $('#radar-toggle').disabled = true; $('#radar-status').textContent = 'Loading radar metadata…';
  try { const data = await request('/api/radar'); if (token !== radarRequest) return; const frame = data.frames.at(-1); if (!frame || data.host !== 'https://tilecache.rainviewer.com' || !frame.path.startsWith('/v2/radar/')) throw new Error('No usable radar frame is available.');
    radarLayer = L.tileLayer(`${data.host}${frame.path}/256/{z}/{x}/{y}/2/1_1.png`, { opacity: .55, maxNativeZoom: 7, maxZoom: 19, attribution: '<a href="https://www.rainviewer.com/">RainViewer</a>' }).addTo(map);
    radarLayer.on('tileerror', () => { $('#radar-status').textContent = 'Radar tile unavailable · coverage is not guaranteed'; });
    $('#radar-toggle').setAttribute('aria-pressed', 'true'); $('#radar-status').textContent = `Radar frame ${time(frame.time, 'UTC', true)} UTC · Coverage varies`;
    toast('Radar shows precipitation, not flooding. Blank areas may have no radar coverage.');
  } catch (e) { $('#radar-status').textContent = 'Radar unavailable'; toast(e.message); }
  finally { $('#radar-toggle').disabled = false; }
}
document.addEventListener('click', event => {
  const pickButton = event.target.closest('[data-pick]'); if (pickButton) return setPick(pickButton.dataset.pick);
  const popup = event.target.closest('[data-point]'); if (popup) { const p = { lat: +popup.dataset.lat, lng: +popup.dataset.lng }; return popup.dataset.point === 'report' ? openReport(p) : setEndpoint(popup.dataset.point, p); }
  const result = event.target.closest('[data-result]'); if (result) { const p = resultPoint(searchResults[+result.dataset.result]); setEndpoint(result.dataset.which, p, p.name); map.setView([p.lat, p.lng], 15); $('#search-results').innerHTML = ''; return; }
  const hospital = event.target.closest('[data-hospital]'); if (hospital) { const p = places[+hospital.dataset.hospital]; setEndpoint('end', p, p.name); navigate('routes'); loadRoutes(); return; }
  const route = event.target.closest('[data-route]'); if (route) { selectedRoute = +route.dataset.route; renderRoutes(); return; }
  const hour = event.target.closest('[data-hour]'); if (hour) { selectedHour = +hour.dataset.hour; renderWeather(); return; }
  const navigation = event.target.closest('[data-view]'); if (navigation) return navigate(navigation.dataset.view);
  const report = event.target.closest('[data-observation]'); if (report) { const r = reports.find(r => r.id === report.dataset.observation); map.setView([r.lat, r.lng], 17); $('.map-card').scrollIntoView({ behavior: scrollBehavior(), block: 'center' }); return; }
  const review = event.target.closest('[data-review]'); if (review) return reviewReport(review.dataset.review, review.dataset.status);
  if (event.target.closest('.close-dialog')) event.target.closest('dialog').close();
});
$('#search-form').addEventListener('submit', searchPlaces);
$('#find-route').addEventListener('click', () => { navigate('routes'); loadRoutes(); });
$('#cancel-pick').addEventListener('click', clearPick);
document.addEventListener('keydown', event => { if (event.key === 'Escape' && pick) clearPick(); });
$('#fit-route').addEventListener('click', () => { if (routeData) map.fitBounds(L.geoJSON(routeData.routes[selectedRoute].geometry).getBounds(), { padding: [40, 55], maxZoom: 16 }); else if (start && end) map.fitBounds([[start.lat, start.lng], [end.lat, end.lng]], { padding: [40, 55], maxZoom: 16 }); else map.setView([city.lat, city.lng], 13); });
$('#load-hospitals').addEventListener('click', loadHospitals);
$('#weather-here').addEventListener('click', () => loadWeather(map.getCenter()));
$('#refresh').addEventListener('click', async () => { $('#refresh').disabled = true; await Promise.allSettled([loadWeather(map.getCenter()), loadReports()]); if (routeData) await loadRoutes(false); $('#refresh').disabled = false; });
$('#radar-toggle').addEventListener('click', toggleRadar);
$('#swap-points').addEventListener('click', () => { if (!start || !end) return toast('Choose both locations before swapping.'); [start, end] = [end, start]; clearRoute(); renderEndpoints(); });
$('#my-location').addEventListener('click', () => { if (!navigator.geolocation) return toast('Location is unavailable in this browser. Choose a point on the map.'); navigator.geolocation.getCurrentPosition(p => { const point = { lat: p.coords.latitude, lng: p.coords.longitude }; setEndpoint('start', point, 'Your device location'); map.setView([point.lat, point.lng], 14); loadWeather(point); }, () => toast('Location was not provided. Choose a starting point on the map instead.'), { timeout: 10000, maximumAge: 60000 }); });
$('#city-select').addEventListener('change', e => {
  if (!cities[e.target.value]) return;
  city = cities[e.target.value]; weatherRequest++; searchRequest++; placesRequest++; weather = null; places = []; searchResults = []; start = { ...city, name: `${city.name} centre · selected point` }; end = null; clearPick(); clearRoute(); renderEndpoints(); placesLayer.clearLayers(); $('#search-results').innerHTML = ''; $('#search-query').value = ''; $('#hospital-list').innerHTML = '<p class="helper">Search this map area to load hospital locations.</p>'; $('#city-label').textContent = `${city.name}, ${city.country}`; map.setView([city.lat, city.lng], 13); loadWeather(city); renderReports();
});
$('#report-form').addEventListener('submit', async event => {
  event.preventDefault(); const button = event.target.querySelector('[type="submit"]'); button.disabled = true;
  try { const form = new FormData(event.target), data = { ...reportPoint, category: form.get('category'), severity: form.get('severity'), note: form.get('note'), observed: form.get('observed') === 'on' }; await request('/api/reports', 'POST', data); await loadReports(); $('#report-dialog').close(); event.target.reset(); toast('Observation saved locally. It is awaiting review.'); }
  catch (e) { $('#report-error').textContent = e.message; }
  finally { button.disabled = false; }
});
for (const id of ['sources-open', 'source-details']) $('#' + id).addEventListener('click', () => $('#sources-dialog').showModal());
if (setupMap()) {
  loadWeather(city); loadReports();
  let reportSignature = '';
  setInterval(async () => {
    await loadReports();
    const signature = reports.filter(r => r.status === 'verified' && recent(r)).map(r => r.id).sort().join(',');
    if (signature !== reportSignature && routeData) await loadRoutes(false);
    reportSignature = signature;
  }, 60000);
}
