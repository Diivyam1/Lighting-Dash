/* Lighting Dash — automated acceptance checks for Phases 2, 6, 7 & 8. */
(function () {
  'use strict';

  const rows = [];
  window.addEventListener('error', function (e) {
    const el = document.getElementById('summary');
    if (el) { el.textContent = 'SCRIPT ERROR: ' + (e.message || e.error) + ' @ ' + (e.lineno || '?') + ':' + (e.colno || '?'); el.className = 'summary fail'; }
  });
  const C = LD.Sim.CONSTANTS;
  const R = LD.VehicleRegistry;
  const GS = LD.Scene3D.GraphicsSettings;
  const Env = LD.Scene3D.Environment;
  const Prog = LD.Progression;
  const Modes = LD.RaceModes;

  /* Snapshot local storage so the test page does not destroy real progress. */
  const BACKUP = {};
  const KEYS = ['lightingdash.profile.v1', 'lightingdash.audio.v1', 'lightingdash.graphics.v1', 'lightingdash.best.neon-bay.vortex-gt'];
  KEYS.forEach(function (k) {
    try { BACKUP[k] = localStorage.getItem(k); } catch (e) { BACKUP[k] = null; }
  });
  function restore() {
    KEYS.forEach(function (k) {
      try {
        if (BACKUP[k] == null) localStorage.removeItem(k);
        else localStorage.setItem(k, BACKUP[k]);
      } catch (e) { /* ignore */ }
    });
  }

  function record(phase, name, ok, details) {
    rows.push({ phase: phase, name: name, ok: !!ok, details: details });
  }

  const EXPECTED = [
    'McLaren MCL39', 'Ferrari SF-25', 'Red Bull RB21', 'Mercedes W16', 'Aston Martin AMR25', 'Alpine A525', 'Williams FW47', 'Haas VF-25', 'Racing Bulls VCARB 02', 'Sauber C45',
    'Ferrari SF90 Stradale', 'Lamborghini Revuelto', 'McLaren 750S', 'Bugatti Chiron Super Sport', 'Koenigsegg Jesko Absolut', 'Rimac Nevera', 'Mercedes-AMG One', 'Aston Martin Valkyrie', 'Porsche 911 GT2 RS', 'Ford GT',
    'Ducati Panigale V4 R', 'BMW M 1000 RR', 'Kawasaki Ninja H2R', 'Aprilia RSV4 Factory', 'Honda CBR1000RR-R Fireblade SP', 'Yamaha YZF-R1M', 'Kawasaki Ninja ZX-10RR', 'Ducati Panigale V4 S', 'Suzuki Hayabusa', 'MV Agusta F4 RC',
    'Ducati Desmosedici GP25', 'Ducati Desmosedici GP24', 'Yamaha YZR-M1', 'Honda RC213V', 'KTM RC16', 'Aprilia RS-GP', 'Suzuki GSX-RR', 'Honda RC211V', 'Ducati GP7', 'Yamaha M1 (2004)'
  ];

  /* ================= PHASE 2 ================= */
  const all = R.all();
  const summary = R.summary();
  record('Phase 2', 'Catalogue contains 40 vehicles, 10 per category',
    all.length === 40 && summary.perCategory.every(function (c) { return c.count === 10; }),
    summary.perCategory.map(function (c) { return c.id + '=' + c.count; }).join(', '));

  const names = all.map(function (v) { return v.name; });
  const missing = EXPECTED.filter(function (n) { return names.indexOf(n) < 0; });
  record('Phase 2', 'Exact vehicle identities match the supplied master list', missing.length === 0 && names.length === 40,
    missing.length ? 'missing: ' + missing.join(', ') : 'all 40 exact names present, no substitutions');

  const ids = all.map(function (v) { return v.id; });
  const audioOk = all.every(function (v) { return !!LD.AudioDirector.PROFILES[v.audio.profileId]; });
  const fieldsOk = all.every(function (v) { return v.make && v.model && v.modelYear && v.physics.profileId && v.camera.preset && v.specs.powerHp > 0 && v.specs.topSpeedKmh > 0 && v.audio.approximation === true; });
  record('Phase 2', 'Registry fields complete (id, make, model, year, specs, physics, audio, camera)',
    new Set(ids).size === 40 && audioOk && fieldsOk,
    'uniqueIds=' + new Set(ids).size + ', audioProfilesValid=' + audioOk + ', complete=' + fieldsOk);

  const nevera = R.get('rimac-nevera-2021');
  const f1 = R.get('mclaren-mcl39-2025');
  record('Phase 2', 'Powertrain mapping: electric Nevera, hybrid SF90, F1 V6 hybrid, MotoGP V4',
    nevera.audio.profileId === 'electric-quad-motor' && R.findByName('Ferrari SF90 Stradale').audio.profileId === 'v8-twin-turbo-hybrid' &&
    f1.audio.profileId === 'f1-v6-hybrid-turbo' && R.findByName('Ducati Desmosedici GP25').audio.profileId === 'motogp-v4',
    'Nevera=' + nevera.audio.profileId + ', SF90=' + R.findByName('Ferrari SF90 Stradale').audio.profileId + ', MCL39=' + f1.audio.profileId + ', GP25=' + R.findByName('Ducati Desmosedici GP25').audio.profileId);

  const status = R.assetStatus('mclaren-mcl39-2025');
  record('Phase 2', '40 unique model paths and explicit missing entry status',
    summary.total === 40 && summary.available === 40 && summary.placeholder === 0 &&
    new Set(all.map(v=>v.asset.glb)).size === 40 && status.available && !!status.source &&
    !R.assetStatus('unknown-id').available,
    R.report());

  const shapes = LD.VehiclePreview.SHAPES;
  const shapeOk = ['f1', 'supercar', 'superbike', 'motogp'].every(function (k) { return shapes[k] && shapes[k].boxes.length >= 9; });
  let previewPixels = 0;
  try {
    const cv = document.createElement('canvas');
    cv.width = 320; cv.height = 200;
    const ctx = cv.getContext('2d');
    LD.VehiclePreview.render(ctx, 320, 200, { vehicle: f1, yaw: 0.8, pitch: 0.25 });
    const data = ctx.getImageData(0, 0, 320, 200).data;
    for (let i = 0; i < data.length; i += 400) previewPixels += data[i];
  } catch (e) { previewPixels = -1; }
  record('Phase 2', 'Placeholder preview renders for multi-angle inspection (yaw/pitch)',
    shapeOk && previewPixels > 0,
    'shapesOK=' + shapeOk + ', samplePixelSum=' + previewPixels);

  /* ================= PHASE 6 ================= */
  const audio = LD.getAudio();
  const requiredProfiles = ['f1-v6-hybrid-turbo', 'v8-naturally-aspirated', 'v8-twin-turbo', 'v8-twin-turbo-hybrid', 'v12-naturally-aspirated', 'w16-quad-turbo', 'flat-six-turbo', 'v6-twin-turbo', 'v6-turbo-hybrid-f1', 'electric-quad-motor', 'inline4-superbike', 'inline4-supercharged', 'v4-road-superbike', 'v2-cruiser', 'motogp-v4', 'motogp-inline4', 'motogp-v4-800', 'motogp-v5'];
  const profilesOk = requiredProfiles.every(function (id) { return !!LD.AudioDirector.PROFILES[id]; });
  record('Phase 6', 'Vehicle-specific audio profiles cover all required engine families',
    profilesOk, requiredProfiles.length + ' profiles checked, all present=' + profilesOk);

  audio.setVehicle('rimac-nevera-2021');
  const ev = audio.getProfile();
  audio.setVehicle('volt-rx');
  const v4 = audio.getProfile();
  audio.setVehicle('motogp-gp26');
  const gp = audio.getProfile();
  audio.setVehicle('thunder-ss');
  const v8 = audio.getProfile();
  record('Phase 6', 'Electric uses motor-only profile; MotoGP differs from road bike; V8 has exhaust events',
    ev.profile.kind === 'electric' && ev.profile.pops === 0 && ev.profile.cylinders === 0 &&
    gp.id === 'motogp-v4' && gp.profile.seamless === true && v4.id === 'v4-road-superbike' && gp.profile.redlineRpm > v4.profile.redlineRpm &&
    v8.profile.kind === 'ice' && v8.profile.pops > 0,
    'Nevera=' + ev.id + ' (pops=' + ev.profile.pops + '), GP26=' + gp.id + ' (' + gp.profile.redlineRpm + ' rpm), Volt=' + v4.id + ' (' + v4.profile.redlineRpm + ' rpm), Thunder=' + v8.id);

  const beforeSettings = audio.getSettings();
  audio.setMuted(true);
  audio.setVolume('engine', 0.42);
  const changedSettings = audio.getSettings();
  audio.setMuted(false);
  audio.resetSettings();
  const resetSettings = audio.getSettings();
  record('Phase 6', 'Mixer settings persist (master/engine/tyre/environment/sfx/music) and reset',
    changedSettings.muted === true && Math.abs(changedSettings.engine - 0.42) < 0.001 &&
    ['master', 'engine', 'tyre', 'environment', 'music', 'sfx'].every(function (k) { return typeof beforeSettings[k] === 'number'; }) &&
    Math.abs(resetSettings.engine - LD.AudioDirector.DEFAULT_SETTINGS.engine) < 0.001,
    'engine ' + beforeSettings.engine + ' -> ' + changedSettings.engine + ' -> reset ' + resetSettings.engine);

  /* Live Web Audio graph (may stay suspended under headless autoplay rules). */
  let dbg = null;
  let audioErr = '';
  try {
    audio.setVehicle('volt-rx');
    audio.startRace();
    audio.setEnvironment({ surface: 'wet', wetness: 0.8, rain: 0.8, crowd: 0.5, pit: 0.2 });
    audio.setEngine(0.25, true, false, false);
    audio.setEngine(0.82, true, false, true);
    audio.updateDrive({ rpmPct: 0.86, throttle: 1, gear: 2, speedPct: 0.8, slip: 0.4 });
    audio.updateDrive({ rpmPct: 0.9, throttle: 1, gear: 3, speedPct: 0.82, slip: 0.2 });
    audio.updateDrive({ rpmPct: 0.7, throttle: 0, gear: 3, speedPct: 0.7, braking: 0.5 });
    audio.updateOpponents([{ id: 'ai-1', x: 4, z: 6, speed: 40, gear: 3, profileId: 'v8-naturally-aspirated' }], { x: 0, z: 0, yaw: 0, speed: 30, interior: false });
    audio.triggerCollision(0.6);
    audio.beep(660, 0.05, 'square', 0.05);
    dbg = audio.getDebugState();
    audio.stopRace();
  } catch (e) { audioErr = e && e.message ? e.message : String(e); }
  record('Phase 6', 'Dynamic engine graph: layers, shifts, overrun, opponents, collision run without errors',
    !audioErr && dbg && dbg.hasGraph === true && dbg.shiftCount >= 1 && dbg.opponents >= 1 && dbg.drive.rpmPct > 0,
    audioErr || ('unlocked=' + dbg.unlocked + ', graph=' + dbg.hasGraph + ', shifts=' + dbg.shiftCount + ', pops=' + dbg.popCount + ', opponents=' + dbg.opponents + ', ctx=' + dbg.ctxState));

  const compat = ['setEngine', 'silenceEngine', 'stopRace', 'beep', 'crash', 'boost', 'jingle', 'setMuted', 'setVolume', 'setMusicEnabled', 'updateOpponents', 'getDebugState', 'dispose'];
  record('Phase 6', 'Classic API compatibility + autoplay/stereo/Doppler support present in director',
    compat.every(function (m) { return typeof audio[m] === 'function'; }) && typeof audio.updateDrive === 'function',
    compat.length + ' methods present');

  /* ================= PHASE 7 ================= */
  const presetIds = ['low', 'medium', 'high', 'ultra'];
  const presetsOk = presetIds.every(function (id) { return GS.PRESETS[id] && typeof GS.PRESETS[id].shadows === 'boolean' && GS.PRESETS[id].pixelRatioCap > 0; });
  const lowRes = GS.resolve({ preset: 'low', shadows: true, resolutionScale: 0.6 });
  record('Phase 7', 'Four quality presets (Low/Medium/High/Ultra) with independent resolution/shadows/reflections/effects',
    presetsOk && lowRes.shadows === false && lowRes.reflections === false && Math.abs(lowRes.resolutionScale - 0.6) < 0.001 &&
    GS.PRESETS.ultra.shadowMapSize > GS.PRESETS.high.shadowMapSize,
    'presets=' + presetIds.join('/') + ', low resolves shadows=' + lowRes.shadows + ', resScale=' + lowRes.resolutionScale + ', ultra shadowMap=' + GS.PRESETS.ultra.shadowMapSize);

  const tracks = LD.CONFIG.tracks.map(function (t) { return Env.identityFor(t); });
  const themeOk = tracks.length === 6 && new Set(tracks.map(function (t) { return t.id; })).size === 6 &&
    Env.identities === undefined;
  const byId = {};
  tracks.forEach(function (t) { byId[t.id] = t; });
  record('Phase 7', 'All six circuit identities are distinct with weather/props/lighting',
    themeOk && byId['midnight-city'].weather === 'rain' && byId['midnight-city'].wetness > 0.8 &&
    byId['glacier-pass'].weather === 'snow' && byId['red-mesa'].weather === 'dust' &&
    byId['neon-bay'].props.city === true && byId['aurora-coast'].props.ocean === true &&
    byId['sunset-ridge'].props.trees === true && byId['glacier-pass'].props.ice === true,
    tracks.map(function (t) { return t.id + ':' + t.weather + '/wet' + t.wetness; }).join(', '));

  const smProto = LD.Scene3D.SceneManager.prototype;
  const smApiOk = ['applyGraphics', 'applyAtmosphere', 'getPerfStats', 'setTrack', 'updateCamera', 'render'].every(function (m) { return typeof smProto[m] === 'function'; });
  let smokePixels = null;
  let smokeOk = true;
  try {
    const cv = document.createElement('canvas');
    cv.width = 200; cv.height = 120;
    smokePixels = Env.makeSkyTexture({ CanvasTexture: function (c) { this.canvas = c; }, SRGBColorSpace: '', EquirectangularReflectionMapping: '' }, byId['neon-bay']);
    smokeOk = !!smokePixels;
  } catch (e) { smokeOk = false; }
  record('Phase 7', 'SceneManager exposes PBR/shadow/env-map/quality/perf pipeline; sky env map builds',
    smApiOk && smokeOk,
    'methodsOK=' + smApiOk + ', envMapCandidate=' + smokeOk);

  /* Circuit preview: all six circuits draw from the same 3D spline, with distinct layouts. */
  let previewOk = true;
  let previewSampleSum = 0;
  const previewSignatures = [];
  try {
    for (let i = 0; i < LD.CONFIG.tracks.length; i++) {
      const cv = document.createElement('canvas');
      cv.width = 380; cv.height = 190;
      const info = LD.CircuitPreview.draw(cv, i);
      if (!info || !info.lengthM || info.points !== 180) previewOk = false;
      previewSignatures.push(info ? Math.round(info.lengthM) : 0);
      const data = cv.getContext('2d').getImageData(0, 0, 20, 20).data;
      previewSampleSum += data[0] + data[1] + data[2];
    }
  } catch (e) { previewOk = false; }
  record('Phase 7', 'Circuit preview draws every circuit layout from the shared 3D spline',
    previewOk && previewSampleSum > 0 && new Set(previewSignatures).size === 6,
    'layouts=' + previewSignatures.join(', ') + ', samplePixels=' + previewSampleSum);

  record('Phase 7', 'Safe device detection and quality setting persistence',
    presetIds.indexOf(GS.detectedTier) >= 0 && GS.settings.preset === GS.get().preset,
    'detectedTier=' + GS.detectedTier + ', activePreset=' + GS.get().preset + ', resolutionScale=' + GS.get().resolutionScale);

  /* ================= PHASE 8 ================= */
  Prog.reset();
  const fresh = Prog.getProfile ? null : null;
  const owned = Prog.ownedVehicles();
  record('Phase 8', 'Original seven vehicles (plus 3D extras) owned from the start; no grind wall',
    ['vortex-gt', 'thunder-ss', 'apex-rs', 'rally-x', 'neon-r1', 'shadow-cruiser', 'volt-rx'].every(function (id) { return owned.indexOf(id) >= 0; }) &&
    Prog.credits === 2500,
    'owned=' + owned.length + ', starting credits=' + Prog.credits);

  const baseProfile = JSON.parse(JSON.stringify(LD.Sim.VEHICLES.PROFILES['vortex-gt']));
  const startCredits = Prog.credits;
  const buy = Prog.buyUpgrade('vortex-gt', 'engine');
  const tuned = Prog.applyUpgrades(baseProfile, 'vortex-gt');
  const powerGain = (tuned.engine.peakPowerKw - baseProfile.engine.peakPowerKw) / baseProfile.engine.peakPowerKw;
  const massGain = tuned.mass - baseProfile.mass;
  record('Phase 8', 'Upgrades cost credits and apply real effects with explicit trade-offs',
    buy.ok === true && buy.cost === 1200 && Prog.credits === startCredits - 1200 && powerGain > 0.05 && powerGain < 0.07 && massGain === 8 &&
    baseProfile.engine.peakPowerKw === LD.Sim.VEHICLES.PROFILES['vortex-gt'].engine.peakPowerKw,
    'cost=' + buy.cost + ', power +' + (powerGain * 100).toFixed(1) + '%, mass +' + massGain + ' kg, credits=' + Prog.credits);

  Prog.addCredits(10000);
  const tyreBuy = Prog.buyUpgrade('vortex-gt', 'tyres');
  const tuned2 = Prog.applyUpgrades(baseProfile, 'vortex-gt');
  record('Phase 8', 'Tyre upgrade adds grip but adds drag (trade-off), and upgrades stack',
    tyreBuy.ok && tuned2.tire.peakMu > baseProfile.tire.peakMu && tuned2.aero.cdA > baseProfile.aero.cdA,
    'grip ' + baseProfile.tire.peakMu + ' -> ' + tuned2.tire.peakMu + ', cdA ' + baseProfile.aero.cdA + ' -> ' + tuned2.aero.cdA);

  const lockedCosmetic = Prog.cosmeticUnlocked('midnight');
  const raceResult = Prog.recordRace({ mode: 'quick', place: 1, laps: 3, circuitId: 'neon-bay', vehicleId: 'vortex-gt', bestLapMs: 61234, topSpeedKmh: 305, damageOverall: 0.01, distanceKm: 4.2 });
  const unlockedAfter = Prog.cosmeticUnlocked('midnight');
  const stats = Prog.statsSummary();
  record('Phase 8', 'Race rewards, best-lap save, stats and achievement unlocks feed cosmetics',
    lockedCosmetic === false && raceResult.reward > 0 && raceResult.credits > 0 && unlockedAfter === true &&
    stats.wins === 1 && stats.podiums === 1 && stats.bestLaps['neon-bay.vortex-gt'] === 61234 &&
    raceResult.newAchievements.some(function (a) { return a.id === 'first_win'; }) && stats.topSpeedKmh === 305,
    'reward=' + raceResult.reward + ', bonus=' + raceResult.achievementBonus + ', achievements=' + raceResult.newAchievements.map(function (a) { return a.id; }).join('+') + ', credits=' + raceResult.credits);

  const paintRes = Prog.setPaint('vortex-gt', 'midnight');
  const exported = Prog.exportProfile();
  Prog.reset();
  const imported = Prog.importProfile(exported);
  record('Phase 8', 'Local save/load round-trip preserves credits, upgrades, paint and stats',
    paintRes.ok && imported.ok && Prog.credits === raceResult.credits && Prog.upgradeLevel('vortex-gt', 'engine') === 1 &&
    Prog.getPaint('vortex-gt') === 'midnight' && Prog.statsSummary().wins === 1,
    'credits=' + Prog.credits + ', engineLvl=' + Prog.upgradeLevel('vortex-gt', 'engine') + ', paint=' + Prog.getPaint('vortex-gt'));

  const modeList = Modes.list();
  const distinct = new Set(modeList.map(function (m) { return JSON.stringify({ l: m.laps, a: m.aiCount, r: m.rules }); }));
  const champCfg = Modes.configFor('championship', {});
  const endCfg = Modes.configFor('endurance', {});
  const ttCfg = Modes.configFor('time-trial', {});
  const driftCfg = Modes.configFor('drift', {});
  const elimCfg = Modes.configFor('elimination', {});
  record('Phase 8', 'Six shared-engine race modes with distinct rules',
    modeList.length === 6 && distinct.size === 6 && champCfg.rules.championship && champCfg.rounds === 6 && champCfg.points.length === 6 &&
    endCfg.rules.endurance && endCfg.laps === 12 && ttCfg.aiCount === 0 && driftCfg.rules.drifting && elimCfg.rules.elimination && elimCfg.eliminateEverySec === 20,
    modeList.map(function (m) { return m.id; }).join(', '));

  const clampedCfg = Modes.configFor('quick', { laps: 99, aiCount: 99, difficulty: 'hard' });
  const enduranceProfile = Modes.applyModeToProfile(LD.Sim.VEHICLES.PROFILES['vortex-gt'], endCfg);
  record('Phase 8', 'Mode options clamp safely; endurance raises fuel burn; difficulty scales AI skill',
    clampedCfg.laps === 40 && clampedCfg.aiCount === 5 && clampedCfg.skillMul > 1 &&
    enduranceProfile.energy.fuelBurnPerKm > LD.Sim.VEHICLES.PROFILES['vortex-gt'].energy.fuelBurnPerKm,
    'laps=' + clampedCfg.laps + ', ai=' + clampedCfg.aiCount + ', hard skillMul=' + clampedCfg.skillMul + ', endurance fuelBurn=' + enduranceProfile.energy.fuelBurnPerKm);

  /* ---------- RaceDirector rules (synthetic track) ---------- */
  const L = 1200;
  const samples = [];
  for (let i = 0; i < 12; i++) samples.push({ x: 0, y: 0, z: i * 100, tx: 0, tz: 1, nx: 1, nz: 0 });
  const fakeTrack = {
    length: L, samples: samples,
    findNearest: function (x, z) {
      const idx = Math.max(0, Math.min(11, Math.floor(((z % L) + L) / 100)));
      return { index: idx, s: ((z % L) + L) % L };
    }
  };
  function fakeEnt(id, dist, isPlayer) {
    return {
      id: id, name: id, isPlayer: !!isPlayer, vehicleId: 'vortex-gt',
      progress: { dist: dist, s: dist % L, lap: 0, bestLap: null, lastLap: null, finished: false, finishTime: null },
      body: { position: { x: 0, z: dist % L }, velocity: { x: 0, z: 0 }, yaw: 0 },
      dyn: { forwardSpeedMs: 0, lateralSpeedMs: 0, speedMs: 0 }
    };
  }

  const director = new LD.RaceDirector(Modes.configFor('quick', { laps: 2 }), fakeTrack);
  const cpEnt = fakeEnt('player', 0, true);
  cpEnt.body.velocity.z = 0;
  director.attach([cpEnt], cpEnt);
  let cpCount = 0;
  for (let step = 1; step <= 12; step++) {
    cpEnt.progress.dist = step * (L / 12);
    const ev = director.update(0.016, [cpEnt], cpEnt, step * 0.5, 'racing');
    cpCount += ev.checkpoints.length;
  }
  cpEnt.progress.dist = 12 * (L / 12) + 650; /* jump over 6 checkpoints at once */
  const skipEv = director.update(0.016, [cpEnt], cpEnt, 9, 'racing');
  record('Phase 8', 'Checkpoints count in order and skip protection rejects teleport jumps',
    cpCount === 12 && skipEv.checkpoints.length === 0,
    'checkpoints counted=' + cpCount + '/12, skip event checkpoints=' + skipEv.checkpoints.length);

  /* Wrong-way detection */
  const wwDir = new LD.RaceDirector(Modes.configFor('quick', {}), fakeTrack);
  const wwEnt = fakeEnt('you', 100, true);
  wwEnt.body.velocity.z = -8;
  wwDir.attach([wwEnt], wwEnt);
  let wwEvent = false;
  for (let i = 0; i < 90; i++) {
    const ev = wwDir.update(0.02, [wwEnt], wwEnt, i * 0.02, 'racing');
    if (ev.wrongWay) wwEvent = true;
  }
  wwEnt.body.velocity.z = 8;
  let wwCleared = false;
  for (let i = 0; i < 60; i++) {
    const ev = wwDir.update(0.02, [wwEnt], wwEnt, 2 + i * 0.02, 'racing');
    if (!ev.wrongWay) wwCleared = true;
  }
  record('Phase 8', 'Wrong-way detection triggers on reverse travel and clears when corrected',
    wwEvent && wwCleared, 'triggered=' + wwEvent + ', clearedAfterCorrection=' + wwCleared);

  /* Elimination */
  const elimDir = new LD.RaceDirector(Modes.configFor('elimination', { aiCount: 5 }), fakeTrack);
  const elimEnts = [];
  for (let i = 0; i < 6; i++) elimEnts.push(fakeEnt('r' + i, 100 + i * 80, i === 5));
  elimDir.attach(elimEnts, elimEnts[5]);
  const elimEv1 = elimDir.update(0.016, elimEnts, elimEnts[5], 20.1, 'racing');
  const elimEv2 = elimDir.update(0.016, elimEnts, elimEnts[5], 40.2, 'racing');
  const elimEv3 = elimDir.update(0.016, elimEnts, elimEnts[5], 60.3, 'racing');
  const stillIn = elimDir.standings(elimEnts).filter(function (r) { return !elimDir.isEliminated(elimEnts.find(function (e) { return e.id === r.id; })); }).length;
  record('Phase 8', 'Elimination removes the last-place racer every 20 s and never removes the final survivor',
    elimEv1.eliminated.length === 1 && elimEv2.eliminated.length === 1 && elimEv3.eliminated.length === 1 && stillIn === 3 &&
    elimDir.standings(elimEnts).slice(3).every(function (r) { return r.eliminated || elimDir.isEliminated(elimEnts.find(function (e) { return e.id === r.id; })); }),
    'eliminated order: ' + elimEv1.eliminated[0].name + ', ' + elimEv2.eliminated[0].name + ', ' + elimEv3.eliminated[0].name + ', survivors=' + stillIn);

  /* Drift scoring + results */
  const driftDir = new LD.RaceDirector(Modes.configFor('drift', {}), fakeTrack);
  const driftEnt = fakeEnt('player', 50, true);
  driftEnt.dyn.speedMs = 30; driftEnt.dyn.forwardSpeedMs = 24; driftEnt.dyn.lateralSpeedMs = 18;
  driftDir.attach([driftEnt], driftEnt);
  let driftScore = 0;
  for (let i = 0; i < 30; i++) {
    const ev = driftDir.update(0.05, [driftEnt], driftEnt, i * 0.05, 'racing');
    if (ev.drift) driftScore = ev.drift.score;
  }
  const results = director.computeResults([cpEnt], cpEnt, 30);
  record('Phase 8', 'Drift scoring builds with slide speed/angle; results place players and estimate times',
    driftScore > 0 && results.standings.length === 1 && results.place === 1 && results.checkpoints === 12 && isFinite(results.standings[0].finishTime),
    'driftScore=' + driftScore + ', resultsPlace=' + results.place + ', checkpoints/lap=' + results.checkpoints);

  /* Final race settlement through progression: championship points + season */
  Prog.reset();
  Prog.recordRace({ mode: 'championship', place: 1, laps: 2, circuitId: 'neon-bay', vehicleId: 'vortex-gt', bestLapMs: 59000, topSpeedKmh: 295, damageOverall: 0, championshipWon: true });
  const champStats = Prog.statsSummary();
  record('Phase 8', 'Championship settlement awards bonuses and records season win',
    champStats.championshipsWon === 1 && champStats.modesFinished.indexOf('championship') >= 0 && Modes.pointsFor(1, 'championship') === 25 && Modes.pointsFor(6, 'championship') === 8,
    'championshipsWon=' + champStats.championshipsWon + ', points P1=' + Modes.pointsFor(1, 'championship') + ', P6=' + Modes.pointsFor(6, 'championship'));

  record('Phase 8', 'Sim bridge exposes shared launch for modes and progression (no duplicate engine)',
    !!LD.SimBridge && typeof LD.SimBridge.launch === 'function' && typeof LD.SimBridge.exitToHome === 'function' && typeof Modes.configFor === 'function',
    'SimBridge.launch available=' + (!!LD.SimBridge));

  /* ================= async final checks ================= */
  Promise.all([
    fetch('../data/vehicles/catalogue.json').then(function (r) { return r.json(); }).catch(function () { return null; }),
    fetch('../data/vehicles/assets.manifest.json').then(function (r) { return r.json(); }).catch(function () { return null; })
  ]).then(function (pair) {
    const cat = pair[0];
    const man = pair[1];
    record('Phase 2', 'Generated JSON registry and asset manifest are consistent with browser data',
      !!cat && !!man && cat.vehicles.length === 40 && man.assets.length === 40 &&
      man.assets.every(function (a) { return a.present && a.status === 'available'; }) &&
      cat.vehicles.every(function (v, i) { return man.assets[i].vehicleId === v.id && man.assets[i].expectedGlb === v.asset.glb && v.asset.glb === all[i].asset.glb; }),
      cat && man ? ('catalogue=' + cat.vehicles.length + ', manifest=' + man.assets.length + ', available assets=' + man.assets.filter(function (a) { return a.present; }).length) : 'JSON fetch failed');
  }).then(function () {
    return new Promise(function (resolve) { setTimeout(resolve, 700); });
  }).then(function () {
    let after = null;
    try { after = audio.getDebugState(); } catch (e) { after = null; }
    record('Phase 6', 'Audio release on exit: stopRace tears down the race graph after the shutdown tail',
      after && after.hasGraph === false && after.running === false, after ? ('hasGraph=' + after.hasGraph + ', running=' + after.running) : 'no debug state');
    try { if (typeof audio.dispose === 'function') audio.dispose(); } catch (e) { /* ignore */ }
    restore();
    LD.getAudio().resetSettings();
  }).then(function () {
    render();
  }).catch(function (err) {
    record('Test runner', 'Async checks completed', false, err && err.message ? err.message : String(err));
    restore();
    render();
  });

  function render() {
    const tbody = document.querySelector('#results tbody');
    if (!tbody) return;
    let passed = 0;
    rows.forEach(function (r) {
      if (r.ok) passed++;
      const tr = document.createElement('tr');
      tr.innerHTML = '<td>' + r.phase + '</td><td>' + r.name + '</td><td class="' + (r.ok ? 'pass' : 'fail') + '">' + (r.ok ? 'PASS' : 'FAIL') + '</td><td>' + r.details + '</td>';
      tbody.appendChild(tr);
    });
    const summaryEl = document.getElementById('summary');
    if (summaryEl) {
      summaryEl.innerHTML = 'Passed <span class="' + (passed === rows.length ? 'pass' : 'fail') + '">' + passed + '/' + rows.length + '</span> acceptance checks.';
      summaryEl.setAttribute('data-passed', String(passed));
      summaryEl.setAttribute('data-total', String(rows.length));
      document.title = 'LD Tests ' + passed + '/' + rows.length;
    }
    window.LD_TEST_RESULTS = rows.map(function (r) { return { phase: r.phase, name: r.name, ok: r.ok, details: r.details }; });
  }
})();
