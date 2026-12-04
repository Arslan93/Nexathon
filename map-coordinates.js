(function (root) {
  'use strict';
  // Leaflet can return longitudes from repeated copies of the world map.
  // Keep API requests and stored observations in the canonical world.
  function normalizePoint(point) {
    if (!point || !Number.isFinite(point.lat) || !Number.isFinite(point.lng) || Math.abs(point.lat) > 85) return null;
    const lng = point.lng >= -180 && point.lng < 180 ? point.lng : ((point.lng + 180) % 360 + 360) % 360 - 180;
    return { lat: point.lat, lng: Object.is(lng, -0) ? 0 : lng };
  }
  const api = { normalizePoint };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.JalCoordinates = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
