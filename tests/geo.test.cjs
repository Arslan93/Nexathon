const { test } = require('node:test');
const assert = require('node:assert/strict');
const { validPoint, segmentDistance, activeReports, conflicts } = require('../geo.cjs');

test('route conflict detection checks the segment between vertices and the report radius', () => {
  const road = [[55, 25], [55.01, 25]], p = { lat: 25, lng: 55.005 };
  assert.ok(segmentDistance(p, ...road) < 0.01);
  assert.deepEqual(conflicts(road, [{ ...p, id: 'midpoint', radius: 50 }, { lat: 25.001, lng: 55.005, id: 'off-road', radius: 50 }]), ['midpoint']);
  assert.ok(Number.isFinite(segmentDistance(p, road[0], road[0])));
});

test('only locally reviewed observations within six hours influence routes', () => {
  const now = Date.parse('2026-12-04T12:00:00Z');
  const report = (id, status, age) => ({ id, status, createdAt: new Date(now - age).toISOString() });
  const reports = [report('active', 'verified', 1000), report('pending', 'pending', 1000), report('resolved', 'resolved', 1000), report('old', 'verified', 21600000), report('future', 'verified', -1000)];
  assert.deepEqual(activeReports(reports, now).map(r => r.id), ['active']);
});

test('coordinates must be finite numbers within the supported map bounds', () => {
  assert.equal(validPoint({ lat: 25, lng: 55 }), true);
  for (const p of [{ lat: '25', lng: 55 }, { lat: NaN, lng: 55 }, { lat: 86, lng: 55 }, { lat: 25, lng: 181 }]) assert.equal(validPoint(p), false);
});
