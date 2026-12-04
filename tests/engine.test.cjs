const { test } = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
test('risk increases with rain and forecast horizon', () => {
  for (const r of E.roads) {
    const low = E.risk(r, { rainfall: 15, horizon: 0 }).score;
    const high = E.risk(r, { rainfall: 72, horizon: 60 }).score;
    assert.ok(high >= low); assert.ok(high <= 100);
  }
});
test('only verified reports influence risk', () => {
  const road = E.roads[30], base = { rainfall: 36, horizon: 30 };
  const report = { roadId: road.id, category: 'Blocked drain', severity: 'high' };
  const baseline = E.risk(road, base).score;
  assert.equal(E.risk(road, { ...base, reports: [{ ...report, status: 'pending' }] }).score, baseline);
  assert.ok(E.risk(road, { ...base, reports: [{ ...report, status: 'verified' }] }).score > baseline);
});
test('guided heavy-rain route exists and avoids high, severe and closed roads', () => {
  const state = { rainfall: 72, horizon: 60 };
  const route = E.findRoute(38, 5, state);
  assert.ok(route);
  assert.ok(route.roads.every(r => ['low', 'moderate'].includes(E.risk(r, state).level)));
  const closed = route.roads[Math.floor(route.roads.length / 2)].id;
  const updated = E.findRoute(38, 5, { ...state, closures: { [closed]: true } });
  assert.ok(updated); assert.ok(!updated.roads.some(r => r.id === closed));
  assert.notDeepEqual(route.nodes, updated.nodes);
});
test('returns no route when the start is surrounded by high risk', () => {
  assert.equal(E.findRoute(31, 5, { rainfall: 100, horizon: 90 }), null);
});
test('all closed roads make a route unavailable; same start and end is handled', () => {
  const state = { rainfall: 15, horizon: 0, closures: Object.fromEntries(E.roads.map(r => [r.id, true])) };
  assert.equal(E.findRoute(38, 5, state), null);
  assert.equal(E.findRoute(5, 5, state).length, 0);
});
