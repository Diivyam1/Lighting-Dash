/* Lighting Dash — boot, screens (home, race setup, garage), HUD and the game loop. */
(function () {
  'use strict';

  const C = LD.CONFIG;
  const U = LD.Utils;
  const $ = function (id) { return document.getElementById(id); };

  const canvas = $('game');
  const sprites = LD.Sprites.build();
  const renderer = new LD.Renderer(canvas, sprites);
  const audio = LD.getAudio();
  const input = new LD.Input();
  const game = new LD.Game(renderer, audio);
  window.LD.game = game;

  const ui = {
    home: $('home'),
    raceSetup: $('race-setup'),
    garage: $('garage'),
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
    hudGear: $('hud-gear'),
    hudRpm: $('hud-rpm-fill'),
    hudBoost: $('hud-boost-fill'),
    hudVehicle: $('hud-vehicle'),
    homeMachine: $('home-machine'),
    homeCircuit: $('home-circuit'),
    setupMachine: $('setup-machine'),
    garageCanvas: $('garage-preview'),
    garageName: $('garage-name'),
    garageType: $('garage-type'),
    garageDesc: $('garage-desc'),
    garageStats: $('garage-stats'),
    garageCards: $('garage-cards'),
    resultsTitle: $('results-title'),
    resultsPlace: $('results-place'),
    resultsSub: $('results-sub'),
    resultsBody: $('results-body')
  };
  const garageCtx = ui.garageCanvas.getContext('2d');

  const trackDefs = C.tracks;
  let selectedVehicle = C.carModels[0];
  let selectedCircuit = Number(storageGet('lightingdash.circuit')) || 0;
  let currentScreen = 'home';
  let garageTab = 'cars';
  let attractZ = 0;
  let lastT = performance.now();
  let msgTimer = 0;
  let lastCountdownText = null;
  let muted = false;
  const hudCache = {};

  /* ---------- Saved best laps ---------- */
  function storageGet(key) {
    try { return (LD.PlayerStorage || localStorage).getItem(key); } catch (e) { return null; }
  }
  function storageSet(key, val) {
    try { (LD.PlayerStorage || localStorage).setItem(key, val); } catch (e) { /* ignore */ }
  }
  function bestKey(circuitIndex, modelId) {
    return 'lightingdash.best.long.' + trackDefs[circuitIndex].id + '.' + modelId;
  }
  function loadBest(circuitIndex, modelId) {
    const raw = storageGet(bestKey(circuitIndex, modelId));
    const n = raw ? parseFloat(raw) : NaN;
    return isFinite(n) ? n : null;
  }

  /* ---------- Circuit cards ---------- */
  const circuitWrap = $('circuit-cards');
  trackDefs.forEach(function (t, i) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'card track-card' + (i === selectedCircuit ? ' selected' : '');
    btn.dataset.circuit = String(i);
    btn.dataset.theme = t.theme;
    btn.innerHTML =
      '<canvas class="track-thumb" width="300" height="120" aria-label="' + t.name + ' circuit layout"></canvas>' +
      '<span class="card-title">' + t.name + '</span>' +
      '<span class="track-kind">' + t.kind + '</span>' +
      '<span class="card-desc">' + t.desc + '</span>' +
      '<span class="card-stats"><span class="tag">3 laps</span><span class="tag">5 rivals</span></span>' +
      '<span class="best-note" data-best="' + i + '"></span>';
    btn.addEventListener('click', function () { selectCircuit(i); });
    circuitWrap.appendChild(btn);
    if (LD.CircuitPreview) LD.CircuitPreview.draw(btn.querySelector('.track-thumb'), i);
  });

  function updateBestNotes() {
    trackDefs.forEach(function (t, i) {
      const note = circuitWrap.querySelector('[data-best="' + i + '"]');
      if (!note) return;
      const b = loadBest(i, selectedVehicle);
      note.textContent = b != null ? 'Best lap: ' + U.formatTime(b) : '';
    });
  }

  function selectCircuit(i) {
    selectedCircuit = i;
    storageSet('lightingdash.circuit', String(i));
    circuitWrap.querySelectorAll('.card').forEach(function (c) {
      c.classList.toggle('selected', Number(c.dataset.circuit) === i);
    });
    if (LD.CareerUI && LD.CareerUI.updateCircuitPreview) LD.CareerUI.updateCircuitPreview();
    ui.homeCircuit.textContent = trackDefs[i].name;
    if (game.phase === 'menu') {
      game.showAttract(i);
      attractZ = 0;
    }
  }

  /* ---------- Garage ---------- */
  function modelList(tab) {
    return tab === 'bikes' ? C.bikeModels : C.carModels;
  }

  function renderGarageCards() {
    ui.garageCards.innerHTML = '';
    modelList(garageTab).forEach(function (id) {
      const m = C.vehicles[id];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'card model-card' + (id === selectedVehicle ? ' selected' : '');
      btn.dataset.model = id;
      btn.innerHTML =
        '<span class="card-title">' + m.name + '</span>' +
        '<span class="card-desc">' + m.desc + '</span>' +
        '<span class="card-stats">' +
          '<span class="tag">' + m.maxSpeedKmh + ' km/h</span>' +
          '<span class="tag">0–100 ' + accelTimeText(m) + '</span>' +
          '<span class="tag">' + (m.type === 'car' ? 'Car' : 'Bike') + '</span>' +
        '</span>';
      btn.addEventListener('click', function () { selectModel(id); });
      ui.garageCards.appendChild(btn);
    });
  }

  /* Rough 0-100 km/h estimate from traction and power for the garage cards. */
  function accelTimeText(m) {
    const g = C.gravity;
    const v100 = 100 / 3.6;
    const tract = m.traction * g;
    const powerLim = m.power / (m.mass * 24);
    const a = Math.min(tract, powerLim) * 0.82;
    const t = v100 / Math.max(a, 1) + (m.shiftTime || 0) * 3;
    return t.toFixed(1) + 's';
  }

  function updateGarageInfo() {
    const m = C.vehicles[selectedVehicle];
    ui.garageName.textContent = m.name;
    ui.garageType.textContent = m.label;
    ui.garageDesc.textContent = m.desc;
    const labels = [['speed', 'Top speed'], ['accel', 'Acceleration'], ['handling', 'Handling'], ['brakes', 'Brakes'], ['offroad', 'Off-road']];
    let html = '';
    labels.forEach(function (pair) {
      const val = m.stats[pair[0]] || 0;
      html +=
        '<div class="stat-row"><span class="stat-label">' + pair[1] + '</span>' +
        '<span class="stat-bar"><i style="width:' + val + '%"></i></span>' +
        '<span class="stat-val">' + val + '</span></div>';
    });
    ui.garageStats.innerHTML = html;
  }

  function selectModel(id) {
    selectedVehicle = id;
    garageTab = C.vehicles[id].type === 'bike' ? 'bikes' : 'cars';
    ui.garageCards.querySelectorAll('.model-card').forEach(function (c) {
      c.classList.toggle('selected', c.dataset.model === id);
    });
    document.querySelectorAll('.tab-btn').forEach(function (b) {
      b.classList.toggle('selected', b.dataset.tab === garageTab);
    });
    updateGarageInfo();
    updateSummaries();
    updateBestNotes();
  }

  function updateSummaries() {
    const m = C.vehicles[selectedVehicle];
    ui.homeMachine.textContent = m.name + ' · ' + m.label;
    ui.setupMachine.textContent = m.name + ' · ' + m.label;
    ui.homeCircuit.textContent = trackDefs[selectedCircuit].name;
  }

  function openGarage() {
    garageTab = C.vehicles[selectedVehicle].type === 'bike' ? 'bikes' : 'cars';
    document.querySelectorAll('.tab-btn').forEach(function (b) {
      b.classList.toggle('selected', b.dataset.tab === garageTab);
    });
    renderGarageCards();
    updateGarageInfo();
    showScreen('garage');
  }

  document.querySelectorAll('.tab-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      garageTab = btn.dataset.tab;
      document.querySelectorAll('.tab-btn').forEach(function (b) {
        b.classList.toggle('selected', b === btn);
      });
      renderGarageCards();
    });
  });

  /* Draw the selected machine big in the garage preview. */
  function renderGaragePreview(now) {
    const model = C.vehicles[selectedVehicle];
    const ctx = garageCtx;
    const W = ui.garageCanvas.width, H = ui.garageCanvas.height;

    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0b0524');
    g.addColorStop(0.62, '#25104e');
    g.addColorStop(1, '#090414');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    /* Neon floor grid */
    ctx.strokeStyle = 'rgba(125, 227, 255, 0.14)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 7; i++) {
      const y = H * 0.72 + i * i * 2.2;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
    for (let i = -6; i <= 6; i++) {
      ctx.beginPath();
      ctx.moveTo(W / 2 + i * 34, H * 0.7);
      ctx.lineTo(W / 2 + i * 96, H);
      ctx.stroke();
    }

    /* Glow */
    const glow = ctx.createRadialGradient(W / 2, H * 0.58, 10, W / 2, H * 0.58, W * 0.42);
    glow.addColorStop(0, 'rgba(255, 46, 136, 0.35)');
    glow.addColorStop(1, 'rgba(255, 46, 136, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    /* Stage light rings */
    ctx.strokeStyle = 'rgba(34, 227, 255, 0.3)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(W / 2, H * 0.85, W * 0.32, H * 0.07, 0, 0, Math.PI * 2);
    ctx.stroke();

    /* The machine */
    const isBike = model.type === 'bike';
    const designW = isBike ? 220 : 260;
    const designH = isBike ? 200 : 180;
    const bob = Math.sin(now / 650) * 3;
    const destH = H * 0.66;
    const destW = destH * designW / designH;
    ctx.save();
    ctx.translate(W / 2, H * 0.88 + bob);
    ctx.scale(destW / designW, destH / designH);
    ctx.translate(-designW / 2, -designH);
    const opts = { style: model.style, flame: 0, time: now / 1000, speedPct: 0 };
    if (isBike) LD.VehicleArt.drawBike(ctx, model.colors, opts);
    else LD.VehicleArt.drawCar(ctx, model.colors, opts);
    ctx.restore();
  }

  /* ---------- Screens ---------- */
  function showScreen(name) {
    currentScreen = name;
    ui.home.classList.toggle('hidden', name !== 'home');
    ui.raceSetup.classList.toggle('hidden', name !== 'race');
    ui.garage.classList.toggle('hidden', name !== 'garage');
    ui.results.classList.add('hidden');
    ui.pause.classList.add('hidden');
    ui.hud.classList.add('hidden');
    ui.touch.classList.add('hidden');
    ui.message.classList.remove('show');
    ui.countdown.classList.add('hidden');
    lastCountdownText = null;
    if (name === 'garage') renderGarageCards();
    updateSummaries();
    updateBestNotes();
    if (game.phase === 'menu') {
      game.showAttract(selectedCircuit);
    }
  }

  $('home-race-btn').addEventListener('click', function () { showScreen('race'); });
  $('home-garage-btn').addEventListener('click', openGarage);
  $('setup-garage-btn').addEventListener('click', openGarage);
  $('garage-select-btn').addEventListener('click', function () { showScreen('race'); });
  document.querySelectorAll('[data-back="home"]').forEach(function (btn) {
    btn.addEventListener('click', function () { showScreen('home'); });
  });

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
    ui.home.classList.add('hidden');
    ui.raceSetup.classList.add('hidden');
    ui.garage.classList.add('hidden');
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

  function goHome() {
    game.paused = false;
    audio.stopRace();
    if (game.phase !== 'menu') game.showAttract(selectedCircuit);
    attractZ = 0;
    showScreen('home');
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
  function pauseAction(classic, action) {
    if (!LD.simApp?.active) return classic();
    ui.pause.classList.add('hidden');
    if (action === 'home') return LD.SimBridge.exitToHome();
    if (action === 'restart') {
      const opts = LD.SimBridge.getSession()?.options;
      LD.simApp.stop();
      return LD.SimBridge.launch(opts);
    }
    LD.simApp._handleAction('pause');
  }
  $('resume-btn').addEventListener('click', () => pauseAction(resumeRace,'resume'));
  $('restart-btn').addEventListener('click', () => pauseAction(startRace,'restart'));
  $('pause-menu-btn').addEventListener('click', () => pauseAction(goHome,'home'));
  $('again-btn').addEventListener('click', startRace);
  $('results-menu-btn').addEventListener('click', goHome);

  input.handlers.any = function () { audio.unlock(); };
  input.handlers.mute = function () { audio.unlock(); setMuted(!muted); };
  input.handlers.pause = function () {
    if (document.hidden && game.phase === 'menu') return;
    if (game.paused) resumeRace();
    else if (game.phase === 'racing' || game.phase === 'countdown') pauseRace();
    else if (game.phase === 'menu' && currentScreen !== 'home') showScreen('home');
  };
  input.handlers.enter = function () {
    if (game.phase === 'menu') {
      if (currentScreen === 'home') showScreen('race');
      else if (currentScreen === 'race') startRace();
    } else if (game.paused) {
      resumeRace();
    }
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

    const model = C.vehicles[selectedVehicle];
    let bestNote = 'Best lap ' + U.formatTime(data.bestLap != null ? data.bestLap * 1000 : NaN);
    if (data.bestLap != null) {
      const ms = Math.round(data.bestLap * 1000);
      const prev = loadBest(selectedCircuit, selectedVehicle);
      if (prev == null || ms < prev) {
        storageSet(bestKey(selectedCircuit, selectedVehicle), String(ms));
        bestNote += ' · NEW RECORD';
      }
    }
    ui.resultsSub.textContent = trackDefs[selectedCircuit].name + ' · ' + model.name + ' · ' + game.laps + ' laps · ' + bestNote;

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
      const rv = C.vehicles[r.modelId] || C.vehicles[selectedVehicle];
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
    } else if (type === 'shift') {
      audio.beep(260, 0.05, 'square', 0.05);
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
    const model = C.vehicles[game.vehicleKey];
    setText(ui.hudLap, 'lap', Math.min(game.laps, Math.floor(p.dist / L) + 1) + '/' + game.laps);
    setText(ui.hudPos, 'pos', game.rank + '/' + game.racers.length);
    setText(ui.hudTime, 'time', U.formatTime(game.time * 1000));
    setText(ui.hudBest, 'best', U.formatTime(p.bestLap != null ? p.bestLap * 1000 : NaN));
    setText(ui.hudLast, 'last', U.formatTime(p.lastLap != null ? p.lastLap * 1000 : NaN));
    setText(ui.hudSpeed, 'speed', String(Math.round(Math.abs(p.speed) / C.speedKmhDivisor)));
    setText(ui.hudGear, 'gear', p.gear === -1 ? 'R' : String(p.gear + 1));
    setText(ui.hudVehicle, 'vehicle', model.name.toUpperCase());

    const rpmPct = Math.round(U.clamp(p.rpm / model.redlineRpm, 0, 1.05) * 100);
    if (hudCache.rpm !== rpmPct) {
      hudCache.rpm = rpmPct;
      ui.hudRpm.style.width = Math.min(100, rpmPct) + '%';
      ui.hudRpm.classList.toggle('redline', rpmPct > 90);
    }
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
      if (LD.simApp?.active || !ui.home.classList.contains('hidden')) return;
      attractZ = U.mod(attractZ + 5200 * dt, game.track.length);
      renderer.render(game.attractState(attractZ, selectedVehicle, dt));
      audio.silenceEngine();
      if (currentScreen === 'garage') renderGaragePreview(now);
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
      audio.setEngine(st.rpmPct, !!inp.accelerate, st.offroad, st.boosting);
    }
  }

  $('open-settings').onclick = () => {
    LD.simApp._syncDrawerValues();
    $('sim-drawer').classList.remove('hidden');
  };
  $('home').addEventListener('click', e => {
    if (!e.target.closest('#open-settings')) $('sim-drawer').classList.add('hidden');
  });
  $('career-circuit').addEventListener('change', e => selectCircuit(Number(e.target.value)));
  /* ---------- Boot ---------- */
  updateSummaries();
  game.showAttract(selectedCircuit);
  attractZ = 0;
  updateBestNotes();
  showScreen('home');
  requestAnimationFrame(frame);
})();
