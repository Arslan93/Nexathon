/* Shared deterministic demo model. All geometry and rainfall are illustrative. */
(function (root) {
  'use strict';
  const nodes = [], roads = [];
  const x = [85, 220, 355, 490, 625, 760, 895];
  const y = [90, 205, 320, 435, 550, 665];
  for (let row = 0; row < 6; row++) for (let col = 0; col < 7; col++) {
    nodes.push({ id: row * 7 + col, x: x[col] + (row % 2 ? 12 : 0), y: y[row] + (col % 2 ? 12 : 0) });
  }
  function add(a, b, name) {
    const p = nodes[a], q = nodes[b];
    const cx = (p.x + q.x) / 2, cy = (p.y + q.y) / 2;
    const exposure = Math.max(0.06, 1 - Math.hypot((cx - 510) / 510, (cy - 440) / 440));
    roads.push({ id: `R${String(roads.length + 1).padStart(2, '0')}`, a, b, name,
      length: Math.round(Math.hypot(p.x - q.x, p.y - q.y) * 3.1), exposure,
      drainage: Math.round(exposure * 80), history: Math.round(exposure * 65) });
  }
  const streetNames = ['MR 10 Road', 'Scheme 54 Avenue', 'Vijay Nagar Main Road', 'Service Road', 'LIG Link Road', 'Ring Road'];
  for (let row = 0; row < 6; row++) for (let col = 0; col < 7; col++) {
    const n = row * 7 + col;
    if (col < 6) add(n, n + 1, streetNames[row]);
    if (row < 5) add(n, n + 7, ['West Link', 'Community Road', 'Market Street', 'AB Road Link', 'Hospital Road', 'East Avenue', 'Bypass Link'][col]);
  }
  const places = [
    { id: 'shelter', name: 'Community relief centre', type: 'Shelter', node: 5, capacity: '120 places · Demo facility' },
    { id: 'hospital', name: 'Northside hospital', type: 'Hospital', node: 13, capacity: '24-hour care · Demo facility' },
    { id: 'assembly', name: 'School assembly point', type: 'Assembly point', node: 35, capacity: '80 places · Demo facility' }
  ];
  function risk(road, state) {
    const rainfall = Math.min(100, Math.max(0, Number(state.rainfall) + Number(state.horizon) * 0.48));
    const matching = (state.reports || []).filter(r => r.roadId === road.id && r.status === 'verified');
    const signal = matching.length ? Math.max(...matching.map(r => r.severity === 'high' ? 100 : 60)) : 0;
    const drainage = matching.some(r => r.category === 'Blocked drain') ? 100 : road.drainage;
    const rainExposure = rainfall * (0.32 + 0.68 * road.exposure);
    const score = Math.min(100, Math.round(0.35 * rainExposure + 0.25 * road.exposure * 100 + 0.20 * drainage + 0.1 * road.history + 0.1 * signal + Math.max(0, rainfall - 55) * road.exposure * 0.65));
    const closed = Boolean((state.closures || {})[road.id]);
    return { score, level: closed ? 'closed' : score >= 80 ? 'severe' : score >= 60 ? 'high' : score >= 35 ? 'moderate' : 'low',
      confidence: matching.length ? 'Corroborated in demo' : 'Scenario estimate',
      factors: [Math.round(rainExposure), Math.round(road.exposure * 100), drainage, road.history, signal] };
  }
  function findRoute(start, end, state, ignoreRisk = false) {
    if (!nodes[start] || !nodes[end]) return null;
    const distance = new Map(nodes.map(n => [n.id, Infinity])), previous = new Map(), pending = new Set(nodes.map(n => n.id));
    distance.set(start, 0);
    while (pending.size) {
      let current = null;
      for (const id of pending) if (current === null || distance.get(id) < distance.get(current)) current = id;
      if (distance.get(current) === Infinity) break;
      pending.delete(current);
      if (current === end) break;
      for (const road of roads.filter(r => r.a === current || r.b === current)) {
        const next = road.a === current ? road.b : road.a;
        if (!pending.has(next)) continue;
        const status = risk(road, state);
        if (!ignoreRisk && ['closed', 'severe', 'high'].includes(status.level)) continue;
        const penalty = !ignoreRisk && status.level === 'moderate' ? 3.5 : 1;
        const candidate = distance.get(current) + road.length * penalty;
        if (candidate < distance.get(next)) { distance.set(next, candidate); previous.set(next, { from: current, road }); }
      }
    }
    if (!Number.isFinite(distance.get(end))) return null;
    const path = [], ordered = [end]; let cursor = end;
    while (cursor !== start) { const item = previous.get(cursor); if (!item) return null; path.unshift(item.road); cursor = item.from; ordered.unshift(cursor); }
    const length = path.reduce((sum, r) => sum + r.length, 0);
    return { roads: path, nodes: ordered, length, minutes: Math.max(1, Math.ceil(length / 75)) };
  }
  const api = { nodes, roads, places, risk, findRoute };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.JalEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
