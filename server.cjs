const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { validPoint, distance, activeReports, conflicts } = require('./geo.cjs');
const { sampleRoute, summarizePoint, summarizeRoute } = require('./route-weather.cjs');
const DATA_DIR = process.env.JAL_DATA_DIR || path.join(__dirname, '.local');
const DATA_FILE = path.join(DATA_DIR, 'live-state.json');
let state = { reports: [] };
try { const saved = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); if (Array.isArray(saved.reports)) state = saved; } catch {}
function persist(next) { fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(DATA_FILE + '.tmp', JSON.stringify(next, null, 2)); fs.renameSync(DATA_FILE + '.tmp', DATA_FILE); state = next; }
const cache = new Map(), pending = new Map();
async function remote(url, ttl = 300000, options = {}) {
  const key = url + (options.body || ''), hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttl) return hit.data;
  if (pending.has(key)) return pending.get(key);
  const job = (async () => {
    let response;
    try { response = await fetch(url, { ...options, headers: { 'User-Agent': 'JalRakshak/0.5 (local educational flood-awareness project)', ...options.headers }, signal: AbortSignal.timeout(20000) }); }
    catch { throw Object.assign(new Error('The data provider could not be reached. Check your internet connection and try again.'), { status: 502 }); }
    if (!response.ok) throw Object.assign(new Error(`The data provider returned HTTP ${response.status}. Please try again later.`), { status: 502 });
    const data = await response.json(); if (cache.size > 200) cache.delete(cache.keys().next().value); cache.set(key, { at: Date.now(), data }); return data;
  })();
  pending.set(key, job); try { return await job; } finally { pending.delete(key); }
}
function json(res, status, payload) { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(payload)); }
function fail(message, status = 400) { throw Object.assign(new Error(message), { status }); }
function point(params) { const p = { lat: Number(params.get('lat')), lng: Number(params.get('lng')) }; if (!params.has('lat') || !params.has('lng') || !validPoint(p)) fail('Choose a valid map location.'); return p; }
async function body(req) { let text = ''; for await (const c of req) { text += c; if (Buffer.byteLength(text) > 16000) fail('Request is too large.', 413); } try { return JSON.parse(text || '{}'); } catch { fail('Invalid JSON.'); } }
const sources = { weather: 'https://open-meteo.com/en/docs', routes: 'https://project-osrm.org/', search: 'https://photon.komoot.io/', places: 'https://www.openstreetmap.org/copyright', radar: 'https://www.rainviewer.com/' };
function normalizeOrigin(value) { return String(value || '').trim().replace(/\/+$/, ''); }
function getAllowedOrigins(req) {
  const configured = (process.env.PUBLIC_ORIGIN || '').split(',').map(normalizeOrigin).filter(Boolean);
  const protoHeader = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const sameOrigin = req.headers.host ? `${protoHeader === 'https' ? 'https' : 'http'}://${req.headers.host}` : '';
  if (configured.length) return new Set(sameOrigin ? [...configured, sameOrigin] : configured);
  return new Set(sameOrigin ? [sameOrigin] : []);
}
let searchAfter = 0;
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost'), q = url.searchParams;
    if (url.pathname.startsWith('/api/')) {
      const origin = normalizeOrigin(req.headers.origin);
      const allowedOrigins = getAllowedOrigins(req);
      if (origin && !allowedOrigins.has(origin)) return json(res, 403, { error: 'Use the JalRakshak app to make changes.' });
      if (origin) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
      }
      if (req.method === 'OPTIONS') {
        res.writeHead(204, {
          'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type',
          'Access-Control-Max-Age': '86400',
        });
        return res.end();
      }
      const riskRead = req.method === 'GET' && (['/api/risk/health', '/api/risk/config'].includes(url.pathname) || /^\/api\/segments(?:\/[a-zA-Z0-9-]+)?$/.test(url.pathname));
      const riskWrite = (req.method === 'POST' && url.pathname === '/api/risk/routes') || (req.method === 'PATCH' && /^\/api\/risk\/segments\/[a-zA-Z0-9-]+\/status$/.test(url.pathname));
      if (riskRead || riskWrite) {
        const upstreamPath = url.pathname === '/api/risk/health' ? '/api/health' : url.pathname === '/api/risk/config' ? '/api/routing-config' : url.pathname.replace('/api/risk/', '/api/');
        try {
          const payload = riskWrite ? await body(req) : undefined;
          const response = await fetch((process.env.RISK_API_URL || 'http://127.0.0.1:8000') + upstreamPath + url.search, { method: req.method, headers: riskWrite ? { 'Content-Type': 'application/json' } : undefined, body: riskWrite ? JSON.stringify(payload) : undefined, signal: AbortSignal.timeout(8000) });
          return json(res, response.status, await response.json());
        } catch (error) {
          if (error.status) throw error;
          return json(res, 503, { error: 'The road-risk backend is unavailable. Start both services with npm start, then retry. No risk scores are being substituted.' });
        }
      }
      if (req.method === 'GET' && url.pathname === '/api/health') return json(res, 200, { status: 'ok', mode: 'real-data', version: '0.5.0', sources });
      if (req.method === 'GET' && url.pathname === '/api/state') return json(res, 200, state);
      if (req.method === 'GET' && url.pathname === '/api/weather') {
        const p = point(q), request = new URL('https://api.open-meteo.com/v1/forecast');
        request.search = new URLSearchParams({ latitude: p.lat.toFixed(4), longitude: p.lng.toFixed(4), current: 'temperature_2m,precipitation,weather_code,wind_speed_10m', hourly: 'precipitation,precipitation_probability,temperature_2m', forecast_days: '2', timeformat: 'unixtime', timezone: 'auto' });
        const data = await remote(request.href); if (!data.current || !data.hourly) fail('Weather response is incomplete.', 502);
        return json(res, 200, { ...data, source: sources.weather, fetchedAt: new Date(cache.get(request.href).at).toISOString(), requested: p, description: 'Gridded weather model estimates. Not a street flood forecast.' });
      }
      if (req.method === 'GET' && url.pathname === '/api/search') {
        const query = (q.get('q') || '').trim(); if (query.length < 3 || query.length > 160) fail('Enter a place name between 3 and 160 characters.');
        if (Date.now() < searchAfter) fail('Please wait a second before searching again.', 429); searchAfter = Date.now() + 1100;
        const p = point(q), request = new URL(process.env.PHOTON_URL || 'https://photon.komoot.io/api/');
        request.search = new URLSearchParams({ q: query, limit: '5', lang: 'en', lat: p.lat, lon: p.lng });
        const data = await remote(request.href, 3600000); return json(res, 200, { features: data.features || [], source: sources.search });
      }
      if (req.method === 'GET' && url.pathname === '/api/places') {
        const p = point(q), dy = 6000 / 111195, dx = dy / Math.cos(p.lat * Math.PI / 180);
        const request = new URL(process.env.PHOTON_URL || 'https://photon.komoot.io/api/');
        request.search = new URLSearchParams({ q: 'hospital', lat: p.lat, lon: p.lng, limit: '20', lang: 'en', osm_tag: 'amenity:hospital', bbox: [Math.max(-180, p.lng - dx), Math.max(-85, p.lat - dy), Math.min(180, p.lng + dx), Math.min(85, p.lat + dy)].join(',') });
        const data = await remote(request.href, 1800000), types = { N: 'node', W: 'way', R: 'relation' };
        const places = (data.features || []).filter(f => f.properties?.osm_key === 'amenity' && f.properties?.osm_value === 'hospital' && types[f.properties.osm_type]).map(f => {
          const e = f.properties, id = `${types[e.osm_type]}/${e.osm_id}`;
          return { id, name: e.name || 'Hospital (name not mapped)', lat: f.geometry?.coordinates?.[1], lng: f.geometry?.coordinates?.[0], emergency: 'unknown', source: `https://www.openstreetmap.org/${id}` };
        }).filter(p2 => validPoint(p2) && distance(p, p2) <= 6000).sort((a, b) => distance(p, a) - distance(p, b));
        return json(res, 200, { places, source: sources.search, fetchedAt: new Date(cache.get(request.href).at).toISOString(), radius: 6000, notice: 'OpenStreetMap search results via Photon. Results may be incomplete; availability is not verified.' });
      }
      if (req.method === 'GET' && url.pathname === '/api/radar') { const data = await remote('https://api.rainviewer.com/public/weather-maps.json'); return json(res, 200, { host: data.host, frames: data.radar?.past || [], source: sources.radar }); }
      const input = await body(req);
      if (req.method === 'POST' && url.pathname === '/api/route-weather') {
        if (!Array.isArray(input.routes) || !input.routes.length || input.routes.length > 4 || input.routes.some(r => !Number.isInteger(r.id) || !Array.isArray(r.points) || r.points.length !== 5 || !r.points.every(validPoint))) fail('Provide up to four routes with five valid sample points each.');
        const points = input.routes.flatMap(r => r.points), request = new URL(process.env.WEATHER_URL || 'https://api.open-meteo.com/v1/forecast');
        request.search = new URLSearchParams({ latitude: points.map(p => p.lat.toFixed(4)).join(','), longitude: points.map(p => p.lng.toFixed(4)).join(','), current: 'precipitation', hourly: 'precipitation,precipitation_probability', forecast_days: '2', timezone: 'UTC', timeformat: 'unixtime' });
        const response = await remote(request.href), data = Array.isArray(response) ? response : [response];
        if (data.length !== points.length) fail('The weather provider returned incomplete route coverage.', 502);
        const now = Date.now(), samples = data.map((d, i) => summarizePoint(d, points[i], now));
        return json(res, 200, { routes: input.routes.map((r, i) => ({ id: r.id, ...summarizeRoute(samples.slice(i * 5, i * 5 + 5)) })), fetchedAt: new Date(cache.get(request.href).at).toISOString(), source: sources.weather, periodStart: samples[0].periods[0].end - 3600, periodEnd: samples[0].periods[2].end, notice: 'Maximum precipitation total across five sampled points per route over three hourly periods, including the current hour. Not a flood prediction, journey-specific exposure or continuous road coverage.' });
      }
      if (req.method === 'POST' && url.pathname === '/api/routes') {
        if (!input.start || !input.end) fail('Choose a start and destination on the map.');
        if (!validPoint(input.start) || !validPoint(input.end)) fail('A route point has invalid coordinates. Refresh the page and select it again.');
        const direct = distance(input.start, input.end); if (direct < 30) fail('Choose two different road locations, at least 30 metres apart.'); if (direct > 100000) fail('Keep the route within 100 km for this local application.');
        const coords = [input.start, input.end].map(p => `${p.lng.toFixed(6)},${p.lat.toFixed(6)}`).join(';'), base = process.env.OSRM_URL || 'https://router.project-osrm.org';
        const routeUrl = `${base}/route/v1/driving/${coords}?overview=full&geometries=geojson&steps=true&alternatives=3&radiuses=500;500`;
        const data = await remote(routeUrl, 120000);
        if (data.code !== 'Ok' || !data.routes?.length) fail('No driving route was returned. Pick points closer to a road.', 422);
        const active = activeReports(state.reports);
        const routes = data.routes.slice(0, 4).map((r, id) => ({ id, distance: r.distance, duration: r.duration, geometry: r.geometry, weatherPoints: sampleRoute(r.geometry.coordinates), conflicts: conflicts(r.geometry.coordinates, active), steps: r.legs.flatMap(l => l.steps).map(s => ({ name: s.name, distance: s.distance, duration: s.duration, type: s.maneuver.type, modifier: s.maneuver.modifier || '', exit: s.maneuver.exit || null })) }));
        routes.sort((a, b) => a.conflicts.length - b.conflicts.length || a.duration - b.duration);
        return json(res, 200, { routes, waypoints: data.waypoints.map(w => ({ location: w.location, name: w.name, distance: w.distance })), source: sources.routes, fetchedAt: new Date(cache.get(routeUrl).at).toISOString(), activeReportsChecked: active.length, notice: 'Driving routes from OpenStreetMap. No live traffic or verified flood-safety feed. Report checks cover only locally reviewed observations less than six hours old.' });
      }
      if (req.method === 'POST' && url.pathname === '/api/reports') {
        if (!validPoint(input) || !['Waterlogging', 'Blocked drain', 'Road obstruction'].includes(input.category) || !['moderate', 'high'].includes(input.severity)) fail('Select a location, incident category and severity.');
        if (typeof input.note !== 'string' || input.note.length < 5 || input.note.length > 500 || input.observed !== true) fail('Describe what you personally observed and confirm the observation.');
        if (state.reports.length >= 500) fail('Local report limit reached.', 409);
        const report = { id: crypto.randomUUID(), lat: input.lat, lng: input.lng, category: input.category, severity: input.severity, note: input.note, radius: input.severity === 'high' ? 100 : 50, status: 'pending', createdAt: new Date().toISOString() };
        persist({ reports: [report, ...state.reports] }); return json(res, 201, report);
      }
      if (req.method === 'PATCH' && url.pathname.startsWith('/api/reports/')) {
        const id = url.pathname.split('/').pop(); if (!state.reports.some(r => r.id === id)) fail('Report not found.', 404);
        if (!['verified', 'rejected', 'resolved'].includes(input.status)) fail('Invalid report status.');
        persist({ reports: state.reports.map(r => r.id === id ? { ...r, status: input.status, reviewedAt: new Date().toISOString() } : r) }); return json(res, 200, state);
      }
      return json(res, 404, { error: 'Endpoint not found.' });
    }
    if (!['GET', 'HEAD'].includes(req.method)) return json(res, 405, { error: 'Method not allowed.' });
    const frontend = path.join(__dirname, 'frontend', 'dist');
    const builtAsset = ['/', '/index.html'].includes(url.pathname) ? 'index.html' : /^\/(assets|brand)\/[a-zA-Z0-9_.-]+\.(js|css|svg|woff2?|png)$/.test(url.pathname) ? url.pathname.slice(1) : null;
    if (builtAsset && fs.existsSync(path.join(frontend, builtAsset))) {
      const file = path.join(frontend, builtAsset), types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.png': 'image/png' };
      res.writeHead(200, { 'Content-Type': types[path.extname(file)], 'Cache-Control': builtAsset.startsWith('assets/') ? 'public, max-age=31536000, immutable' : 'no-cache', 'X-Content-Type-Options': 'nosniff' });
      return res.end(req.method === 'HEAD' ? undefined : fs.readFileSync(file));
    }
    const assets = { '/': 'index.html', '/index.html': 'index.html', '/styles.css': 'styles.css', '/live.css': 'live.css', '/live.js': 'live.js', '/favicon.svg': 'favicon.svg', '/vendor/leaflet.js': 'node_modules/leaflet/dist/leaflet.js', '/vendor/leaflet.css': 'node_modules/leaflet/dist/leaflet.css' };
    assets['/experience.css'] = 'experience.css'; assets['/experience.js'] = 'experience.js';
    assets['/map-coordinates.js'] = 'map-coordinates.js';
    assets['/classic'] = 'index.html';
    const name = assets[url.pathname]; if (!name) return json(res, 404, { error: 'File not found.' });
    const data = fs.readFileSync(path.join(__dirname, name)), type = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' }[path.extname(name)];
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': url.pathname.startsWith('/vendor') ? 'public, max-age=86400' : 'no-cache', 'X-Content-Type-Options': 'nosniff' }); res.end(req.method === 'HEAD' ? undefined : data);
  } catch (e) { console.error(e.message); json(res, e.status || 500, { error: e.status ? e.message : 'The local server could not complete this request.' }); }
});
server.listen(Number(process.env.PORT || 3000), process.env.WEB_HOST || '127.0.0.1', () => console.log(`\nJalRakshak local workspace\nhttp://localhost:${server.address().port}\nRisk scenarios use bundled data; live providers require internet. Reports stay in .local/live-state.json\n`));
server.on('error', e => { console.error(e.message); process.exitCode = 1; });
