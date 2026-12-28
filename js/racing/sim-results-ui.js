/* Lighting Dash — Phase 8 3D simulator results overlay (with rewards, achievements and championship table). */
(function () {
  'use strict';

  const $ = function (id) { return document.getElementById(id); };
  let handlers = {};

  function fmtTime(sec) {
    if (sec == null || !isFinite(sec)) return '--:--.---';
    const ms = Math.max(0, Math.round(sec * 1000));
    const m = Math.floor(ms / 60000);
    const s = Math.floor((ms % 60000) / 1000);
    const r = ms % 1000;
    return m + ':' + String(s).padStart(2, '0') + '.' + String(r).padStart(3, '0');
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function show(data, cb) {
    handlers = cb || {};
    const root = $('sim-results');
    if (!root) return;
    $('sim-results-title').textContent = data.title || (data.place === 1 ? 'Race won!' : 'Race complete');
    $('sim-results-place').textContent = data.placeText || ('P' + data.place);
    $('sim-results-sub').textContent = data.subtitle || '';

    const rewards = $('sim-results-rewards');
    if (rewards) {
      let html = '<div class="sim-reward-line"><b>+' + data.rewards.reward + ' credits</b>' +
        (data.rewards.achievementBonus ? ' <span class="sim-ach-bonus">+ ' + data.rewards.achievementBonus + ' achievement bonus</span>' : '') +
        ' · total ' + data.rewards.credits + ' credits</div>';
      if (data.rewards.newBestLap) html += '<div class="sim-reward-tag">NEW PERSONAL BEST LAP</div>';
      (data.rewards.newAchievements || []).forEach(function (a) {
        html += '<div class="sim-reward-tag ach">ACHIEVEMENT · ' + esc(a.label) + ' (+' + a.reward + ')</div>';
      });
      rewards.innerHTML = html;
    }

    const body = $('sim-results-body');
    if (body) {
      body.innerHTML = '';
      (data.rows || []).forEach(function (r) {
        const tr = document.createElement('tr');
        if (r.isPlayer) tr.className = 'you';
        if (r.eliminated) tr.className += ' eliminated';
        tr.innerHTML =
          '<td>' + r.place + (r.eliminated ? ' <span class="tag">OUT</span>' : '') + '</td>' +
          '<td>' + esc(r.name) + '</td>' +
          '<td>' + esc(r.vehicle) + '</td>' +
          '<td>' + (r.finished || r.eliminated ? fmtTime(r.time) : '~' + fmtTime(r.time)) + '</td>' +
          (data.hasPoints ? '<td>' + (r.points || 0) + '</td>' : '');
        body.appendChild(tr);
      });
      const table = body.closest('table');
      if (table) {
        let head = table.querySelector('thead tr');
        if (head) {
          head.innerHTML = '<th>Pos</th><th>Driver</th><th>Machine</th><th>Time</th>' + (data.hasPoints ? '<th>Pts</th>' : '');
        }
      }
    }

    const champ = $('sim-champ-standings');
    if (champ) {
      if (data.championship) {
        champ.classList.remove('hidden');
        let html = '<h3>Championship after round ' + data.championship.roundIndex + '/' + data.championship.rounds + '</h3><div class="sim-champ-grid">';
        data.championship.standings.forEach(function (s, i) {
          html += '<div class="sim-champ-row' + (s.isPlayer ? ' you' : '') + '"><span>' + (i + 1) + '. ' + esc(s.name) + '</span><b>' + s.points + ' pts</b></div>';
        });
        html += '</div>';
        if (data.championship.complete) {
          html += '<div class="sim-champ-done">CHAMPION: ' + esc(data.championship.champion) + '</div>';
        }
        champ.innerHTML = html;
      } else {
        champ.classList.add('hidden');
        champ.innerHTML = '';
      }
    }

    const next = $('sim-results-next');
    if (next) next.classList.toggle('hidden', !(data.showNext && handlers.onNext));
    const again = $('sim-results-again');
    if (again) again.classList.toggle('hidden', data.showAgain === false);
    root.classList.remove('hidden');
  }

  function hide() {
    const root = $('sim-results');
    if (root) root.classList.add('hidden');
  }

  function wire() {
    const next = $('sim-results-next');
    if (next) next.addEventListener('click', function () { hide(); if (handlers.onNext) handlers.onNext(); });
    const again = $('sim-results-again');
    if (again) again.addEventListener('click', function () { hide(); if (handlers.onAgain) handlers.onAgain(); });
    const home = $('sim-results-home');
    if (home) home.addEventListener('click', function () { hide(); if (handlers.onHome) handlers.onHome(); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
  else wire();

  LD.SimResultsUI = { show: show, hide: hide, formatTime: fmtTime };
})();
