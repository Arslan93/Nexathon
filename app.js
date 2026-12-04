'use strict';
const E = window.JalEngine;
const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const escapeHTML = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const icons = {
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  route: '<circle cx="5" cy="5" r="2"/><circle cx="19" cy="19" r="2"/><path d="M5 7v8a4 4 0 004 4h3M19 17V9a4 4 0 00-4-4h-3m-2-2-2 2 2 2m4 10 2 2-2 2"/>',
  pin: '<path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1116 0z"/><circle cx="12" cy="10" r="2.5"/>',
  shield: '<path d="M12 3l8 3v6c0 5-8 9-8 9s-8-4-8-9V6z"/><path d="m8 12 3 3 5-6"/>',
  waves: '<path d="M2 7c3-4 5 4 8 0s5 4 8 0 4 0 4 0M2 12c3-4 5 4 8 0s5 4 8 0 4 0 4 0M2 17c3-4 5 4 8 0s5 4 8 0 4 0 4 0"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v.1"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 016 0c0 2-3 2-3 4m0 3v.1"/>',
  reset: '<path d="M3 10a9 9 0 119 11M3 4v6h6"/>',
  play: '<path d="m8 4 12 8-12 8z"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  rain: '<path d="M6 14a4 4 0 01-1-8 6 6 0 0111-1 4.5 4.5 0 011 9M8 16l-1 3m6-3-1 3m6-3-1 3"/>',
  alert: '<path d="m10 4-8 14a2 2 0 002 3h16a2 2 0 002-3L14 4a2.3 2.3 0 00-4 0zM12 9v5m0 3v.1"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  locate: '<circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/><path d="M12 2v4m0 12v4M2 12h4m12 0h4"/>',
  sliders: '<path d="M4 7h7m4 0h5M4 17h2m4 0h10"/><circle cx="13" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  send: '<path d="m21 3-6 18-4-8-8-4zM11 13 21 3"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  building: '<path d="M5 21V3h14v18M9 7h1m4 0h1M9 11h1m4 0h1M9 15h1m4 0h1M10 21v-3h4v3"/>',
  arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>'
};
function icon(name) { return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${icons[name] || icons.info}</svg>`; }
function hydrateIcons() {
  $$('[data-icon]').forEach(el => { el.innerHTML = icon(el.dataset.icon); });
  $$('[data-view]').forEach(el => el.setAttribute('aria-label', { overview: 'Overview', routes: 'Safer routes', reports: 'Citizen reports', authority: 'Authority desk' }[el.dataset.view]));
  $('#about-btn').setAttribute('aria-label', 'About this prototype');
  $('#map').setAttribute('role', 'group');
}
const initial = { rainfall: 36, horizon: 30, view: 'overview', layer: 'risk', selected: null, start: 38, destination: 'shelter', routeActive: false, reports: [], closures: {}, zoom: 1 };
let state = { ...initial }, storage = 'connecting', walkthrough = -1, playback = null, toastTimer, ready = false;
let guideDemoId = null;
const colors = { low: '#79ad8c', moderate: '#ddb856', high: '#df8a5d', severe: '#d76660', closed: '#566675' };
function notify(message) { clearTimeout(toastTimer); $('#toast').textContent = message; $('#toast').hidden = false; toastTimer = setTimeout(() => $('#toast').hidden = true, 4200); }
function saveBrowser() {
  try { localStorage.setItem('jalrakshak-demo-v1', JSON.stringify({ reports: state.reports, closures: state.closures })); }
  catch { storage = 'memory'; renderStorage(); }
}
async function api(path, method = 'GET', payload) {
  const response = await fetch(path, { method, headers: payload ? { 'Content-Type': 'application/json' } : {}, body: payload ? JSON.stringify(payload) : undefined, signal: AbortSignal.timeout(4000) });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'The local server could not complete this action.');
  return data;
}
async function initialize() {
  try { const data = await api('/api/state'); state.reports = data.reports; state.closures = data.closures; storage = 'server'; }
  catch {
    storage = 'browser';
    try { const data = JSON.parse(localStorage.getItem('jalrakshak-demo-v1') || '{}'); state.reports = Array.isArray(data.reports) ? data.reports : []; state.closures = data.closures || {}; } catch { storage = 'memory'; }
  }
  ready = true; render();
}
function renderStorage() { $('#storage-status').innerHTML = `<i></i>${{ server: 'Local server connected', browser: 'Browser storage', memory: 'Session only', connecting: 'Connecting' }[storage]}`; }
async function addReport(input) {
  if (!ready) throw new Error('The demo is still loading. Please try again.');
  if (state.reports.length >= 100) throw new Error('Demo report limit reached. Reset the scenario.');
  const report = storage === 'server' ? await api('/api/reports', 'POST', input) : { ...input, id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()), createdAt: new Date().toISOString(), status: 'pending' };
  state.reports.unshift(report); saveBrowser(); render(); return report;
}
async function updateReport(id, status) {
  try { if (storage === 'server') await api(`/api/reports/${id}`, 'PATCH', { status });
    state.reports = state.reports.map(r => r.id === id ? { ...r, status } : r); saveBrowser(); render(); notify(status === 'verified' ? 'Report verified. Risk estimates and routes updated.' : 'Report rejected. It will not affect risk estimates.');
  } catch (e) { notify(e.message); }
}
async function setClosure(id, closed) {
  try { if (storage === 'server') await api(`/api/roads/${id}`, 'PATCH', { closed }); state.closures[id] = closed; saveBrowser(); render(); notify(closed ? 'Road closed. Route recalculated around the closure.' : 'Road reopened. Routes recalculated.'); } catch (e) { notify(e.message); }
}
async function resetDemo() {
  try {
    if (storage === 'server') await api('/api/reset', 'POST', {});
    stopPlayback(); state = { ...initial, reports: [], closures: {} }; walkthrough = -1; guideDemoId = null;
    saveBrowser(); render(); notify('Demo reset. You are ready for a fresh recording.');
  } catch (e) { notify(e.message); }
}
function currentRoute() { const destination = E.places.find(p => p.id === state.destination); return E.findRoute(state.start, destination.node, state); }
function points(ids) { return ids.map(id => `${E.nodes[id].x},${E.nodes[id].y}`).join(' '); }
function roadPath(road) { const a = E.nodes[road.a], b = E.nodes[road.b]; return `M${a.x} ${a.y}L${b.x} ${b.y}`; }
function mapBackground() {
  let html = '<rect width="1000" height="740" fill="#ecf0e7"/><rect width="1000" height="740" fill="url(#map-grid)"/>';
  html += '<path d="M850-40C770 80 920 150 866 260S932 420 852 510 890 630 820 780" stroke="#d5e2d7" stroke-width="53" fill="none"/><path d="M850-40C770 80 920 150 866 260S932 420 852 510 890 630 820 780" stroke="#c4d9d5" stroke-width="30" fill="none"/>';
  for (let r = 0; r < 5; r++) for (let c = 0; c < 6; c++) {
    const a = E.nodes[r * 7 + c], b = E.nodes[(r + 1) * 7 + c + 1];
    const park = (r === 1 && c === 1) || (r === 3 && c === 4) || (r === 0 && c === 4);
    html += `<rect x="${a.x + 20}" y="${a.y + 23}" width="${b.x - a.x - 39}" height="${b.y - a.y - 42}" rx="8" fill="${park ? '#dce8ce' : '#e3e7da'}" stroke="${park ? '#cbdcb9' : '#dce1d1'}" stroke-width="1"/>`;
    if (park) {
      for (let i = 0; i < 6; i++) html += `<circle cx="${a.x + 34 + (i % 3) * 25}" cy="${a.y + 37 + Math.floor(i / 3) * 28}" r="7" fill="#c3d6b2"/>`;
    } else {
      for (let i = 0; i < 4; i++) html += `<rect x="${a.x + 29 + (i % 2) * 43}" y="${a.y + 32 + Math.floor(i / 2) * 28}" width="${28 + (r + c) % 8}" height="18" rx="2" fill="#d7decb" opacity=".65"/>`;
    }
  }
  html += '<path d="M-20 700L1020 20" stroke="#d2d9ca" stroke-width="8"/><path d="M-20 700L1020 20" stroke="#f0f3e9" stroke-width="3" stroke-dasharray="5 5"/>';
  return html;
}
function renderMap() {
  let html = mapBackground();
  if (state.layer === 'terrain') {
    html += '<ellipse cx="510" cy="440" rx="215" ry="190" fill="#d9d6a7" opacity=".3"/><ellipse cx="510" cy="440" rx="170" ry="145" stroke="#bdc28f" stroke-width="1.5" fill="none" opacity=".6"/><ellipse cx="510" cy="440" rx="120" ry="100" stroke="#bdc28f" stroke-width="1.5" fill="none" opacity=".6"/>';
  }
  for (const road of E.roads) {
    const result = E.risk(road, state), color = state.layer === 'terrain' && !state.closures[road.id] ? '#a9b99a' : colors[result.level];
    html += `<path d="${roadPath(road)}" stroke="#fafcf6" stroke-width="14" fill="none" stroke-linecap="round"/>`;
    if (result.score >= 60 && state.layer === 'risk') html += `<path d="${roadPath(road)}" stroke="${color}" stroke-width="22" opacity=".12" fill="none" stroke-linecap="round"/>`;
    html += `<path d="${roadPath(road)}" class="map-road" data-road="${road.id}" stroke="${color}" stroke-width="${result.level === 'closed' ? 7 : 5}" ${result.level === 'closed' ? 'stroke-dasharray="7 5"' : ''} fill="none" stroke-linecap="round" tabindex="0" role="button" aria-label="${escapeHTML(road.name)}, ${road.id}, ${result.level} risk, score ${result.score}"><title>${escapeHTML(road.name)} · ${road.id} · ${result.level} (${result.score}/100)</title></path>`;
  }
  html += '<g class="map-label"><text x="107" y="60" class="map-neighbourhood">SCHEME 54</text><text x="370" y="278" class="map-neighbourhood">VIJAY NAGAR</text><text x="600" y="610" class="map-neighbourhood">SCHEME 78</text><text x="170" y="620" font-size="12" letter-spacing="2">LIG COLONY</text><text x="330" y="82" font-size="10" letter-spacing="1.5">MR 10 ROAD</text><text x="378" y="657" font-size="10" letter-spacing="1.5">RING ROAD</text><text x="200" y="310" font-size="10">Vijay Nagar Main Road</text><text x="645" y="490" font-size="10">Neighbourhood park</text><text x="257" y="250" font-size="9">Green park</text><text x="937" y="590" font-size="10" transform="rotate(-83 937 590)">Seasonal water channel</text></g>';
  if (state.routeActive) {
    const route = currentRoute(), direct = E.findRoute(state.start, E.places.find(p => p.id === state.destination).node, state, true);
    if (direct && route && direct.roads.some(r => !route.roads.some(s => s.id === r.id))) html += `<polyline points="${points(direct.nodes)}" stroke="#8f9c8d" opacity=".55" stroke-width="4" fill="none" stroke-dasharray="5 7" pointer-events="none"/>`;
    if (route) html += `<polyline points="${points(route.nodes)}" stroke="#fff" stroke-width="13" stroke-linejoin="round" fill="none" pointer-events="none"/><polyline points="${points(route.nodes)}" stroke="#28685b" stroke-width="8" stroke-linejoin="round" fill="none" pointer-events="none"/><polyline points="${points(route.nodes)}" class="route-line" stroke="#d2edce" stroke-width="2" stroke-linejoin="round" fill="none" pointer-events="none"/>`;
  }
  if (state.selected) {
    const r = E.roads.find(r => r.id === state.selected), a = E.nodes[r.a], b = E.nodes[r.b];
    html += `<circle cx="${(a.x + b.x) / 2}" cy="${(a.y + b.y) / 2}" r="17" class="selected-road-marker" pointer-events="none"/>`;
  }
  for (const report of state.reports.filter(r => r.status !== 'rejected')) {
    const road = E.roads.find(r => r.id === report.roadId); if (!road) continue;
    const a = E.nodes[road.a], b = E.nodes[road.b], cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
    html += `<g data-road="${road.id}" class="map-poi" role="button" tabindex="0" aria-label="${escapeHTML(report.category)} report on ${road.id}"><circle cx="${cx}" cy="${cy}" r="20" fill="#eaba61" opacity=".18" class="new-report-indicator"/><circle cx="${cx}" cy="${cy}" r="11" fill="#d59b50" stroke="#fff" stroke-width="3"/><text x="${cx}" y="${cy + 4}" text-anchor="middle" fill="#fff" font-size="13" font-weight="700">!</text></g>`;
  }
  const start = E.nodes[state.start];
  html += `<circle cx="${start.x}" cy="${start.y}" r="21" fill="#589b90" opacity=".13"/><circle cx="${start.x}" cy="${start.y}" r="8" fill="#408378" stroke="#fff" stroke-width="4"/><rect x="${start.x - 38}" y="${start.y + 18}" width="76" height="24" rx="5" fill="#fff" stroke="#e1e8da"/><text x="${start.x}" y="${start.y + 34}" text-anchor="middle" fill="#60896c" font-size="10" font-weight="600">Your start</text>`;
  for (const p of E.places) {
    const n = E.nodes[p.node], selected = state.routeActive && state.destination === p.id;
    html += `<g class="map-poi" data-place="${p.id}" tabindex="0" role="button" aria-label="Route to ${p.name}"><circle cx="${n.x}" cy="${n.y}" r="${selected ? 23 : 18}" fill="${selected ? '#28664f' : '#fff'}" stroke="${selected ? '#b9d9b8' : '#d4dfc9'}" stroke-width="${selected ? 5 : 2}" filter="url(#pin-shadow)"/>${p.type === 'Hospital' ? `<path d="M${n.x - 7} ${n.y}h14M${n.x} ${n.y - 7}v14" stroke="${selected ? '#fff' : '#78a277'}" stroke-width="3"/>` : `<path d="M${n.x - 8} ${n.y - 1}l8-7 8 7v8h-16z" fill="none" stroke="${selected ? '#fff' : '#78a277'}" stroke-width="2"/>`}<rect x="${n.x - 54}" y="${n.y - 44}" width="108" height="21" rx="4" fill="#ffffffec"/><text x="${n.x}" y="${n.y - 30}" text-anchor="middle" fill="#6f8960" font-size="9">${p.type === 'Hospital' ? 'Demo hospital' : p.type === 'Shelter' ? 'Demo relief centre' : 'Demo assembly point'}</text></g>`;
  }
  html += '<g transform="translate(957 665)"><path d="m0-20-6 18 6-4 6 4z" fill="#78906d"/><text y="-27" text-anchor="middle" font-size="9" fill="#78906d">N</text></g>';
  $('#map-scene').innerHTML = html;
  const width = 1000 / state.zoom, height = 740 / state.zoom;
  $('#map').setAttribute('viewBox', `${(1000 - width) / 2} ${(740 - height) / 2} ${width} ${height}`);
}
function routeCard() {
  const route = currentRoute();
  let summary = '';
  if (state.routeActive) {
    const direct = E.findRoute(state.start, E.places.find(p => p.id === state.destination).node, state, true);
    const avoided = direct ? direct.roads.filter(r => ['high', 'severe', 'closed'].includes(E.risk(r, state).level)).length : 0;
    summary = route ? `<div class="route-summary"><div class="route-summary-top"><strong>${route.minutes}<small> min walk*</small></strong><span>${(route.length / 1000).toFixed(1)} km · ${route.roads.length} segments</span></div><p>${avoided ? `${avoided} risky segment${avoided > 1 ? 's' : ''} on the shortest path avoided.` : 'Route uses roads below the high-risk threshold.'} Dashed grey line: shortest path when different.</p><p>*Illustrative distance and walking time.</p></div>` : '<div class="no-route"><strong>No lower-risk route available.</strong><br>Try another start or facility. The prototype will not route through high-risk or closed streets.</div>';
  }
  return `<article class="detail-card"><div class="card-title"><h2>Find a safer route</h2><span>${icon('route')}</span></div><div class="info-callout">${icon('shield')}<span>Routing avoids high-risk streets and official road closures.</span></div><div class="route-fields"><div class="route-field"><span class="point-dot"></span><div><label for="route-start">Starting point</label><select id="route-start"><option value="31" ${state.start === 31 ? 'selected' : ''}>Market junction</option><option value="21" ${state.start === 21 ? 'selected' : ''}>West residential block</option><option value="38" ${state.start === 38 ? 'selected' : ''}>Ring Road junction</option></select></div></div><div class="route-field"><span class="point-dot destination"></span><div><label for="route-destination">Destination</label><select id="route-destination">${E.places.map(p => `<option value="${p.id}" ${state.destination === p.id ? 'selected' : ''}>${p.name}</option>`).join('')}</select></div></div></div><button class="button primary full-width" id="find-route">${icon('route')}${state.routeActive ? 'Refresh safer route' : 'Find safer route'}</button>${summary}</article>`;
}
function communityCard() { return `<article class="detail-card community-card"><div class="card-eyebrow">BUILT WITH THE COMMUNITY</div><h2>A little information. A big difference.</h2><p>Water on your street? A blocked drain?<br>Help make the picture clearer.</p><button class="button full-width" data-action="report">${icon('plus')}Report an incident</button></article>`; }
function roadCard() {
  const road = E.roads.find(r => r.id === state.selected), result = E.risk(road, state);
  const factors = ['Rain exposure', 'Low elevation', 'Drainage risk', 'Flood history', 'Verified reports'];
  return `<article class="detail-card road-detail"><div class="card-title"><span class="card-eyebrow">STREET INSIGHT · ${road.id}</span><button class="icon-button" id="clear-road" aria-label="Close street detail">${icon('close')}</button></div><h2 class="road-name">${road.name}</h2><p class="road-subtitle">${state.horizon ? `+${state.horizon} minute outlook` : 'Current scenario'} · Illustrative segment</p><div class="risk-score"><strong>${result.score}<small> / 100</small></strong><span class="status-badge ${result.level}">${result.level} ${result.level === 'closed' ? '' : 'risk'}</span></div>${factors.map((name, i) => `<div class="factor"><span>${name}</span><span class="factor-track"><i style="width:${result.factors[i]}%"></i></span><span>${result.factors[i]}</span></div>`).join('')}<div class="confidence">${icon('info')} ${result.confidence}. Scores use demo assumptions, not measured flood depth.</div><div class="road-actions"><button class="button secondary small" data-action="report">${icon('pin')}Report here</button>${state.view === 'authority' ? `<button class="button ${state.closures[road.id] ? 'secondary' : 'danger'} small" data-close-road="${road.id}">${state.closures[road.id] ? 'Reopen road' : 'Close road'}</button>` : ''}</div></article>`;
}
function renderDetail() {
  $('#detail-column').innerHTML = (state.selected ? roadCard() : routeCard()) + communityCard();
}
function incidentList(authority) {
  if (!state.reports.length) return `<div class="empty-state">${icon('pin')}<p>No incidents reported yet.<br>Submit a report to start the citizen-to-authority workflow.</p></div>`;
  return `<div class="report-list">${state.reports.map(r => {
    const road = E.roads.find(road => road.id === r.roadId);
    return `<article class="report-row"><span class="report-symbol">${icon(r.category === 'Blocked drain' ? 'waves' : 'alert')}</span><div><h3>${escapeHTML(r.category)} <small>· ${r.severity === 'high' ? 'High' : 'Moderate'} severity</small></h3><p>${escapeHTML(road ? road.name : r.roadId)} · ${escapeHTML(r.roadId)}${r.note ? `<br>${escapeHTML(r.note)}` : ''}</p></div><span class="status-badge ${r.status}">${escapeHTML(r.status)}</span><div class="report-row-actions"><button class="button secondary small" data-inspect="${r.roadId}">View road</button>${authority && r.status === 'pending' ? `<button class="button primary small" data-verify="${r.id}">Verify</button><button class="button subtle small" data-reject="${r.id}">Reject</button>` : ''}${authority && r.status === 'verified' ? `<button class="button ${state.closures[r.roadId] ? 'secondary' : 'danger'} small" data-close-road="${r.roadId}">${state.closures[r.roadId] ? 'Reopen' : 'Close road'}</button>` : ''}</div></article>`;
  }).join('')}</div>`;
}
function renderSecondary() {
  let html = '';
  if (state.view === 'reports' || state.view === 'authority') {
    const authority = state.view === 'authority';
    html = `<section class="section-card"><div class="section-heading"><div><h2>${authority ? 'Incident review queue' : 'Community observations'}</h2><p>${authority ? 'Review evidence, verify reports and manage road availability.' : 'Local observations become useful signals after review.'}</p></div><button class="button secondary" data-action="report">${icon('plus')}New report</button></div>${incidentList(authority)}${authority ? '<div class="authority-note">Demo operator access · Verification is a manual scenario action. Production roles and authentication are planned.</div>' : ''}</section>`;
    const closed = E.roads.filter(r => state.closures[r.id]);
    if (authority && closed.length) html += `<section class="section-card"><div class="section-heading"><h2>Road closures <span class="small-tag">${closed.length} ACTIVE</span></h2></div>${closed.map(r => `<article class="report-row"><span class="report-symbol">${icon('alert')}</span><div><h3>${r.name}</h3><p>${r.id} · Excluded from all routes</p></div><span class="status-badge closed">Closed</span><button class="button secondary small" data-close-road="${r.id}">Reopen road</button></article>`).join('')}</section>`;
  } else if (state.view === 'routes') html = `<section class="section-card"><div class="section-heading"><div><h2>A place to head toward</h2><p>Illustrative facilities in this demonstration. Select a destination to compare routes.</p></div></div><div class="place-list">${E.places.map(p => `<button class="place-card" data-destination="${p.id}">${icon(p.type === 'Hospital' ? 'building' : 'shield')}<h3>${p.name}</h3><p>${p.type}<br>${p.capacity}</p></button>`).join('')}</div></section>`;
  $('#secondary-panel').innerHTML = html;
}
function render() {
  const viewCopy = { overview: ['Every minute matters.', 'See the risk ahead. Find a safer way through.', 'Overview'], routes: ['A safer way forward.', 'Plan a route around predicted risk and closed roads.', 'Safer routes'], reports: ['Your street. Your signal.', 'Turn local observations into a shared picture of risk.', 'Citizen reports'], authority: ['A clearer picture. A faster response.', 'Review community reports and act where it matters.', 'Authority desk'] }[state.view];
  $('#page-title').textContent = viewCopy[0]; $('#page-subtitle').textContent = viewCopy[1]; $('#breadcrumb-current').textContent = viewCopy[2];
  $$('[data-view]').forEach(el => el.classList.toggle('active', el.dataset.view === state.view));
  $('#report-count').textContent = state.reports.filter(r => r.status === 'pending').length;
  $('#metric-rain').textContent = state.rainfall; $('#metric-horizon').textContent = state.horizon;
  $('#metric-risk').textContent = E.roads.filter(r => ['high', 'severe', 'closed'].includes(E.risk(r, state).level)).length;
  $('#total-roads').textContent = `/ ${E.roads.length} roads`;
  $('#rain-label').textContent = state.rainfall < 25 ? 'Light rain' : state.rainfall < 60 ? 'Moderate rain' : state.rainfall < 85 ? 'Heavy rain' : 'Extreme rain';
  $('#map-caption').textContent = `Vijay Nagar demonstration area · ${E.roads.length} road segments`;
  $('#map-status').textContent = `${state.layer === 'terrain' ? 'Terrain layer · ' : ''}${state.horizon ? `Forecast: +${state.horizon} minutes` : 'Current scenario'}`;
  $('#rain-slider').value = state.rainfall; $('#rain-output').textContent = state.rainfall;
  $$('[data-horizon]').forEach(el => { el.classList.toggle('selected', +el.dataset.horizon === state.horizon); el.setAttribute('aria-pressed', +el.dataset.horizon === state.horizon); });
  $$('[data-layer]').forEach(el => { el.classList.toggle('selected', el.dataset.layer === state.layer); el.setAttribute('aria-pressed', el.dataset.layer === state.layer); });
  $$('[data-rain]').forEach(el => el.classList.toggle('active', +el.dataset.rain === state.rainfall));
  renderStorage(); renderMap(); renderDetail(); renderSecondary(); renderWalkthrough();
}
function setView(view, scroll = false) { state.view = view; state.selected = null; if (view === 'routes') state.routeActive = true; render(); if (scroll) $('#secondary-panel').scrollIntoView({ behavior: 'smooth', block: 'start' }); }
function openReport() {
  const route = currentRoute();
  const defaultRoad = state.selected || (route && route.roads[Math.floor(route.roads.length / 2)]?.id) || 'R31';
  $('#report-road').innerHTML = E.roads.map(r => `<option value="${r.id}" ${r.id === defaultRoad ? 'selected' : ''}>${r.name} · ${r.id}</option>`).join('');
  $('#report-error').textContent = ''; $('#report-dialog').showModal();
}
function stopPlayback() { clearInterval(playback); playback = null; $('#play-forecast').innerHTML = icon('play'); $('#play-forecast').setAttribute('aria-label', 'Play forecast'); }
const guide = [
  ['Start with the neighbourhood', 'This is a self-contained demo of Vijay Nagar. The map shows streets, three sample relief locations and a selectable starting point.'],
  ['Look 60 minutes ahead', 'Heavy rainfall increases the scenario risk. Select any coloured street to explain its rainfall, elevation and drainage factors.'],
  ['Find a safer way through', 'The graph algorithm avoids high-risk and closed roads. The green route updates whenever the rainfall or forecast changes.'],
  ['Bring in the community', 'A sample blocked-drain report is now waiting in the authority queue. Unverified reports do not influence the flood score.'],
  ['Turn a report into action', 'The report is verified and its road is closed. Watch the route adapt. Real weather, GIS data and authenticated operations come next.']
];
function renderWalkthrough() {
  $('#walkthrough').hidden = walkthrough < 0;
  if (walkthrough < 0) return;
  $('#walk-step').textContent = `0${walkthrough + 1} / 05`; $('#walk-title').textContent = guide[walkthrough][0]; $('#walk-copy').textContent = guide[walkthrough][1];
  $('#walk-prev').disabled = walkthrough === 0; $('#walk-next').textContent = walkthrough === 4 ? 'Finish demo' : 'Next step';
}
let guideBusy = false;
async function runGuide(step) {
  if (guideBusy) return; guideBusy = true; $('#walk-next').disabled = true;
  try {
    stopPlayback();
    if (step === 5) { walkthrough = -1; renderWalkthrough(); notify('Demo complete. Reset to record another take.'); return; }
    if (step < 4 && guideDemoId) {
      const report = state.reports.find(r => r.id === guideDemoId);
      if (report && state.closures[report.roadId]) await setClosure(report.roadId, false);
    }
    if (step === 0) { state.rainfall = 15; state.horizon = 0; state.start = 38; state.destination = 'shelter'; state.view = 'overview'; state.routeActive = false; }
    if (step >= 1) { state.rainfall = 72; state.horizon = 60; state.view = step >= 3 ? 'authority' : 'overview'; }
    state.selected = null; state.routeActive = step >= 2;
    if (step >= 3 && !guideDemoId) {
      const route = currentRoute(); const road = route ? route.roads[Math.floor(route.roads.length / 2)] : E.roads[30];
      const report = await addReport({ roadId: road.id, category: 'Blocked drain', severity: 'high', note: 'Guided demo: water collecting near the junction after intense rainfall.' });
      guideDemoId = report.id;
    }
    if (step === 3 && guideDemoId) {
      const report = state.reports.find(r => r.id === guideDemoId);
      if (report && report.status !== 'pending') guide[3][1] = 'The sample report is visible in the authority queue. Only reviewed, verified reports influence the scenario score.';
    }
    if (step === 4) {
      await updateReport(guideDemoId, 'verified'); const report = state.reports.find(r => r.id === guideDemoId); if (report) await setClosure(report.roadId, true);
    }
    walkthrough = step; render();
  } catch (e) { notify(e.message); }
  finally { guideBusy = false; $('#walk-next').disabled = false; }
}
document.addEventListener('click', event => {
  if (event.target.closest('.brand')) { event.preventDefault(); setView('overview'); return; }
  const view = event.target.closest('[data-view]'); if (view) return setView(view.dataset.view);
  const horizon = event.target.closest('[data-horizon]'); if (horizon) { stopPlayback(); state.horizon = +horizon.dataset.horizon; render(); return; }
  const layer = event.target.closest('[data-layer]'); if (layer) { state.layer = layer.dataset.layer; render(); return; }
  const rain = event.target.closest('[data-rain]'); if (rain) { state.rainfall = +rain.dataset.rain; render(); return; }
  const road = event.target.closest('[data-road],[data-inspect]'); if (road) { state.selected = road.dataset.road || road.dataset.inspect; render(); if (road.dataset.inspect) $('#detail-column').scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
  const place = event.target.closest('[data-place],[data-destination]'); if (place) { state.destination = place.dataset.place || place.dataset.destination; state.routeActive = true; state.selected = null; render(); return; }
  if (event.target.closest('[data-action="report"]')) return openReport();
  const verify = event.target.closest('[data-verify]'); if (verify) return updateReport(verify.dataset.verify, 'verified');
  const reject = event.target.closest('[data-reject]'); if (reject) return updateReport(reject.dataset.reject, 'rejected');
  const close = event.target.closest('[data-close-road]'); if (close) return setClosure(close.dataset.closeRoad, !state.closures[close.dataset.closeRoad]);
  if (event.target.closest('#clear-road')) { state.selected = null; renderDetail(); renderMap(); }
  if (event.target.closest('#find-route')) { state.routeActive = true; render(); notify(currentRoute() ? 'Route calculated using the selected forecast.' : 'No lower-risk path found. Try a different facility.'); }
  if (event.target.closest('.close-dialog')) event.target.closest('dialog').close();
});
$('#map').addEventListener('keydown', event => { if (['Enter', ' '].includes(event.key) && event.target.closest('[data-road],[data-place]')) { event.preventDefault(); event.target.closest('[data-road],[data-place]').dispatchEvent(new MouseEvent('click', { bubbles: true })); } });
document.addEventListener('change', event => { if (event.target.id === 'route-start') { state.start = +event.target.value; render(); } if (event.target.id === 'route-destination') { state.destination = event.target.value; render(); } });
$('#rain-slider').addEventListener('input', event => { state.rainfall = +event.target.value; render(); });
$('#report-form').addEventListener('submit', async event => {
  event.preventDefault(); const button = event.target.querySelector('[type="submit"]'); button.disabled = true;
  try { const input = Object.fromEntries(new FormData(event.target)); await addReport(input); $('#report-dialog').close(); event.target.reset(); notify('Report submitted. It is awaiting review at the authority desk.'); }
  catch (e) { $('#report-error').textContent = e.message; }
  finally { button.disabled = false; }
});
$('#reset-btn').addEventListener('click', resetDemo);
$('#walkthrough-btn').addEventListener('click', () => runGuide(0));
$('#walk-next').addEventListener('click', () => runGuide(walkthrough + 1));
$('#walk-prev').addEventListener('click', () => runGuide(Math.max(0, walkthrough - 1)));
$('#walk-close').addEventListener('click', () => { walkthrough = -1; renderWalkthrough(); });
$('#about-btn').addEventListener('click', () => $('#about-dialog').showModal());
$('#help-btn').addEventListener('click', () => $('#about-dialog').showModal());
$('#zoom-in').addEventListener('click', () => { state.zoom = Math.min(1.9, state.zoom + .2); renderMap(); });
$('#zoom-out').addEventListener('click', () => { state.zoom = Math.max(1, state.zoom - .2); renderMap(); });
$('#fit-map').addEventListener('click', () => { state.zoom = 1; renderMap(); });
$('#play-forecast').addEventListener('click', () => {
  if (playback) { stopPlayback(); return; }
  $('#play-forecast').innerHTML = icon('pause'); $('#play-forecast').setAttribute('aria-label', 'Pause forecast');
  playback = setInterval(() => { state.horizon = state.horizon >= 90 ? 0 : state.horizon + 30; render(); }, 1800);
});
$$('dialog').forEach(dialog => dialog.addEventListener('click', e => { if (e.target === dialog) { const bounds = dialog.getBoundingClientRect(); if (e.clientX < bounds.left || e.clientX > bounds.right || e.clientY < bounds.top || e.clientY > bounds.bottom) dialog.close(); } }));
hydrateIcons(); render(); initialize();
