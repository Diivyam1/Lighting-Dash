/* Lighting Dash — Phase 8 career screen: race modes, upgrades, cosmetics,
 * achievements and player statistics. */
(function () {
  'use strict';

  const $ = function (id) { return document.getElementById(id); };
  const Prog = LD.Progression;
  const Modes = LD.RaceModes;

  const state = { tab: 'modes', modeId: 'quick', open: false };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function currentVehicle() {
    return LD.SimBridge ? LD.SimBridge.selectedVehicle() : 'vortex-gt';
  }

  function vehicleLabel(id) {
    const C = LD.CONFIG;
    return (C.vehicles[id] && C.vehicles[id].name) || id;
  }

  function circuitLabel(i) {
    const t = LD.CONFIG.tracks[i];
    return t ? t.name : ('Circuit ' + i);
  }

  function updateCircuitPreview() {
    const sel = $('career-circuit');
    const idx = sel ? Number(sel.value) || 0 : 0;
    const def = (LD.CONFIG.tracks[idx] || LD.CONFIG.tracks[0]);
    if (!def) return;
    const nameEl = $('career-circuit-name');
    const kindEl = $('career-circuit-kind');
    const descEl = $('career-circuit-desc');
    const metaEl = $('career-circuit-meta');
    if (nameEl) nameEl.textContent = def.name;
    if (kindEl) kindEl.textContent = def.kind;
    if (descEl) descEl.textContent = def.desc || '';
    const canvas = $('career-circuit-preview');
    let info = null;
    if (canvas && LD.CircuitPreview) info = LD.CircuitPreview.draw(canvas, idx);
    if (metaEl) {
      const parts = [];
      if (info && info.lengthM) parts.push((info.lengthM / 1000).toFixed(2) + ' km lap');
      const best = Prog.statsSummary().bestLaps || {};
      const key = Object.keys(best).filter(function (k) { return k.indexOf(def.id + '.') === 0; })
        .sort(function (a, b) { return best[a] - best[b]; })[0];
      if (key != null) {
        const ms = Number(best[key]);
        parts.push('Best lap ' + Math.floor(ms / 60000) + ':' + ((ms % 60000) / 1000).toFixed(2).padStart(5, '0'));
      }
      metaEl.textContent = parts.join(' · ');
    }
  }

  function refreshHeader() {
    const credits = Prog.credits;
    const set = function (id, text) { const el = $(id); if (el) el.textContent = text; };
    set('career-credits', 'CREDITS: ' + credits);
    set('home-credits', 'Credits: ' + credits);
    const s = Prog.statsSummary();
    set('home-profile-summary', s.races + ' races · ' + s.wins + ' wins · ' + s.podiums + ' podiums · ' + Math.round(s.distanceKm) + ' km');
    const vid = currentVehicle();
    set('career-vehicle', 'Machine: ' + vehicleLabel(vid) + ' · owned' + (function () {
      const ups = LD.ProgressionStore.UPGRADES.map(function (u) { return Prog.upgradeLevel(vid, u.id); });
      const total = ups.reduce(function (a, b) { return a + b; }, 0);
      return total ? ' · ' + total + ' upgrade levels' : ' · stock';
    })());
  }

  function fieldsForMode() {
    const mode = Modes.get(state.modeId);
    const laps = $('career-laps');
    const ai = $('career-ai');
    if (laps) laps.value = mode.laps;
    if (ai) ai.value = mode.aiCount;
  }

  function renderModes() {
    const wrap = $('career-mode-cards');
    if (!wrap) return;
    wrap.innerHTML = '';
    Modes.list().forEach(function (m) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'card career-mode-card' + (m.id === state.modeId ? ' selected' : '');
      btn.dataset.mode = m.id;
      const rules = [];
      if (m.rules.timeTrial) rules.push('No rivals');
      if (m.rules.elimination) rules.push('Drop last every ' + m.eliminateEverySec + 's');
      if (m.rules.drifting) rules.push('Drift score target ' + m.driftTarget);
      if (m.rules.endurance) rules.push('Wear ×' + m.wearMul + ' · fuel ×' + m.fuelMul);
      if (m.rules.championship) rules.push(m.rounds + ' rounds · points');
      btn.innerHTML =
        '<span class="card-title">' + esc(m.name) + '</span>' +
        '<span class="card-desc">' + esc(m.desc) + '</span>' +
        '<span class="card-stats"><span class="tag">' + m.laps + ' laps</span><span class="tag">' + m.aiCount + ' rivals</span>' +
        rules.map(function (r) { return '<span class="tag">' + esc(r) + '</span>'; }).join('') + '</span>';
      btn.addEventListener('click', function () {
        state.modeId = m.id;
        renderModes();
        fieldsForMode();
      });
      wrap.appendChild(btn);
    });
    const circuit = $('career-circuit');
    if (circuit && !circuit.options.length) {
      LD.CONFIG.tracks.forEach(function (t, i) {
        const opt = document.createElement('option');
        opt.value = String(i);
        opt.textContent = t.name + ' — ' + t.kind;
        circuit.appendChild(opt);
      });
      const active = LD.SimBridge ? LD.SimBridge.selectedCircuit() : 0;
      circuit.value = String(active);
    }
    updateCircuitPreview();
  }

  function renderUpgrades() {
    const wrap = $('career-upgrades');
    if (!wrap) return;
    const vid = currentVehicle();
    const rows = [];
    Modes.list().length; /* keep modes loaded */
    LD.ProgressionStore.UPGRADES.forEach(function (u) {
      const lvl = Prog.upgradeLevel(vid, u.id);
      const cost = Prog.upgradeCost(vid, u.id);
      const maxed = lvl >= u.maxLevel;
      const pips = [];
      for (let i = 0; i < u.maxLevel; i++) pips.push('<i class="' + (i < lvl ? 'on' : '') + '"></i>');
      const canAfford = cost != null && Prog.credits >= cost;
      rows.push(
        '<div class="upgrade-row" data-upgrade="' + u.id + '">' +
          '<div class="upgrade-head"><b>' + esc(u.label) + '</b><span class="upgrade-pips">' + pips.join('') + '</span></div>' +
          '<div class="upgrade-effect">' + esc(u.effect) + '</div>' +
          '<div class="upgrade-tradeoff">Trade-off: ' + esc(u.tradeoff) + '</div>' +
          '<button type="button" class="btn small upgrade-buy-btn" data-buy="' + u.id + '"' + (maxed || !canAfford ? ' disabled' : '') + '>' +
            (maxed ? 'MAX LEVEL' : (cost + ' credits')) + '</button>' +
        '</div>'
      );
    });
    const paints = LD.ProgressionStore.COSMETICS.map(function (c) {
      const unlocked = Prog.cosmeticUnlocked(c.id);
      const equipped = Prog.getPaint(vid) === c.id;
      return '<button type="button" class="paint-btn' + (equipped ? ' selected' : '') + '" data-paint="' + c.id + '"' + (unlocked ? '' : ' disabled') + '>' +
        esc(c.label) + (equipped ? ' ✓' : (unlocked ? '' : ' 🔒 ' + esc(c.unlock))) + '</button>';
    }).join('');
    wrap.innerHTML =
      '<div class="upgrade-grid">' + rows.join('') + '</div>' +
      '<div class="paint-row"><span class="paint-label">Paint</span>' + paints + '</div>' +
      '<p class="menu-hint">Upgrades affect the 3D simulator physics for this machine. Trade-offs are always applied.</p>';

    wrap.querySelectorAll('[data-buy]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const res = Prog.buyUpgrade(vid, btn.dataset.buy);
        if (!res.ok) {
          const msg = $('career-upgrade-msg');
          if (msg) msg.textContent = res.reason;
        }
        renderUpgrades();
        refreshHeader();
      });
    });
    wrap.querySelectorAll('[data-paint]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        Prog.setPaint(vid, btn.dataset.paint);
        renderUpgrades();
      });
    });
  }

  function renderAwards() {
    const wrap = $('career-awards');
    if (!wrap) return;
    const s = Prog.statsSummary();
    const achs = Prog.achievementList();
    const bestKeys = Object.keys(s.bestLaps);
    wrap.innerHTML =
      '<div class="awards-stats">' +
        '<div><span>Races</span><b>' + s.races + '</b></div>' +
        '<div><span>Wins</span><b>' + s.wins + '</b></div>' +
        '<div><span>Podiums</span><b>' + s.podiums + '</b></div>' +
        '<div><span>Win rate</span><b>' + s.winRate + '%</b></div>' +
        '<div><span>Distance</span><b>' + Math.round(s.distanceKm) + ' km</b></div>' +
        '<div><span>Top speed</span><b>' + Math.round(s.topSpeedKmh) + ' km/h</b></div>' +
        '<div><span>Best drift</span><b>' + s.driftBest + '</b></div>' +
        '<div><span>Championships</span><b>' + s.championshipsWon + '</b></div>' +
      '</div>' +
      '<div class="achievements-grid">' + achs.map(function (a) {
        return '<div class="achievement' + (a.unlocked ? ' unlocked' : '') + '"><b>' + esc(a.label) + '</b>' +
          '<span>' + esc(a.desc) + '</span><small>' + (a.unlocked ? 'UNLOCKED' : '+' + a.reward + ' credits') + '</small></div>';
      }).join('') + '</div>' +
      '<p class="menu-hint">' + (bestKeys.length ? 'Saved personal best laps: ' + bestKeys.length + ' (circuit/machine pairs).' : 'No best laps saved yet. Set one in Time Trial or any race.') + '</p>';
  }

  function renderAll() {
    refreshHeader();
    if (state.tab === 'modes') renderModes();
    else if (state.tab === 'upgrades') renderUpgrades();
    else if (state.tab === 'awards') renderAwards();
  }

  function setTab(tab) {
    state.tab = tab;
    ['modes', 'upgrades', 'awards'].forEach(function (t) {
      const btn = $('career-tab-' + t);
      if (btn) btn.classList.toggle('selected', t === tab);
      const panel = $('career-panel-' + t);
      if (panel) panel.classList.toggle('hidden', t !== tab);
    });
    renderAll();
  }

  function open(tab) {
    const root = $('race-modes');
    if (!root) return;
    ['home', 'race-setup', 'garage', 'catalogue'].forEach(function (id) {
      const el = $(id);
      if (el) el.classList.add('hidden');
    });
    root.classList.remove('hidden');
    state.open = true;
    setTab(tab || 'modes');
    fieldsForMode();
  }

  function close() {
    const root = $('race-modes');
    if (root) root.classList.add('hidden');
    state.open = false;
    const home = $('home');
    if (home) home.classList.remove('hidden');
    refreshHeader();
  }

  function startSelected() {
    if (!LD.SimBridge) return;
    const opts = {
      modeId: state.modeId,
      circuitIndex: Number(($('career-circuit') || {}).value || 0),
      laps: Number(($('career-laps') || {}).value || Modes.get(state.modeId).laps),
      aiCount: Number(($('career-ai') || {}).value),
      difficulty: (($('career-difficulty') || {}).value || 'normal'),
      vehicleId: currentVehicle()
    };
    if (!isFinite(opts.aiCount)) opts.aiCount = Modes.get(state.modeId).aiCount;
    state.open = false;
    LD.SimBridge.launch(opts);
  }

  function refresh() {
    refreshHeader();
    if (state.open) renderAll();
  }

  function wire() {
    const root = $('race-modes');
    if (!root) return;
    refreshHeader();
    const openModes = function (e) { if (e) e.preventDefault(); open('modes'); };
    ['home-modes-btn', 'garage-modes-btn'].forEach(function (id) {
      const b = $(id);
      if (b) b.addEventListener('click', openModes);
    });
    const back = $('career-back-btn');
    if (back) back.addEventListener('click', close);
    ['modes', 'upgrades', 'awards'].forEach(function (t) {
      const btn = $('career-tab-' + t);
      if (btn) btn.addEventListener('click', function () { setTab(t); });
    });
    const start = $('career-start-btn');
    if (start) start.addEventListener('click', startSelected);
    const circuitSelect = $('career-circuit');
    if (circuitSelect) circuitSelect.addEventListener('change', updateCircuitPreview);
    document.querySelectorAll('[data-back="home"]').forEach(function (b) {
      if (!b.closest('#race-modes')) b.addEventListener('click', function () {
        if (state.open) { state.open = false; root.classList.add('hidden'); }
      });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
  else wire();

  LD.CareerUI = { open: open, close: close, refresh: refresh, setTab: setTab, updateCircuitPreview: updateCircuitPreview };
})();
