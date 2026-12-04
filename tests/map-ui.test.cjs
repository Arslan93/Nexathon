const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { normalizePoint } = require('../map-coordinates.js');
const { distance, validPoint } = require('../geo.cjs');

test('world copies resolve to the same real coordinates, including the reported Malaysia points', () => {
  for (const [lat, lng, expected] of [[2.80693, 1541.90163, 101.90163], [3.13192, 1541.38115, 101.38115], [3, -1338.61885, 101.38115]]) {
    const point = normalizePoint({ lat, lng });
    assert.ok(validPoint(point));
    assert.ok(Math.abs(point.lng - expected) < 1e-9);
    assert.equal(point.lat, lat);
  }
  for (const lng of [-179.99, -73.9, 0, 101.9, 179.99]) {
    for (const copies of [-8, -1, 0, 1, 8]) assert.ok(Math.abs(normalizePoint({ lat: 3, lng: lng + copies * 360 }).lng - lng) < 1e-9);
  }
  assert.equal(normalizePoint({ lat: 0, lng: 180 }).lng, -180);
  for (const point of [null, { lat: '3', lng: 101 }, { lat: NaN, lng: 101 }, { lat: 86, lng: 101 }, { lat: 3, lng: Infinity }]) assert.equal(normalizePoint(point), null);
});

// Run the actual browser script against a small DOM/map boundary. The fixtures
// below never reach the running app or any public provider.
function workspace() {
  const elements = new Map(), timers = new Map(); let timerId = 0;
  const element = selector => {
    if (!elements.has(selector)) elements.set(selector, { textContent: '', innerHTML: '', value: '', hidden: false, classList: { add() {}, remove() {}, contains() { return false; } }, addEventListener() {}, setAttribute() {}, showModal() { this.open = true; } });
    return elements.get(selector);
  };
  const context = vm.createContext({
    document: { querySelector: element, querySelectorAll: () => [], addEventListener() {}, body: element('body') },
    window: {}, JalCoordinates: { normalizePoint },
    setTimeout: callback => { timers.set(++timerId, callback); return timerId; },
    clearTimeout: id => timers.delete(id),
    AbortSignal, Intl, URLSearchParams,
    centre: { lat: 25.2048, lng: 55.2708 }, zoom: 13, distance,
    requests: [],
  });
  const run = script => vm.runInContext(script, context);
  run(fs.readFileSync(path.join(__dirname, '../live.js'), 'utf8'));
  run(`
    map = { getCenter: () => centre, getZoom: () => zoom, distance, closePopup() {} };
    endpoints = routeLayer = { clearLayers() {} };
    L = { divIcon: value => value, marker: () => ({ addTo() { return this; }, on() { return this; } }), popup: () => ({ setLatLng() { return this; }, setContent(html) { popupHtml = html; return this; }, openOn() {} }) };
  `);
  const pending = [];
  context.stubRequest = url => { context.requests.push(url); return new Promise(resolve => pending.push(resolve)); };
  run('request = stubRequest');
  return { context, run, element, timers, pending };
}

test('map selection, marker updates, report locations and location queries normalize world copies', () => {
  const app = workspace();
  app.run(`setEndpoint('start', {lat: 2.80693, lng: 1541.90163}); setEndpoint('end', {lat: 3.13192, lng: 1541.38115});`);
  assert.match(app.element('#start-name').textContent, /2\.80693, 101\.90163/);
  assert.match(app.element('#end-name').textContent, /3\.13192, 101\.38115/);
  assert.ok(validPoint(app.run('start')) && validPoint(app.run('end')));
  app.run('openReport({lat: 3.13192, lng: -1338.61885})');
  assert.ok(validPoint(app.run('reportPoint')));
  assert.match(app.element('#report-location').textContent, /101\.38115/);
  app.run('inspectPoint({lat: 3.13192, lng: 1541.38115})');
  assert.doesNotMatch(app.context.popupHtml, /1541/);
  const query = new URLSearchParams(app.run('params({lat: 3.13192, lng: 1541.38115})'));
  assert.ok(Math.abs(Number(query.get('lng')) - 101.38115) < 0.0001);
});

function forecast(point, timezone) {
  const now = Math.floor(Date.now() / 1000);
  return { requested: point, timezone, fetchedAt: new Date().toISOString(), current: { time: now, temperature_2m: 25, weather_code: 0 }, hourly: { time: [now], precipitation: [0], precipitation_probability: [0] } };
}

test('moving to Malaysia clears Dubai weather immediately and ignores a late Dubai response', async () => {
  const app = workspace();
  const oldLoad = app.run('loadWeather(centre)');
  app.context.centre = { lat: 3.13192, lng: 1541.38115 };
  app.run('queueMapWeather()');
  assert.equal(app.element('#temperature').textContent, '—');
  assert.equal(app.element('#city-select').value, 'map');
  assert.match(app.element('#city-label').textContent, /101\.38115/);
  app.pending.shift()(forecast({ lat: 25.2048, lng: 55.2708 }, 'Asia/Dubai'));
  await oldLoad;
  assert.equal(app.run('weather'), null);
  assert.doesNotMatch(app.element('#forecast-description').textContent, /Dubai/);
  assert.equal(app.timers.size, 1);
  const newLoad = [...app.timers.values()][0]();
  const query = new URL(app.context.requests.at(-1), 'http://localhost').searchParams;
  assert.ok(Math.abs(Number(query.get('lng')) - 101.38115) < 0.0001);
  app.pending.shift()(forecast({ lat: 3.1319, lng: 101.3811 }, 'Asia/Kuala_Lumpur'));
  await newLoad;
  assert.match(app.element('#forecast-description').textContent, /101\.38110.*Asia\/Kuala_Lumpur/);
  app.context.zoom = 3;
  app.run('queueMapWeather()');
  assert.equal(app.run('weather'), null);
  assert.match(app.element('#forecast-description').textContent, /Zoom in/);
  assert.equal(app.timers.size, 0);
});
