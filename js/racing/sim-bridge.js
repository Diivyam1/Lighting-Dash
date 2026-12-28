/* Lighting Dash — Phase 8 integration bridge for the 3D simulator.
 *
 * Hooks the shared race-rules engine, gameplay modes, AI field/skill styles,
 * progression rewards, Phase 6 audio and Phase 7 weather into the existing
 * SimulatorApp without duplicating the race engine.
 */
(function () {
  'use strict';

  window.LD = window.LD || {};

  const Modes = LD.RaceModes;
  const Prog = LD.Progression;
  const clamp = function (v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); };

  let session = null;
  let patched = false;

  const $ = function (id) { return document.getElementById(id); };

  function simApp() { return LD.simApp || null; }

  function selectedVehicle() {
    const card = document.querySelector('#garage-cards .model-card.selected');
    if (card && card.dataset.model) return card.dataset.model;
    const label = $('home-machine');
    if (label) {
      const txt = label.textContent || '';
      const C = LD.CONFIG;
      const match = Object.keys(C.vehicles).find(function (k) { return txt.indexOf(C.vehicles[k].name) === 0; });
      if (match) return match;
    }
    return 'vortex-gt';
  }

  function selectedCircuit() {
    const card = document.querySelector('#circuit-cards .track-card.selected');
    return card ? Number(card.dataset.circuit) || 0 : 0;
  }

  function circuitName(index) {
    const t = LD.CONFIG.tracks[index] || LD.CONFIG.tracks[0];
    return t ? t.name : 'Circuit';
  }

  function vehicleName(id) {
    const p = LD.Sim && LD.Sim.VEHICLES && LD.Sim.VEHICLES.PROFILES ? LD.Sim.VEHICLES.PROFILES[id] : null;
    if (p) return p.name;
    if (LD.VehicleRegistry) {
      const r = LD.VehicleRegistry.get(id);
      if (r && r.name && r.id === id) return r.name;
    }
    return id || 'Vehicle';
  }

  function newChampionship(cfg) {
    return { roundIndex: 0, rounds: cfg.rounds || 6, points: {}, complete: false, champion: null };
  }

  function modeMessage(text, kind, ms) {
    const el = $('sim-mode-msg');
    if (!el) return;
    el.textContent = text;
    el.className = 'sim-mode-msg show' + (kind ? ' ' + kind : '');
    clearTimeout(modeMessage._timer);
    modeMessage._timer = setTimeout(function () { el.classList.remove('show'); }, ms || 2200);
  }

  function updateModeBadge(cfg) {
    const badge = $('sim-mode-badge');
    if (badge) badge.textContent = 'MODE: ' + cfg.modeName.toUpperCase() + ' · ' + cfg.laps + ' LAPS · ' + cfg.difficulty.toUpperCase();
    const credits = $('sim-credits');
    if (credits) credits.textContent = 'CREDITS: ' + Prog.credits;
  }

  /* Recolours the player mesh when a cosmetic paint is equipped. */
  function applyPaint(mesh, oldColors, newColors) {
    if (!mesh || !mesh.root || !oldColors || !newColors) return;
    const THREEColor = (mesh.root.material && mesh.root.material.color && mesh.root.material.color.constructor) || null;
    const oldHex = new Set();
    ['body', 'dark', 'accent'].forEach(function (k) {
      if (oldColors[k]) oldHex.add(String(oldColors[k]).toLowerCase().replace('#', ''));
    });
    const replacements = { body: newColors.body, dark: newColors.dark, accent: newColors.accent };
    mesh.root.traverse(function (o) {
      if (!o.isMesh || !o.material || !o.material.color) return;
      const hex = o.material.color.getHexString().toLowerCase();
      if (oldColors.body && hex === String(oldColors.body).toLowerCase().replace('#', '')) {
        if (THREEColor) o.material.color.set(replacements.body);
      } else if (oldColors.dark && hex === String(oldColors.dark).toLowerCase().replace('#', '')) {
        if (THREEColor) o.material.color.set(replacements.dark);
      } else if (oldColors.accent && hex === String(oldColors.accent).toLowerCase().replace('#', '')) {
        if (THREEColor) o.material.color.set(replacements.accent);
      }
    });
  }

  function removeEntity(app, ent) {
    const i = app.world.entities.indexOf(ent);
    if (i >= 0) app.world.entities.splice(i, 1);
    app.world.entityMap.delete(ent.id);
    try { if (app.world.bridge && app.world.bridge.removeBody) app.world.bridge.removeBody(ent.id); } catch (e) { /* ignore */ }
    const mesh = app.meshes.get(ent.id);
    if (mesh && mesh.root && mesh.root.parent) mesh.root.parent.remove(mesh.root);
    app.meshes.delete(ent.id);
  }

  function beginSession(app, cfg, vehicleId, options) {
    const pEnt = app.playerEntity;
    if (!pEnt) return;
    /* Configurable race length: the original app always defaulted to 3 laps. */
    app.laps = cfg.laps;
    const baseProfile = pEnt.profile;

    /* Progression upgrades + mode rules + equipped cosmetic paint. */
    let profile = Prog.applyUpgrades(baseProfile, vehicleId);
    profile = Modes.applyModeToProfile(profile, cfg);
    const paintId = Prog.getPaint(vehicleId);
    const paint = Prog.cosmeticColors(paintId);
    if (paint) profile.colors = Object.assign({}, profile.colors, paint);
    pEnt.profile = profile;
    pEnt.totalMass = profile.totalMass;
    applyPaint(app.meshes.get('player'), baseProfile.colors, profile.colors);

    /* Configurable AI field: trim extra rivals, apply difficulty and driving styles. */
    const aiEnts = app.world.entities.filter(function (e) { return !e.isPlayer; });
    for (let i = cfg.aiCount; i < aiEnts.length; i++) removeEntity(app, aiEnts[i]);
    const kept = aiEnts.slice(0, cfg.aiCount);
    kept.forEach(function (ent, i) {
      const style = Modes.AI_STYLES[i % Modes.AI_STYLES.length];
      const base = ent.aiDef || { skill: 0.9, latBias: 0 };
      ent.aiDef = Object.assign({}, base, {
        skill: clamp(base.skill * cfg.skillMul, 0.45, 0.995),
        style: style.id,
        brakeCautious: style.brakeCautious,
        overtakeAggro: style.overtakeAggro * cfg.aggression,
        latBias: clamp(base.latBias * style.latBiasMul, -3.2, 3.2)
      });
    });

    const director = new LD.RaceDirector(cfg, app.trackData);
    director.attach(app.world.entities, pEnt);

    const envId = LD.Scene3D && LD.Scene3D.Environment ? LD.Scene3D.Environment.identityFor(app.trackData.def) : { wetness: 0, rain: 0, crowd: 0.3, pit: 0 };

    session = {
      app: app,
      cfg: cfg,
      options: Object.assign({}, options || {}),
      director: director,
      championship: (cfg.rules.championship && options && options.championship) || null,
      resultsShown: false,
      topSpeedKmh: 0,
      lastNow: performance.now(),
      wrongWayWarnAt: 0,
      drift: null,
      envIdentity: envId
    };

    /* Audio: vehicle-specific profile, environment and clean start. */
    const audio = LD.getAudio();
    if (audio) {
      audio.setVehicle(profile);
      audio._richMode = true;
      audio.startRace();
      audio.setInterior(app.controls.settings.cameraMode === LD.Sim.CONSTANTS.CAMERA_MODE.COCKPIT);
      audio.setEnvironment({
        surface: envId.wetness > 0.55 ? 'wet' : 'asphalt',
        wetness: envId.wetness || 0,
        rain: cfg.rules.timeTrial ? 0.4 * (envId.rain || 0) : (envId.rain || 0),
        crowd: cfg.rules.timeTrial ? (envId.crowd || 0) * 0.3 : (envId.crowd || 0),
        pit: envId.pit || 0
      });
    }

    /* Phase 7 material polish + weather environment reference. */
    if (LD.GraphicsUI && LD.GraphicsUI.upgradeVehicleMaterials) LD.GraphicsUI.upgradeVehicleMaterials(app);
    app.environment = app.sceneMgr.environment;

    updateModeBadge(cfg);
    const driftEl = $('sim-drift');
    if (driftEl) driftEl.classList.toggle('hidden', !cfg.rules.drifting);
    if (cfg.rules.timeTrial) modeMessage('TIME TRIAL · chase your best lap', '', 2200);
    if (cfg.rules.elimination) modeMessage('ELIMINATION · last place is out every ' + (cfg.eliminateEverySec || 20) + ' s', '', 2600);
    if (cfg.modeId === 'endurance') modeMessage('ENDURANCE · ' + cfg.laps + ' laps · higher fuel and tyre wear', '', 2600);
  }

  function updateAudio(app, pEnt, tel) {
    const audio = LD.getAudio();
    if (!audio || !audio.ctx || !pEnt) return;
    const interior = app.controls.settings.cameraMode === LD.Sim.CONSTANTS.CAMERA_MODE.COCKPIT;
    audio.setInterior(interior);
    if (tel) {
      let slip = 0;
      if (tel.wheels) {
        tel.wheels.forEach(function (w) {
          slip = Math.max(slip, clamp(Math.abs(w.slipRatio || 0) * 1.3, 0, 1));
          if (w.skid) slip = Math.max(slip, clamp(w.skid, 0, 1));
        });
      }
      const maxKmh = Math.max(80, pEnt.profile.maxSpeedKmh || 300);
      audio.updateDrive({
        rpmPct: tel.rpmFrac,
        rpm: tel.rpm,
        redlineRpm: tel.redlineRpm,
        throttle: app.controls.throttleVal,
        braking: app.controls.brakeVal,
        gear: tel.gear,
        speedPct: clamp(tel.speedKmh / maxKmh, 0, 1.25),
        slip: slip,
        boosting: !!tel.nitroActive,
        overRev: !!tel.overRev,
        limiterCut: !!tel.limiterCut
      });
    }
    const pose = pEnt.currPose || {
      x: pEnt.body.position.x, z: pEnt.body.position.z, yaw: pEnt.body.yaw
    };
    const opponents = app.world.entities.filter(function (e) { return !e.isPlayer; }).map(function (e) {
      const p = e.currPose || { x: e.body.position.x, z: e.body.position.z };
      return {
        id: e.id, x: p.x, z: p.z,
        speed: Math.abs(e.dyn.speedMs || 0),
        gear: e.dyn.drivetrain ? e.dyn.drivetrain.gear : 2,
        profileId: LD.VehicleRegistry ? LD.VehicleRegistry.audioProfileFor(e.vehicleId) : null
      };
    });
    audio.updateOpponents(opponents, {
      x: pose.x, z: pose.z, yaw: pose.yaw,
      speed: Math.abs(pEnt.dyn.speedMs || 0),
      interior: interior
    });
  }

  function finalizeRace(app) {
    if (!session || session.resultsShown) return;
    const pEnt = app.playerEntity;
    const cfg = session.cfg;
    session.resultsShown = true;

    let res;
    try {
      res = session.director.computeResults(app.world.entities, pEnt, app.raceTime);
    } catch (e) {
      res = {
        place: session.director.playerPlace(app.world.entities, pEnt) || 1,
        bestLap: pEnt.progress ? pEnt.progress.bestLap : null,
        driftScore: 0, standings: session.director.standings(app.world.entities)
      };
    }

    /* Championship points. */
    let champData = null;
    let championshipWon = false;
    let showNext = false;
    if (cfg.rules.championship && session.championship) {
      const ch = session.championship;
      res.standings.forEach(function (row) {
        if (row.points == null) row.points = Modes.pointsFor(row.place, 'championship');
        ch.points[row.name] = (ch.points[row.name] || 0) + row.points;
      });
      ch.roundIndex = Math.min(ch.rounds, ch.roundIndex + 1);
      const table = Object.keys(ch.points).map(function (name) {
        return { name: name, points: ch.points[name], isPlayer: name === 'YOU' };
      }).sort(function (a, b) { return b.points - a.points; });
      ch.complete = ch.roundIndex >= ch.rounds;
      ch.champion = ch.complete && table.length ? table[0].name : null;
      championshipWon = ch.complete && ch.champion === 'YOU';
      showNext = !ch.complete;
      champData = { roundIndex: ch.roundIndex, rounds: ch.rounds, standings: table, complete: ch.complete, champion: ch.champion };
      session.championshipTable = table;
    }

    const circuitId = app.trackData.def.id;
    const rewardInfo = Prog.recordRace({
      mode: cfg.modeId,
      place: res.place,
      laps: cfg.laps,
      circuitId: circuitId,
      vehicleId: app.vehicleId,
      bestLapMs: res.bestLap ? Math.round(res.bestLap * 1000) : null,
      topSpeedKmh: Math.round(session.topSpeedKmh),
      driftScore: res.driftScore,
      damageOverall: pEnt.damage ? pEnt.damage.overall : 0,
      distanceKm: (app.trackData.length * cfg.laps) / 1000,
      championshipWon: championshipWon
    });
    updateModeBadge(cfg);
    const credits = $('sim-credits');
    if (credits) credits.textContent = 'CREDITS: ' + Prog.credits;

    const rows = res.standings.map(function (row) {
      const ent = app.world.entities.find(function (e) { return e.id === row.id; });
      const st = ent ? session.director.stateOf(ent) : null;
      return {
        place: row.place,
        name: row.name,
        vehicle: vehicleName(row.vehicleId || (ent && ent.vehicleId)),
        time: row.finishTime,
        points: cfg.rules.championship ? (ent && ent.isPlayer ? row.points : (session.championship ? Modes.pointsFor(row.place, 'championship') : 0)) : 0,
        eliminated: !!(st && st.eliminated),
        isPlayer: row.isPlayer
      };
    });

    const playerRow = rows.find(function (r) { return r.isPlayer; });
    const eliminated = !!(playerRow && playerRow.eliminated);
    const placeText = eliminated ? 'ELIMINATED' : ('P' + res.place + ' / ' + rows.length);
    const title = eliminated ? 'Eliminated' : (res.place === 1 ? (champData && champData.complete ? 'Champion!' : 'Race won!') : 'Race complete');
    const bestLapText = res.bestLap ? ' · best lap ' + LD.SimResultsUI.formatTime(res.bestLap) : '';
    const driftText = cfg.rules.drifting ? ' · drift score ' + (res.driftScore || 0) : '';
    const sub = cfg.modeName + ' · ' + circuitName(cfg.circuitIndex) + ' · ' + vehicleName(app.vehicleId) + ' · ' + cfg.laps + ' laps' + bestLapText + driftText;

    const audio = LD.getAudio();
    if (audio) {
      audio.stopRace();
      audio.jingle();
    }

    const baseOptions = Object.assign({}, session.options, {
      modeId: cfg.modeId, laps: cfg.laps, aiCount: cfg.aiCount, difficulty: cfg.difficulty,
      vehicleId: app.vehicleId, circuitIndex: cfg.circuitIndex
    });

    LD.SimResultsUI.show({
      title: title,
      placeText: placeText,
      place: res.place,
      subtitle: sub,
      rows: rows,
      hasPoints: !!cfg.rules.championship,
      rewards: rewardInfo,
      championship: champData,
      showNext: showNext,
      showAgain: !cfg.rules.championship || (champData && champData.complete)
    }, {
      onNext: function () {
        if (!session || !session.championship || !session.championshipTable) return;
        const ch = session.championship;
        if (ch.complete) return;
        const nextCircuit = ch.roundIndex % LD.CONFIG.tracks.length;
        launchRace(Object.assign({}, baseOptions, { modeId: 'championship', circuitIndex: nextCircuit, championship: ch }));
      },
      onAgain: function () {
        if (cfg.rules.championship) {
          launchRace(Object.assign({}, baseOptions, { modeId: 'championship', circuitIndex: 0, championship: newChampionship(cfg) }));
        } else {
          launchRace(Object.assign({}, baseOptions, { championship: null }));
        }
      },
      onHome: function () { exitToHome(app); }
    });
  }

  function handleDirectorEvents(app, events) {
    const cfg = session.cfg;
    if (!events) return;
    if (events.wrongWay && app.raceTime - session.wrongWayWarnAt > 1.4) {
      session.wrongWayWarnAt = app.raceTime;
      modeMessage('WRONG WAY! TURN AROUND', 'warn', 1500);
      const audio = LD.getAudio();
      if (audio && audio.ctx) audio.beep(220, 0.16, 'square', 0.1);
    }
    if (events.eliminated && events.eliminated.length) {
      events.eliminated.forEach(function (victim) {
        modeMessage(victim.isPlayer ? 'ELIMINATED' : victim.name.toUpperCase() + ' ELIMINATED', 'warn', 2400);
      });
      if (events.playerEliminated) {
        app.phase = 'finished';
      }
    }
    if (events.drift) {
      session.drift = events.drift;
      const el = $('sim-drift');
      if (el) el.textContent = 'DRIFT ' + events.drift.score + ' · x' + events.drift.combo + ' · ' + Math.round(events.drift.angleDeg) + '°';
    }
  }

  function sessionUpdate(app) {
    const now = performance.now();
    const dt = clamp((now - session.lastNow) / 1000, 0.001, 0.05);
    session.lastNow = now;
    if (!app.active) return;
    if (app.paused) {
      const a = LD.getAudio();
      if (a && a.silenceEngine) a.silenceEngine();
      return;
    }
    const pEnt = app.playerEntity;
    if (!pEnt) return;
    if (session.resultsShown) { /* result overlay visible: weather only */ }
    if (session.resultsShown) return;
    const trackLen = (app.trackData && app.trackData.length) || 1500;

    /* Phase 7 weather particles follow the camera. */
    if (app.environment && app.environment.update) {
      const sp = clamp(Math.abs(pEnt.dyn.speedMs || 0) / 80, 0, 1);
      app.environment.update(dt, app.sceneMgr.camera.position, { speedPct: sp });
    }

    if (app.phase !== 'racing' && app.phase !== 'countdown' && app.phase !== 'finished') return;

    let tel = null;
    try {
      tel = app.world.getTelemetry(pEnt, { ruleset: app.controls.settings.ruleset });
    } catch (e) { /* ignore */ }
    updateAudio(app, pEnt, tel);

    if (app.phase === 'racing' && !session.resultsShown) {
      if (tel) session.topSpeedKmh = Math.max(session.topSpeedKmh, tel.speedKmh || 0);
      let events;
      try {
        events = session.director.update(dt, app.world.entities, pEnt, app.raceTime, app.phase);
      } catch (e) {
        events = null;
      }
      handleDirectorEvents(app, events);
      if (app.phase === 'finished') finalizeRace(app);
    } else if (app.phase === 'finished' && !session.resultsShown) {
      finalizeRace(app);
    }
  }

  function exitToHome(app) {
    app = app || simApp();
    const audio = LD.getAudio();
    if (audio) audio.stopRace();
    LD.SimResultsUI.hide();
    if (app) {
      try { app.stop(); } catch (e) { /* ignore */ }
    }
    ['hud-3d', 'hud-3d-pills', 'sim-drawer', 'sim-results', 'race-modes', 'catalogue'].forEach(function (id) {
      const el = $(id);
      if (el) el.classList.add('hidden');
    });
    const home = $('home');
    if (home) home.classList.remove('hidden');
    if (LD.CareerUI && LD.CareerUI.refresh) LD.CareerUI.refresh();
  }

  function launchRace(opts) {
    const app = simApp();
    if (!app) return Promise.resolve(false);
    opts = opts || {};
    const modeId = opts.modeId || 'quick';
    const circuitIndex = opts.circuitIndex != null ? opts.circuitIndex : selectedCircuit();
    const vehicleId = opts.vehicleId || selectedVehicle();
    let championship = opts.championship || null;
    if (modeId === 'championship' && !championship) championship = newChampionship(Modes.get('championship'));
    const pass = Object.assign({}, opts, { modeId: modeId, circuitIndex: circuitIndex, championship: championship });
    ['home', 'race-setup', 'garage', 'results', 'pause', 'hud', 'catalogue', 'race-modes', 'sim-results', 'audio-settings'].forEach(function (id) {
      const el = $(id);
      if (el) el.classList.add('hidden');
    });
    const audio = LD.getAudio();
    if (audio) audio.unlock();
    return Promise.resolve(app.startRace(circuitIndex, vehicleId, pass));
  }

  /* An AI that slid off the road steers back to the racing surface. */
  function recoverSteer(app, entity) {
    const trackData = app.trackData;
    if (!trackData || !trackData.findNearest) return null;
    const n = trackData.findNearest(entity.body.position.x, entity.body.position.z);
    const look = trackData.samples[(n.index + 5) % trackData.count];
    const desired = Math.atan2(look.x - entity.body.position.x, look.z - entity.body.position.z);
    let err = desired - entity.body.yaw;
    while (err > Math.PI) err -= Math.PI * 2;
    while (err < -Math.PI) err += Math.PI * 2;
    return clamp(err * 2.4, -1, 1);
  }

  function installPatches() {
    if (patched) return;
    const App = LD.SimApp && LD.SimApp.SimulatorApp;
    if (!App || !App.prototype) return;
    patched = true;
    const proto = App.prototype;
    const origStart = proto.startRace;
    const origLoop = proto._loop;
    const origControls = proto._controlsFor;

    proto.startRace = async function (circuitIndex, vehicleId, options) {
      const cfg = options && options.__config
        ? options.__config
        : Modes.configFor((options && options.modeId) || 'quick', Object.assign({}, options || {}, { circuitIndex: circuitIndex }));
      const ok = await origStart.call(this, circuitIndex, vehicleId);
      if (!ok) return ok;
      try {
        beginSession(this, cfg, this.vehicleId || vehicleId, options || {});
      } catch (err) {
        if (window.console && console.warn) console.warn('[Lighting Dash] mode setup failed:', err);
      }
      return ok;
    };

    proto._controlsFor = function (entity, dt) {
      const ctrl = origControls.call(this, entity, dt);
      if (!session || session.app !== this || !entity || entity.isPlayer) return ctrl;
      const out = Object.assign({}, ctrl || {});
      const st = session.director.stateOf(entity);
      if (st && st.eliminated) {
        return { throttle: 0, brake: 1, steer: 0, absEnabled: true, tcEnabled: true, ruleset: LD.Sim.CONSTANTS.RULESET.SIMULATOR };
      }
      const ai = entity.aiDef || {};
      /* Driving style: braking points and throttle application. */
      if (ai.style === 'aggressive') {
        out.throttle = clamp((out.throttle || 0) * 1.06, 0, 1);
        out.brake = (out.brake || 0) * 0.88;
      } else if (ai.style === 'smooth') {
        out.brake = clamp((out.brake || 0) * 1.2, 0, 1);
        out.throttle = (out.throttle || 0) * 0.97;
      } else if (ai.style === 'defensive') {
        out.throttle = (out.throttle || 0) * 0.98;
        out.brake = clamp((out.brake || 0) * 1.05, 0, 1);
      }

      /* Basic overtaking: move off-line around a slower car just ahead. */
      const pos = entity.body.position;
      const prox = 9 + 4 * (ai.overtakeAggro || 1);
      for (let i = 0; i < this.world.entities.length; i++) {
        const o = this.world.entities[i];
        if (o === entity || !o.body) continue;
        const dz = (o.progress ? o.progress.dist : 0) - (entity.progress ? entity.progress.dist : 0);
        if (dz > 0.5 && dz < prox) {
          const dx = o.body.position.x - pos.x;
          const sideRoom = ai.style === 'aggressive' ? 0.32 : 0.2;
          if (Math.abs(dx) < 2.4) {
            const goLeft = dx >= 0 ? -1 : 1;
            out.steer = clamp((out.steer || 0) + goLeft * sideRoom, -1, 1);
            if (dz < prox * 0.45 && Math.abs(dx) < 1.6) out.throttle = Math.min(out.throttle || 0, 0.82);
          }
          break;
        }
      }

      /* Off-track recovery and hard track-boundary containment. */
      const q = this.world.trackQuery ? this.world.trackQuery(pos.x, pos.z) : null;
      if (q && this.trackData) {
        const absLat = Math.abs(q.centerOffset || 0);
        const roadHalf = this.trackData.roadHalfWidth || 7.5;
        if (absLat > roadHalf + 0.4) {
          const steer = recoverSteer(this, entity);
          if (steer != null) {
            out.steer = steer;
            out.throttle = Math.min(out.throttle || 0, 0.6);
            out.brake = 0;
          }
        }
      }
      return out;
    };

    proto._loop = function (now) {
      origLoop.call(this, now);
      if (!session || session.app !== this) return;
      try {
        sessionUpdate(this);
      } catch (err) {
        /* Never break rendering because of a rules/UI error. */
      }
    };
  }

  installPatches();

  window.addEventListener('DOMContentLoaded', function () {
    installPatches();
    const exitBtn = $('sim-exit-btn');
    if (exitBtn) {
      exitBtn.addEventListener('click', function () {
        const audio = LD.getAudio();
        if (audio) audio.stopRace();
        LD.SimResultsUI.hide();
        if (LD.CareerUI && LD.CareerUI.refresh) LD.CareerUI.refresh();
      });
    }
    updateModeBadge(Modes.configFor('quick', {}));
  });

  LD.SimBridge = {
    launch: launchRace,
    exitToHome: exitToHome,
    install: installPatches,
    getSession: function () { return session; },
    newChampionship: newChampionship,
    selectedVehicle: selectedVehicle,
    selectedCircuit: selectedCircuit
  };
})();
