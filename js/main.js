/* Lighting Dash — boot, menus, HUD and the main game loop. */
(function () {
  'use strict';

  const C = LD.CONFIG;
  const U = LD.Utils;
  const $ = function (id) { return document.getElementById(id); };

  const canvas = $('game');
  const sprites = LD.Sprites.build();
  const renderer = new LD.Renderer(canvas, sprites);
  const audio = new LD.Audio();
  const input = new LD.Input();
  const game = new LD.Game(renderer, audio);
  window.LD.game = game;

  const ui = {
    menu: $('menu'),
    hud: $('hud'),
    pause: $('pause'),
    results: $('results'),
    touch: $('touch'),
    countdown: $('countdown'),
    message: $('message'),
    soundBtn: $('sound-toggle'),
    hudLap: $('hud-lap'),
    hudPos: $('hud-pos'),
    hudTime: $('hud-time'),
    hudBest: $('hud-best'),
    hudLast: $('hud-last'),
    hudSpeed: $('hud-speed'),
    hudBoost: $('hud-boost-fill'),
    hudVehicle: $('hud-vehicle'),
    resultsTitle: $('results-title'),
    resultsPlace: $('results-place'),
    resultsSub: $('results-sub'),
    resultsBody: $('results-body')
  };

  let selectedVehicle = 'car';
  let selectedCircuit = 0;
  let attractZ = 0;
  let lastT = performance.now();
  let msgTimer = 0;
  let lastCountdownText = null;
  let muted = false;
  const hudCache = {};

  /* ---------- Saved best laps ---------- */
  function storageGet(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }
  function storageSet(key, val) {
    try { localStorage.setItem(key, val); } catch (e) { /* ignore */ }
  }
  function bestKey(circuitIndex, vehicle) {
    return 'lightingdash.best.' + LD.TRACKS[circuitIndex].id + '.' + vehicle;
  }
  function loadBest(circuitIndex, vehicle) {
    const raw = storageGet(bestKey(circuitIndex, vehicle));
    const n = raw ? parseFloat(raw) : NaN;
    return isFinite(n) ? n : null;
  }

  /* ---------- Menu cards ---------- */
  const circuitWrap = $('circuit-cards');
  LD.TRACKS.forEach(function (t, i) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'card' + (i === 0 ? ' selected' : '');
    btn.dataset.circuit = String(i);
    btn.innerHTML =
      '<span class="card-title">' + t.name + '</span>' +
      '<span class="card-desc">' + t.desc + '</span>' +
      '<span class="card-stats"><span class="tag">3 laps</span><span class="tag">5 rivals</span></span>' +
      '<span class="best-note" data-best="' + i + '"></span>';
    btn.addEventListener('click', function () { selectCircuit(i); });
    circuitWrap.appendChild(btn);
  });

  function updateBestNotes() {
    LD.TRACKS.forEach(function (t, i) {
      const note = circuitWrap.querySelector('[data-best="' + i + '"]');
      if (!note) return;
      const b = loadBest(i, selectedVehicle);
      note.textContent = b != null ? 'Best lap: ' + U.formatTime(b) : '';
    });
  }

  function selectCircuit(i) {
    selectedCircuit = i;
    circuitWrap.querySelectorAll('.card').forEach(function (c) {
      c.classList.toggle('selected', Number(c.dataset.circuit) === i);
    });
    if (game.phase === 'menu') {
      game.showAttract(i);
      attractZ = 0;
    }
  }

  const vehicleWrap = $('vehicle-cards');
  vehicleWrap.querySelectorAll('.card').forEach(function (card) {
    card.addEventListener('click', function () {
      selectedVehicle = card.dataset.vehicle;
      vehicleWrap.querySelectorAll('.card').forEach(function (c) {
        c.classList.toggle('selected', c === card);
      });
      updateBestNotes();
    });
  });
  vehicleWrap.querySelector('.card[data-vehicle="car"]').classList.add('selected');

  /* ---------- Sound ---------- */
  function setMuted(m) {
    muted = !!m;
    audio.setMuted(muted);
    ui.soundBtn.textContent = 'SOUND: ' + (muted ? 'OFF' : 'ON');
  }
  ui.soundBtn.addEventListener('click', function () {
    audio.unlock();
    setMuted(!muted);
  });

  /* ---------- Messages ---------- */
  function showMessage(text, good) {
    ui.message.textContent = text;
    ui.message.classList.add('show');
    ui.message.classList.toggle('good', !!good);
    clearTimeout(msgTimer);
    msgTimer = setTimeout(function () { ui.message.classList.remove('show'); }, 1900);
  }

  /* ---------- Race flow ---------- */
  function startRace() {
    audio.unlock();
    ui.menu.classList.add('hidden');
    ui.results.classList.add('hidden');
    ui.pause.classList.add('hidden');
    ui.hud.classList.remove('hidden');
    ui.touch.classList.toggle('hidden', !input.isTouch);
    ui.message.classList.remove('show');
    lastCountdownText = null;
    ui.countdown.classList.add('hidden');
    for (const k in hudCache) delete hudCache[k];
    game.startRace(selectedCircuit, selectedVehicle);
  }

  function goMenu() {
    game.paused = false;
    ui.menu.classList.remove('hidden');
    ui.hud.classList.add('hidden');
    ui.touch.classList.add('hidden');
    ui.pause.classList.add('hidden');
    ui.results.classList.add('hidden');
    ui.message.classList.remove('show');
    audio.silenceEngine();
    game.showAttract(selectedCircuit);
    attractZ = 0;
    lastCountdownText = null;
    ui.countdown.classList.add('hidden');
    updateBestNotes();
  }

  function pauseRace() {
    if (game.phase !== 'racing' && game.phase !== 'countdown') return;
    game.paused = true;
    ui.pause.classList.remove('hidden');
    audio.silenceEngine();
  }

  function resumeRace() {
    if (!game.paused) return;
    game.paused = false;
    ui.pause.classList.add('hidden');
  }

  $('start-btn').addEventListener('click', startRace);
  $('resume-btn').addEventListener('click', resumeRace);
  $('restart-btn').addEventListener('click', startRace);
  $('pause-menu-btn').addEventListener('click', goMenu);
  $('again-btn').addEventListener('click', startRace);
  $('results-menu-btn').addEventListener('click', goMenu);

  input.handlers.any = function () { audio.unlock(); };
  input.handlers.mute = function () { audio.unlock(); setMuted(!muted); };
  input.handlers.pause = function () {
    if (game.paused) resumeRace();
    else pauseRace();
  };
  input.handlers.enter = function () {
    if (game.phase === 'menu') startRace();
    else if (game.paused) resumeRace();
  };

  /* ---------- Results ---------- */
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function showResults(data) {
    audio.silenceEngine();
    ui.touch.classList.add('hidden');
    ui.resultsTitle.textContent = data.place === 1 ? 'Race won!' : 'Race complete';
    ui.resultsPlace.textContent = U.ordinal(data.place) + ' place';

    const vehicle = C.vehicles[selectedVehicle];
    let bestNote = 'Best lap ' + U.formatTime(data.bestLap != null ? data.bestLap * 1000 : NaN);
    if (data.bestLap != null) {
      const ms = Math.round(data.bestLap * 1000);
      const prev = loadBest(selectedCircuit, selectedVehicle);
      if (prev == null || ms < prev) {
        storageSet(bestKey(selectedCircuit, selectedVehicle), String(ms));
        bestNote += ' · NEW RECORD';
      }
    }
    ui.resultsSub.textContent = LD.TRACKS[selectedCircuit].name + ' · ' + vehicle.name + ' · ' + game.laps + ' laps · ' + bestNote;

    ui.resultsBody.innerHTML = '';
    data.standings.forEach(function (r) {
      const tr = document.createElement('tr');
      if (r.isPlayer) tr.className = 'you';
      let t;
      if (r.finished && r.finishTime != null) {
        t = U.formatTime(r.finishTime * 1000);
      } else {
        const remain = Math.max(0, game.raceLength - r.dist);
        t = '~' + U.formatTime((game.time + remain / Math.max(r.speed, 1500)) * 1000);
      }
      const rv = C.vehicles[r.vehicle];
      tr.innerHTML =
        '<td>' + r.finishOrder + '</td>' +
        '<td>' + escapeHtml(r.name) + '</td>' +
        '<td>' + rv.label + '</td>' +
        '<td>' + t + '</td>';
      ui.resultsBody.appendChild(tr);
    });

    ui.hud.classList.add('hidden');
    ui.results.classList.remove('hidden');
  }

  game.onEvent = function (type, data) {
    if (type === 'lap') {
      const timeText = U.formatTime(data.lapTime * 1000);
      if (data.final) showMessage('Final lap · ' + timeText, data.best);
      else showMessage('Lap ' + data.lap + ' · ' + timeText + (data.best ? ' · Best' : ''), data.best);
      audio.beep(data.best ? 1200 : 760, 0.14, 'triangle', 0.13);
    } else if (type === 'tick') {
      audio.beep(440, 0.12, 'square', 0.16);
    } else if (type === 'finish') {
      showResults(data);
    }
  };

  /* ---------- HUD ---------- */
  function setText(el, key, value) {
    if (hudCache[key] !== value) {
      hudCache[key] = value;
      el.textContent = value;
    }
  }

  function updateHUD() {
    const p = game.player;
    if (!p || !game.track) return;
    const L = game.track.length;
    const v = C.vehicles[game.vehicleKey];
    setText(ui.hudLap, 'lap', Math.min(game.laps, Math.floor(p.dist / L) + 1) + '/' + game.laps);
    setText(ui.hudPos, 'pos', game.rank + '/' + game.racers.length);
    setText(ui.hudTime, 'time', U.formatTime(game.time * 1000));
    setText(ui.hudBest, 'best', U.formatTime(p.bestLap != null ? p.bestLap * 1000 : NaN));
    setText(ui.hudLast, 'last', U.formatTime(p.lastLap != null ? p.lastLap * 1000 : NaN));
    setText(ui.hudSpeed, 'speed', String(Math.round(p.speed / C.speedKmhDivisor)));
    setText(ui.hudVehicle, 'vehicle', v.label);
    const bw = Math.round(p.boost * 100) + '%';
    if (hudCache.boost !== bw) {
      hudCache.boost = bw;
      ui.hudBoost.style.width = bw;
    }
  }

  function updateCountdown() {
    let text = '';
    let cls = 'countdown';
    if (game.phase === 'countdown') {
      text = String(Math.max(1, Math.ceil(game.countdown)));
    } else if (game.phase === 'racing' && game.goTimer > 0) {
      text = 'GO!';
      cls += ' go';
    }
    if (text !== lastCountdownText) {
      lastCountdownText = text;
      if (!text) {
        ui.countdown.classList.add('hidden');
      } else {
        ui.countdown.textContent = text;
        ui.countdown.className = cls;
      }
    }
  }

  /* ---------- Main loop ---------- */
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0.001, (now - lastT) / 1000));
    lastT = now;

    if (game.phase === 'menu') {
      attractZ = U.mod(attractZ + 5200 * dt, game.track.length);
      renderer.render(game.attractState(attractZ, selectedVehicle, dt));
      audio.silenceEngine();
      return;
    }

    const inp = input.getState();
    if (!game.paused) game.update(dt, inp);

    const st = game.getRenderState();
    renderer.render(st);
    updateHUD();
    updateCountdown();

    if (game.paused || game.phase === 'finished') {
      audio.silenceEngine();
    } else if (game.phase === 'racing' || game.phase === 'countdown') {
      audio.setEngine(st.speedPct, !!inp.accelerate, st.offroad, st.boosting);
    }
  }

  /* ---------- Boot ---------- */
  game.showAttract(selectedCircuit);
  attractZ = 0;
  updateBestNotes();
  requestAnimationFrame(frame);
})();
