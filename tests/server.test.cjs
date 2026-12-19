const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

test('real-data API: report persistence, route conflicts, provider errors and static isolation', async t => {
  // Provider fixtures exist only in this isolated automated test; never in the app.
  let failProvider = false;
  const provider = http.createServer((req, res) => {
    res.setHeader('Content-Type', 'application/json');
    if (failProvider) { res.statusCode = 503; return res.end('{}'); }
    if (req.url.startsWith('/forecast')) {
      const query = new URL(req.url, 'http://localhost').searchParams, lats = query.get('latitude').split(','), lngs = query.get('longitude').split(',');
      const now = Math.floor(Date.now() / 1000), first = (Math.floor(now / 3600) + 1) * 3600;
      return res.end(JSON.stringify(lats.map((lat, i) => ({ latitude: +lat, longitude: +lngs[i], current: { time: now }, hourly: { time: [first, first + 3600, first + 7200], precipitation: i < 5 ? [0, 0, 0] : [1, 2, 3], precipitation_probability: [0, 0, 0] } }))));
    }
    const route = (coords, duration) => ({ distance: 1000, duration, geometry: { type: 'LineString', coordinates: coords }, legs: [{ steps: [{ name: 'Test road', distance: 1000, duration, maneuver: { type: 'depart' } }] }] });
    res.end(JSON.stringify({ code: 'Ok', routes: [route([[55, 25], [55.01, 25]], 120), route([[55, 25], [55.005, 25.01], [55.01, 25]], 240)], waypoints: [{ location: [55, 25], name: 'A', distance: 0 }, { location: [55.01, 25], name: 'B', distance: 0 }] }));
  });
  await new Promise(resolve => provider.listen(0, '127.0.0.1', resolve));
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jalrakshak-test-'));
  const child = spawn(process.execPath, ['server.cjs'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT: '0', PUBLIC_ORIGIN: 'https://jalrakshak.example/, https://preview.jalrakshak.example', JAL_DATA_DIR: dataDir, OSRM_URL: `http://127.0.0.1:${provider.address().port}`, WEATHER_URL: `http://127.0.0.1:${provider.address().port}/forecast` } });
  t.after(async () => { child.kill(); provider.closeAllConnections(); await new Promise(resolve => provider.close(resolve)); fs.rmSync(dataDir, { recursive: true, force: true }); });
  const url = await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Server did not start')), 5000);
    child.stdout.on('data', data => { const match = String(data).match(/http:\/\/localhost:(\d+)/); if (match) { clearTimeout(timeout); resolve(match[0]); } });
    child.on('error', reject);
    child.on('exit', code => { clearTimeout(timeout); if (code) reject(new Error('Server exited: ' + code)); });
  });
  const call = (endpoint, method = 'GET', body) => fetch(url + endpoint, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  assert.equal((await (await call('/api/health')).json()).mode, 'real-data');
  const allowedHealth = await fetch(url + '/api/health', { headers: { Origin: 'https://jalrakshak.example' } });
  assert.equal(allowedHealth.status, 200);
  assert.equal(allowedHealth.headers.get('access-control-allow-origin'), 'https://jalrakshak.example');
  const preflight = await fetch(url + '/api/reports', { method: 'OPTIONS', headers: { Origin: 'https://preview.jalrakshak.example', 'Access-Control-Request-Method': 'POST' } });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), 'https://preview.jalrakshak.example');
  assert.match(preflight.headers.get('access-control-allow-methods'), /PATCH/);
  assert.equal((await fetch(url + '/api/reports', { method: 'OPTIONS', headers: { Origin: 'https://unrelated.example' } })).status, 403);
  assert.deepEqual(await (await call('/api/state')).json(), { reports: [] });
  for (const file of ['/server.cjs', '/.local/live-state.json', '/app.js', '/engine.js']) assert.equal((await call(file)).status, 404);
  assert.equal((await call('/vendor/leaflet.js')).status, 200);
  for (const asset of ['/map-coordinates.js', '/experience.js', '/experience.css']) assert.equal((await call(asset)).status, 200);
  assert.equal((await call('/classic')).status, 200);
  // Serve the compiled interface without exposing frontend source files.
  if (fs.existsSync(path.join(__dirname, '../frontend/dist/index.html'))) {
    const page = await call('/');
    assert.match(page.headers.get('content-type'), /text\/html/);
    const html = await page.text();
    assert.match(html, /id="root"/);
    const script = html.match(/src="(\/assets\/[^\"]+\.js)"/)[1];
    const asset = await call(script);
    assert.equal(asset.status, 200);
    assert.match(asset.headers.get('content-type'), /javascript/);
    assert.match(asset.headers.get('cache-control'), /immutable/);
    assert.equal((await call('/brand/icon.svg')).status, 200);
    for (const privatePath of ['/frontend/src/App.tsx', '/assets/server.cjs', '/assets/missing.js']) {
      assert.equal((await call(privatePath)).status, 404);
    }
  }
  const invalidRoute = await call('/api/routes', 'POST', { start: { lat: 2.80693, lng: 1541.90163 }, end: { lat: 3.13192, lng: 1541.38115 } });
  assert.equal(invalidRoute.status, 400);
  assert.match((await invalidRoute.json()).error, /invalid coordinates/);
  const input = { lat: 25, lng: 55.005, category: 'Waterlogging', severity: 'high', note: 'Isolated test fixture', observed: true };
  assert.equal((await call('/api/reports', 'POST', { ...input, observed: false })).status, 400);
  assert.equal((await call('/api/routes', 'POST', { start: input, end: input })).status, 400);
  const blocked = await fetch(url + '/api/reports', { method: 'POST', headers: { Origin: 'https://unrelated.example', 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
  assert.equal(blocked.status, 403);
  const created = await call('/api/reports', 'POST', input); assert.equal(created.status, 201); const report = await created.json();
  assert.equal(report.status, 'pending');
  const endpoints = { start: { lat: 25, lng: 55 }, end: { lat: 25, lng: 55.01 } };
  let routes = await (await call('/api/routes', 'POST', endpoints)).json();
  assert.equal(routes.routes[0].duration, 120); assert.equal(routes.activeReportsChecked, 0);
  const weatherInput = { routes: routes.routes.map(r => ({ id: r.id, points: r.weatherPoints })) };
  const evidence = await (await call('/api/route-weather', 'POST', weatherInput)).json();
  assert.equal(evidence.routes[0].complete, true); assert.equal(evidence.routes[0].maxTotalMm, 0);
  assert.equal(evidence.routes[1].maxTotalMm, 6); assert.equal(evidence.routes[1].availableSamples, 5);
  assert.equal((await call('/api/route-weather', 'POST', { routes: [{ id: 0, points: [] }] })).status, 400);
  await call('/api/reports/' + report.id, 'PATCH', { status: 'verified' });
  routes = await (await call('/api/routes', 'POST', endpoints)).json();
  assert.equal(routes.routes[0].duration, 240); assert.deepEqual(routes.routes[1].conflicts, [report.id]);
  assert.equal(routes.activeReportsChecked, 1);
  const saved = JSON.parse(fs.readFileSync(path.join(dataDir, 'live-state.json'), 'utf8')); assert.equal(saved.reports[0].status, 'verified');
  assert.equal((await call('/api/reports/' + report.id, 'PATCH', { status: 'invalid' })).status, 400);
  await call('/api/reports/' + report.id, 'PATCH', { status: 'resolved' });
  routes = await (await call('/api/routes', 'POST', endpoints)).json(); assert.equal(routes.routes[0].duration, 120);
  failProvider = true;
  const failed = await call('/api/routes', 'POST', { ...endpoints, end: { lat: 25, lng: 55.02 } });
  assert.equal(failed.status, 502); assert.match((await failed.json()).error, /503/);
});
