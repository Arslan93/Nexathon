const { distance } = require('./geo.cjs');
// Sample by travelled distance, not vertex count (road geometry has uneven vertices).
function sampleRoute(coords, count = 5) {
  const points = coords.map(([lng, lat]) => ({ lat, lng })), lengths = [0];
  for (let i = 1; i < points.length; i++) lengths.push(lengths[i - 1] + distance(points[i - 1], points[i]));
  const total = lengths.at(-1);
  return Array.from({ length: count }, (_, i) => {
    const target = total * i / (count - 1); let j = 1;
    while (j < lengths.length - 1 && lengths[j] < target) j++;
    const a = points[j - 1], b = points[j], f = lengths[j] === lengths[j - 1] ? 0 : (target - lengths[j - 1]) / (lengths[j] - lengths[j - 1]);
    return { lat: +(a.lat + (b.lat - a.lat) * f).toFixed(5), lng: +(a.lng + (b.lng - a.lng) * f).toFixed(5) };
  });
}
function summarizePoint(data, requested, now = Date.now()) {
  const firstEnd = (Math.floor(now / 3600000) + 1) * 3600;
  const periods = Array.from({ length: 3 }, (_, i) => {
    const end = firstEnd + i * 3600, index = data.hourly?.time?.indexOf(end) ?? -1;
    const rain = data.hourly?.precipitation?.[index], chance = data.hourly?.precipitation_probability?.[index];
    return { end, rain: typeof rain === 'number' && Number.isFinite(rain) && rain >= 0 ? rain : null, probability: typeof chance === 'number' && Number.isFinite(chance) && chance >= 0 && chance <= 100 ? chance : null };
  });
  const fresh = typeof data.current?.time === 'number' && Math.abs(now / 1000 - data.current.time) <= 5400;
  const complete = fresh && periods.every(p => p.rain !== null);
  return { requested, cell: { lat: data.latitude, lng: data.longitude }, modelTime: data.current?.time ?? null, complete, periods, totalMm: complete ? periods.reduce((sum, p) => sum + p.rain, 0) : null, peakMm: complete ? Math.max(...periods.map(p => p.rain)) : null };
}
function summarizeRoute(samples) {
  const complete = samples.length === 5 && samples.every(s => s.complete);
  return { samples, complete, availableSamples: samples.filter(s => s.complete).length, maxTotalMm: complete ? Math.max(...samples.map(s => s.totalMm)) : null, peakMm: complete ? Math.max(...samples.map(s => s.peakMm)) : null, modelCells: new Set(samples.map(s => `${s.cell.lat},${s.cell.lng}`)).size };
}
module.exports = { sampleRoute, summarizePoint, summarizeRoute };
