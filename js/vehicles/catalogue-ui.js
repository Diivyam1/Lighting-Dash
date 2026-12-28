/* Garage filters, persistent selection and turntable controls. */
(function () {
  'use strict';

  const $ = function (id) { return document.getElementById(id); };
  const R = LD.VehicleRegistry;

  let category = 'f1';
  let selectedId = null;
  let yaw = 0.65;
  let pitch = 0.2;
  let autoRotate = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  let lastT = 0;
  let rafId = 0;
  let open = false;

  const ui = {};

  function el(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function vehicles() {
    return R.byCategory(category);
  }

  function select(id) {
    const v = R.get(id);
    selectedId = v.id;
    if (ui.cards) {
      ui.cards.querySelectorAll('.cat-card').forEach(function (c) {
        c.classList.toggle('selected', c.dataset.vehicle === selectedId);
      });
    }
    renderDetails(v);
  }

  function renderDetails(v) {
    const s = v.specs || {};
    const a = R.assetStatus(v.id);
    ui.assetMsg.className = 'cat-asset-msg';
    ui.name.textContent = v.name;
    ui.meta.textContent = v.categoryLabel + ' · ' + v.modelYear + ' · ' + v.make;
    const rows = [
      ['Engine', v.engineType],
      ['Power', s.powerHp + ' hp (' + s.powerKw + ' kW)'],
      ['Top speed', s.topSpeedKmh + ' km/h'],
      ['0–100 km/h', s.zeroTo100Sec + ' s'],
      ['Weight', s.weightKg + ' kg'],
      ['Drivetrain', s.drivetrain + ' · ' + s.gears + ' gears'],
      ['Power / weight', s.powerToWeightHpPerTonne + ' hp/t'],
      ['Physics profile', v.physics.profileId],
      ['Audio profile', v.audio.profileId + ' (designed approximation)'],
      ['Camera preset', v.camera.preset]
    ];
    ui.specs.innerHTML = rows.map(function (r) {
      return '<div class="cat-spec-row"><span>' + esc(r[0]) + '</span><b>' + esc(r[1]) + '</b></div>';
    }).join('');

    ui.status.className = 'cat-status ' + (a.available ? 'ok' : 'warn');
    ui.status.textContent = a.available
      ? 'BLENDER CONCEPT · ' + a.license
      : 'ASSET UNAVAILABLE · PLACEHOLDER PREVIEW ONLY';
    ui.assetMsg.textContent = a.message;
    ui.assetRecord.innerHTML =
      '<div><span>Model file</span><b>' + esc(a.glb || a.expectedGlb) + '</b></div>' +
      '<div><span>Source</span><b>' + esc(a.source || 'Not supplied') + '</b></div>' +
      '<div><span>Creator</span><b>' + esc(a.creator || 'Not supplied') + '</b></div>' +
      '<div><span>Licence</span><b>' + esc(a.license || 'Not supplied') + '</b></div>' +
      '<div><span>Licence verified</span><b>' + (a.licenseVerified ? 'Yes' : 'No') + '</b></div>' +
      '<div><span>Attribution</span><b>' + esc(a.attribution || 'Not supplied') + '</b></div>' +
      '<div><span>Redistribution</span><b>' + esc(a.redistribution || 'Not supplied') + '</b></div>';
  }

  function renderCards() {
    const list = vehicles();
    ui.cards.innerHTML = '';
    list.forEach(function (v) {
      const s = v.specs || {};
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'card cat-card' + (v.id === selectedId ? ' selected' : '');
      btn.dataset.vehicle = v.id;
      btn.innerHTML =
        '<span class="card-title">' + esc(v.name) + '</span>' +
        '<span class="track-kind">' + esc(v.categoryLabel) + ' · ' + v.modelYear + '</span>' +
        '<span class="card-stats">' +
          '<span class="tag">' + s.powerHp + ' hp</span>' +
          '<span class="tag">' + s.topSpeedKmh + ' km/h</span>' +
          '<span class="tag">' + (v.asset && v.asset.placeholder ? 'Placeholder' : '3D') + '</span>' +
        '</span>';
      btn.addEventListener('click', function () { select(v.id); });
      ui.cards.appendChild(btn);
    });
    const first = list.find(x=>x.id === LD.Fleet.current.id) || list[0];
    if (first) select(first.id);
  }

  function renderTabs() {
    ui.tabs.innerHTML = '';
    R.categories().forEach(function (c) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tab-btn' + (c.id === category ? ' selected' : '');
      btn.dataset.cat = c.id;
      btn.textContent = c.label.toUpperCase() + ' (' + c.count + ')';
      btn.addEventListener('click', function () {
        category = c.id;
        renderTabs();
        renderCards(); updateReport();
      });
      ui.tabs.appendChild(btn);
    });
  }

  function updateReport() {
    ui.report.textContent = R.report();
    ui.count.textContent = category.toUpperCase() + ' · ' + vehicles().length + '/10 shown · ' + R.summary().total + ' catalogue entries';
  }

  function draw(now) {
    if (!open) { rafId = 0; return; }
    rafId = requestAnimationFrame(draw);
    const dt = Math.min(0.05, Math.max(0.001, (now - lastT) / 1000));
    lastT = now;
    if (autoRotate) yaw += dt * 0.55;
    LD.GarageView = {id:selectedId,yaw,pitch};
  }

  function openCatalogue() {
    if (!ui.root) return;
    ['home', 'race-setup', 'garage', 'catalogue'].forEach(function (id) {
      const node = el(id);
      if (!node) return;
      if (id === 'catalogue') node.classList.remove('hidden');
      else node.classList.add('hidden');
    });
    open = true;
    category = LD.Fleet.current.category;
    lastT = performance.now();
    renderTabs();
    updateReport();
    renderCards();
    if (ui.canvas) ui.canvas.width = Math.min(560, Math.max(320, window.innerWidth - 80));
    if (!rafId) rafId = requestAnimationFrame(draw);
  }

  function closeCatalogue() {
    open = false;
    LD.GarageView = null;
    if (ui.root) ui.root.classList.add('hidden');
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
  }

  function wire() {
    ui.root = el('catalogue');
    if (!ui.root) return;
    ui.tabs = el('catalogue-tabs');
    ui.cards = el('catalogue-cards');
    ui.canvas = el('catalogue-canvas');
    ui.name = el('catalogue-name');
    ui.meta = el('catalogue-meta');
    ui.specs = el('catalogue-specs');
    ui.status = el('catalogue-status');
    ui.assetMsg = el('catalogue-asset-msg');
    ui.assetRecord = el('catalogue-asset-record');
    ui.report = el('catalogue-report');
    ui.count = el('catalogue-count');

    const openBtns = ['home-catalogue-btn', 'garage-catalogue-btn'];
    openBtns.forEach(function (id) {
      const b = el(id);
      if (b) b.addEventListener('click', function (e) { e.preventDefault(); openCatalogue(); });
    });
    const back = el('catalogue-back-btn');
    el('equip').onclick = () => { LD.Fleet.choose(selectedId); back.click(); };
    if (back) back.addEventListener('click', function () {
      closeCatalogue();
      const home = el('home');
      if (home) home.classList.remove('hidden');
      const garage = el('garage');
      if (garage) garage.classList.add('hidden');
    });
    const rotL = el('cat-rot-left');
    if (rotL) rotL.addEventListener('click', function () { autoRotate = false; yaw -= 0.45; });
    const rotR = el('cat-rot-right');
    if (rotR) rotR.addEventListener('click', function () { autoRotate = false; yaw += 0.45; });
    const pUp = el('cat-pitch-up');
    if (pUp) pUp.addEventListener('click', function () { pitch = Math.min(1.15, pitch + 0.16); });
    const pDn = el('cat-pitch-down');
    if (pDn) pDn.addEventListener('click', function () { pitch = Math.max(-0.35, pitch - 0.16); });
    const autoBtn = el('cat-auto-btn');
    const syncSpin = () => {
      if(autoBtn) autoBtn.textContent = autoRotate ? 'AUTO ROTATE: ON' : 'AUTO ROTATE: OFF';
    };
    syncSpin();
    for (const btn of [rotL,rotR]) btn?.addEventListener('click',syncSpin);
    el('garage-stage').addEventListener('spinmodel',e=>{
      autoRotate=false;
      yaw += e.detail;
      syncSpin();
    });
    if (autoBtn) autoBtn.addEventListener('click', function () {
      autoRotate = !autoRotate;
      syncSpin();
    });
    const loadBtn = el('cat-load-btn');
    if (loadBtn) loadBtn.addEventListener('click', function () {
      const id = selectedId;
      ui.assetMsg.textContent = 'Loading asset for ' + R.get(id).name + '…';
      R.loadAsset(id).then(function (res) {
        if (id!==selectedId) return;
        ui.assetMsg.textContent = (res.ok ? 'LOADED · ' : 'MISSING ASSET · ') + res.message;
        ui.assetMsg.className = 'cat-asset-msg ' + (res.ok ? 'ok' : 'warn');
      });
    });
    const prev = el('cat-prev-btn');
    if (prev) prev.addEventListener('click', function () { step(-1); });
    const next = el('cat-next-btn');
    if (next) next.addEventListener('click', function () { step(1); });

    /* Any generic HOME button hides this screen too. */
    document.querySelectorAll('[data-back="home"]').forEach(function (b) {
      if (!b.classList.contains('cat-close')) b.addEventListener('click', closeCatalogue);
    });
  }

  function step(dir) {
    const list = vehicles();
    if (!list.length) return;
    const i = list.findIndex(function (v) { return v.id === selectedId; });
    const n = (i + dir + list.length) % list.length;
    select(list[n].id);
  }

  window.addEventListener('DOMContentLoaded', wire);
  LD.CatalogueUI = { open: openCatalogue, close: closeCatalogue };
})();
