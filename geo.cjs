const EARTH = 6371000;
function validPoint(v) { return v && typeof v.lat === 'number' && typeof v.lng === 'number' && Number.isFinite(v.lat) && Number.isFinite(v.lng) && Math.abs(v.lat) <= 85 && Math.abs(v.lng) <= 180; }
function distance(a, b) { const rad = Math.PI / 180, h = Math.sin((b.lat - a.lat) * rad / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((b.lng - a.lng) * rad / 2) ** 2; return 2 * EARTH * Math.asin(Math.min(1, Math.sqrt(h))); }
function segmentDistance(p, a, b) {
  const scale = Math.PI / 180 * EARTH, cos = Math.cos(p.lat * Math.PI / 180);
  const ax = (a[0] - p.lng) * scale * cos, ay = (a[1] - p.lat) * scale, bx = (b[0] - p.lng) * scale * cos, by = (b[1] - p.lat) * scale;
  const dx = bx - ax, dy = by - ay, length = dx * dx + dy * dy, t = length ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / length)) : 0;
  return Math.hypot(ax + t * dx, ay + t * dy);
}
function activeReports(reports, now = Date.now()) { return reports.filter(r => r.status === 'verified' && now - Date.parse(r.createdAt) < 6 * 3600000 && now >= Date.parse(r.createdAt)); }
function conflicts(coordinates, reports) { return reports.filter(r => coordinates.some((a, i) => i > 0 && segmentDistance(r, coordinates[i - 1], a) <= r.radius)).map(r => r.id); }
module.exports = { validPoint, distance, segmentDistance, activeReports, conflicts };
