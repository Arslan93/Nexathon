(() => {
  const motionButton = document.querySelector('#motion-toggle');
  const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
  let motion = !preference.matches;
  try { const saved = localStorage.getItem('jalrakshak-motion'); if (saved !== null) motion = saved === 'on' && !preference.matches; } catch {}
  function setMotion(enabled, save = false) {
    motion = enabled && !preference.matches;
    document.body.classList.toggle('motion-off', !motion);
    motionButton.textContent = motion ? 'Motion on' : 'Motion off';
    motionButton.setAttribute('aria-pressed', String(motion));
    motionButton.setAttribute('aria-label', motion ? 'Turn motion off' : 'Turn motion on');
    motionButton.title = preference.matches ? 'Reduced motion is enabled in your system settings' : 'Toggle interface animations';
    if (save) try { localStorage.setItem('jalrakshak-motion', motion ? 'on' : 'off'); } catch {}
  }
  setMotion(motion);
  motionButton.addEventListener('click', () => setMotion(!motion, true));
  preference.addEventListener('change', () => {
    let enabled = !preference.matches;
    try { if (localStorage.getItem('jalrakshak-motion') === 'off') enabled = false; } catch {}
    setMotion(enabled);
  });
  document.querySelector('[data-explore-map]').addEventListener('click', () => navigate('routes'));

  const steps = [
    { target: '.heading-actions', icon: 'pin', title: 'Start with your area', description: 'Choose Dubai or Indore as a shortcut, or search and pan to another city. Zoom in to explore local roads and weather.', note: 'The forecast follows the map centre after you finish moving the map.', action: 'Choose a city', run: () => { navigate('overview', false); document.querySelector('.page-heading').scrollIntoView({ behavior: 'auto', block: 'center' }); document.querySelector('#city-select').focus({ preventScroll: true }); } },
    { target: '.planner', icon: 'route', title: 'Where are you headed?', description: 'Set your starting point A and destination B. Search for a place, choose points on the map, or drag the markers. Then select Compare routes.', note: 'Use my location is optional and asks for your permission.', action: 'Select a destination', run: () => { navigate('routes', false); setPick('end'); } },
    { target: '#comparison-section', icon: 'map', title: 'Look beyond travel time', description: 'After you compare routes, this table shows forecast precipitation at five points along each option and any matched local observations. Select a route to inspect it on the map.', note: 'Unknown flood conditions do not mean a road is safe.', action: 'Plan a route', run: () => navigate('routes') },
    { target: '#weather-section', icon: 'rain', title: 'Read the next 12 hours', description: 'Select an hour to see its precipitation amount and probability. Weather follows the map centre automatically; Update for map centre lets you retry or refresh it.', note: '0 mm can be a real dry forecast. These values are weather estimates, not flood predictions.', action: 'Explore the forecast', run: () => navigate('weather') },
    { target: '#reports-section', icon: 'pin', title: 'Add what you observe', description: 'Choose New observation, mark the incident on the map, and describe what you personally saw. It starts unreviewed; Local review lets you confirm, reject or resolve it.', note: 'Reports stay on this computer. Submit only actual observations.', action: 'Choose an incident location', run: () => { navigate('reports', false); setPick('report'); } }
  ];
  const panel = document.querySelector('#tour-panel'), highlight = document.querySelector('#tour-highlight');
  let active = -1, returnFocus = null, frame = 0;
  function positionHighlight() {
    if (active < 0) return;
    const rect = document.querySelector(steps[active].target).getBoundingClientRect();
    const top = Math.max(65, rect.top - 5), bottom = Math.min(innerHeight - (innerWidth <= 600 ? 72 : 12), rect.bottom + 5);
    const left = Math.max(6, rect.left - 5), right = Math.min(innerWidth - 12, rect.right + 5);
    highlight.hidden = bottom <= top || right <= left;
    Object.assign(highlight.style, { top: top + 'px', left: left + 'px', width: (right - left) + 'px', height: Math.max(0, bottom - top) + 'px' });
  }
  function schedulePosition() { cancelAnimationFrame(frame); frame = requestAnimationFrame(positionHighlight); }
  function showStep(index) {
    active = Math.max(0, Math.min(steps.length - 1, index)); const step = steps[active];
    panel.hidden = false;
    document.querySelector('#tour-counter').textContent = `STEP ${String(active + 1).padStart(2, '0')} / 05`;
    document.querySelector('#tour-progress-fill').style.width = ((active + 1) / steps.length * 100) + '%';
    document.querySelector('#tour-title').textContent = step.title;
    document.querySelector('#tour-description').textContent = step.description;
    document.querySelector('#tour-note').textContent = step.note;
    document.querySelector('#tour-step-icon').innerHTML = icon(step.icon);
    document.querySelector('#tour-action').textContent = step.action;
    document.querySelector('#tour-back').disabled = active === 0;
    document.querySelector('#tour-next').textContent = active === steps.length - 1 ? 'Finish tour' : 'Next step';
    document.querySelector('#tour-dots').innerHTML = steps.map((_, i) => `<i class="${i === active ? 'active' : ''}"></i>`).join('');
    document.querySelectorAll('.getting-started [data-start-tour]').forEach(button => button.classList.toggle('tour-current', Number(button.dataset.startTour) === active));
    const target = document.querySelector(step.target), rect = target.getBoundingClientRect();
    window.scrollTo({ top: Math.max(0, window.scrollY + rect.top - 90), behavior: 'auto' });
    positionHighlight();
    document.querySelector('#tour-next').focus({ preventScroll: true });
  }
  function closeTour(restore = true) {
    active = -1; panel.hidden = true; highlight.hidden = true; cancelAnimationFrame(frame);
    document.querySelectorAll('.tour-current').forEach(el => el.classList.remove('tour-current'));
    if (restore && returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
  }
  document.querySelectorAll('[data-start-tour]').forEach(button => button.addEventListener('click', () => { returnFocus = button; clearPick(); showStep(Number(button.dataset.startTour)); }));
  document.querySelector('#tour-close').addEventListener('click', () => closeTour());
  document.querySelector('#tour-back').addEventListener('click', () => showStep(active - 1));
  document.querySelector('#tour-next').addEventListener('click', () => { if (active === steps.length - 1) { closeTour(); toast('Walkthrough complete. You can reopen it from How it works.'); } else showStep(active + 1); });
  document.querySelector('#tour-action').addEventListener('click', () => { const step = steps[active]; closeTour(false); step.run(); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && active >= 0) closeTour(); });
  window.addEventListener('scroll', schedulePosition, { passive: true });
  window.addEventListener('resize', schedulePosition);
  if ('ResizeObserver' in window) new ResizeObserver(schedulePosition).observe(document.querySelector('main'));
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => entries.forEach(entry => { if (entry.isIntersecting) { entry.target.classList.add('section-arrive'); observer.unobserve(entry.target); } }), { threshold: .08 });
    document.querySelectorAll('.metrics,.evidence-card,.forecast-card,#locations-section,#reports-section').forEach(el => observer.observe(el));
  }
})();
