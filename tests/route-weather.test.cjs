const { test } = require('node:test');
const assert = require('node:assert/strict');
const { sampleRoute, summarizePoint, summarizeRoute } = require('../route-weather.cjs');
const now = Date.parse('2026-12-04T09:20:00Z'), first = Date.parse('2026-12-04T10:00:00Z') / 1000;
const forecast = values => ({ latitude: 25, longitude: 55, current: { time: now / 1000 }, hourly: { time: [first - 3600, first, first + 3600, first + 7200], precipitation: [99, ...values], precipitation_probability: [100, 20, 30, 40] } });
test('route sampling follows distance despite uneven geometry vertices', () => {
  const points = sampleRoute([[55, 25], [55.0001, 25], [55.04, 25]]);
  assert.equal(points.length, 5); assert.equal(points[2].lng, 55.02);
  assert.deepEqual(points[0], { lat: 25, lng: 55 }); assert.deepEqual(points[4], { lat: 25, lng: 55.04 });
});
test('zero forecast is complete evidence; missing or stale values are unknown', () => {
  const dry = summarizePoint(forecast([0, 0, 0]), { lat: 25, lng: 55 }, now);
  assert.equal(dry.totalMm, 0); assert.equal(dry.complete, true);
  const missing = summarizePoint(forecast([0, null, 0]), {}, now);
  assert.equal(missing.totalMm, null); assert.equal(missing.complete, false);
  const stale = forecast([0, 0, 0]); stale.current.time -= 7200;
  assert.equal(summarizePoint(stale, {}, now).complete, false);
});
test('three-hour evidence excludes past periods and never adds different places together', () => {
  const wet = summarizePoint(forecast([1, 2, 3]), {}, now), dry = summarizePoint(forecast([0, 0, 0]), {}, now);
  assert.equal(wet.totalMm, 6); assert.equal(wet.peakMm, 3);
  assert.equal(summarizeRoute([wet, wet, dry, dry, dry]).maxTotalMm, 6);
  assert.equal(summarizeRoute([wet, dry]).maxTotalMm, null);
});
