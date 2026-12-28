/* Lighting Dash 3D — Automated browser acceptance suite for Phases 3, 4 & 5. */
(function () {
  'use strict';

  const C = LD.Sim.CONSTANTS;
  const rows = [];

  function record(phase, name, ok, details) {
    rows.push({ phase: phase, name: name, ok: !!ok, details: details });
  }

  function makeWorld() {
    const col = new LD.Damage.CollisionSystem();
    const dmg = new LD.Damage.DamageModel();
    return new LD.Sim.PhysicsWorld({
      collisionSystem: col,
      damageModel: dmg,
      trackQuery: function (x, z) {
        return {
          y: 0,
          surface: Math.abs(x) > 8 ? 'grass' : 'asphalt',
          normalY: 1,
          centerOffset: x,
          barrierDist: 12.2 - Math.abs(x),
          barrierNormalX: x >= 0 ? -1 : 1,
          barrierNormalZ: 0
        };
      }
    });
  }

  function runAccelTest(vehicleId, seconds, steerVal) {
    const w = makeWorld();
    const ent = w.spawnVehicle({ id: 't', vehicleId: vehicleId, x: 0, y: 0, z: 0, yaw: 0 });
    const dt = 1 / 60;
    const steps = Math.round(seconds / dt);
    let maxLean = 0;
    let maxWheelie = 0;
    for (let i = 0; i < steps; i++) {
      w.advance(dt, function () {
        return {
          throttle: 1.0, brake: 0, steer: steerVal || 0,
          absEnabled: true, tcEnabled: true, ruleset: C.RULESET.SIMULATOR,
          ersMode: C.ERS_MODE.OVERTAKE, drs: false
        };
      });
      if (Math.abs(ent.dyn.leanDeg || 0) > maxLean) maxLean = Math.abs(ent.dyn.leanDeg || 0);
      if ((ent.dyn.wheelieDeg || 0) > maxWheelie) maxWheelie = ent.dyn.wheelieDeg || 0;
    }
    const speedKmh = Math.abs(ent.dyn.forwardSpeedMs) * 3.6;
    const downforce = ent.dyn.downforceN || 0;
    /* Now brake for 2 seconds */
    for (let i = 0; i < Math.round(2.0 / dt); i++) {
      w.advance(dt, function () { return { throttle: 0, brake: 1.0, steer: 0, absEnabled: true, tcEnabled: true, ruleset: C.RULESET.SIMULATOR }; });
    }
    const postBrakeKmh = Math.abs(ent.dyn.forwardSpeedMs) * 3.6;
    return {
      speedKmh: speedKmh,
      postBrakeKmh: postBrakeKmh,
      decelKmh: speedKmh - postBrakeKmh,
      maxLean: maxLean,
      maxWheelie: maxWheelie,
      downforce: downforce,
      rpm: ent.dyn.drivetrain.rpm,
      gear: ent.dyn.drivetrain.gear,
      ersSoC: ent.dyn.drivetrain.ersSoC
    };
  }

  /* ---------- PHASE 3: Vehicle-specific dynamics ---------- */
  const car = runAccelTest('vortex-gt', 5.0, 0);
  const f1 = runAccelTest('apex-f1', 5.0, 0);
  const superbike = runAccelTest('neon-r1', 5.0, 0.7);
  const motogp = runAccelTest('motogp-gp26', 5.0, 0.7);
  const fwd = runAccelTest('civic-fwd', 5.0, 0.4);
  const awd = runAccelTest('apex-rs', 5.0, 0.4);

  record('Phase 3', 'Car accelerates & brakes cleanly (vortex-gt)',
    car.speedKmh > 100 && car.decelKmh > 40,
    '5s=' + car.speedKmh.toFixed(1) + ' km/h, decel=' + car.decelKmh.toFixed(1) + ' km/h, G' + car.gear);

  record('Phase 3', 'F1 out-accelerates road car with high downforce & ERS',
    f1.speedKmh > car.speedKmh + 40 && f1.downforce > 3000 && f1.ersSoC < 1.0,
    '5s=' + f1.speedKmh.toFixed(1) + ' km/h, DF=' + f1.downforce.toFixed(0) + ' N, ERS=' + (f1.ersSoC * 100).toFixed(1) + '%');

  record('Phase 3', 'Superbike leans & shows distinct acceleration',
    superbike.speedKmh > 130 && superbike.maxLean > 15,
    '5s=' + superbike.speedKmh.toFixed(1) + ' km/h, lean=' + superbike.maxLean.toFixed(1) + '°, wheelie=' + superbike.maxWheelie.toFixed(1) + '°');

  record('Phase 3', 'MotoGP prototype is sharper & faster than Superbike',
    motogp.speedKmh > superbike.speedKmh && motogp.maxLean >= superbike.maxLean,
    '5s=' + motogp.speedKmh.toFixed(1) + ' km/h, lean=' + motogp.maxLean.toFixed(1) + '°');

  record('Phase 3', 'FWD / AWD drivetrains produce distinct speed profiles',
    Math.abs(awd.speedKmh - fwd.speedKmh) > 25,
    'FWD=' + fwd.speedKmh.toFixed(1) + ' km/h vs AWD=' + awd.speedKmh.toFixed(1) + ' km/h');

  /* Verify Nitro is disabled in SIMULATOR mode */
  const simWorld = makeWorld();
  const simEnt = simWorld.spawnVehicle({ id: 's', vehicleId: 'vortex-gt', x: 0, y: 0, z: 0 });
  simWorld.advance(1 / 60, function () { return { throttle: 1, brake: 0, steer: 0, nitro: true, ruleset: C.RULESET.SIMULATOR }; });
  record('Phase 3', 'Nitro strictly disabled in SIMULATOR mode',
    !simEnt.dyn.drivetrain.nitroActive,
    'nitroActive=' + simEnt.dyn.drivetrain.nitroActive);

  /* ---------- PHASE 4: Collisions, Severity, Damage & Repair ---------- */
  const col = new LD.Damage.CollisionSystem();
  const dmgModel = new LD.Damage.DamageModel();
  function testImpactSeverity(closingSpeedMs) {
    const w = makeWorld();
    const a = w.spawnVehicle({ id: 'a', vehicleId: 'vortex-gt', x: 0, y: 0, z: 0, yaw: 0 });
    const b = w.spawnVehicle({ id: 'b', vehicleId: 'thunder-ss', x: 0, y: 0, z: 4.1, yaw: 0 });
    a.body.velocity.z = closingSpeedMs;
    b.body.velocity.z = 0;
    const impacts = col.resolveAll(w.entities, w.trackQuery, 1 / 120, []);
    impacts.forEach(function (imp) {
      if (imp.entityA) dmgModel.applyImpact(imp.entityA, imp);
      if (imp.entityB) dmgModel.applyImpact(imp.entityB, imp);
    });
    const finite = isFinite(a.body.velocity.z) && isFinite(b.body.velocity.z);
    return { impacts: impacts, aDmg: a.damage.overall, finite: finite };
  }

  const lowImp = testImpactSeverity(4.5);
  const medImp = testImpactSeverity(13.0);
  const highImp = testImpactSeverity(32.0);
  record('Phase 4', 'Low / Medium / High collision severities classified & stable',
    lowImp.impacts.length > 0 && lowImp.impacts[0].severity === 'low' &&
    medImp.impacts[0].severity === 'medium' &&
    highImp.impacts[0].severity === 'high' &&
    lowImp.finite && medImp.finite && highImp.finite,
    'low=' + (lowImp.aDmg * 100).toFixed(1) + '%, med=' + (medImp.aDmg * 100).toFixed(1) + '%, high=' + (highImp.aDmg * 100).toFixed(1) + '%');

  const repWorld = makeWorld();
  const repEnt = repWorld.spawnVehicle({ id: 'r', vehicleId: 'apex-f1', x: 0, y: 0, z: 0 });
  repWorld.damageModel.applyImpact(repEnt, { kind: 'barrier', closingSpeed: 28, severity: 'high', zoneA: 'front', normal: { x: 0, y: 0, z: -1 } });
  const beforeRepair = repEnt.damage.overall;
  repWorld.damageModel.repair(repEnt);
  record('Phase 4', 'Garage repair restores damage state cleanly to 0%',
    beforeRepair > 0.1 && repEnt.damage.overall === 0 && repEnt.damage.detachedParts.length === 0,
    'before=' + (beforeRepair * 100).toFixed(1) + '%, after=' + (repEnt.damage.overall * 100).toFixed(1) + '%');

  /* ---------- PHASE 5: HUD & Telemetry bindings ---------- */
  const hudEl = document.getElementById('hud-sandbox');
  const hud = new LD.Hud.HudRenderer(hudEl, { unit: 'kmh', scale: 1.0 });
  const tWorld = makeWorld();
  const tEnt = tWorld.spawnVehicle({ id: 'p', vehicleId: 'apex-f1', x: 0, y: 0, z: 0 });
  tWorld.advance(1 / 60, function () { return { throttle: 1, brake: 0, steer: 0, ruleset: C.RULESET.SIMULATOR }; });
  const tel = tWorld.getTelemetry(tEnt, { lap: 2, totalLaps: 3, position: 1, totalRacers: 6, time: 45.2, ruleset: C.RULESET.SIMULATOR });
  hud.update(tel);
  const f1CategorySet = hudEl.querySelector('[data-category="f1"]') !== null || hudEl.getAttribute('data-category') === 'f1';
  record('Phase 5', 'HUD renders live F1 telemetry & hides arcade nitro in SIMULATOR mode',
    tel.ersEnabled && !tel.nitroAllowed && f1CategorySet,
    'category=' + tel.category + ', ERS=' + tel.ersEnabled + ', nitroAllowed=' + tel.nitroAllowed);

  const cockpitBuilder = new LD.Cockpit.CockpitBuilder(null);
  const headlessHandle = cockpitBuilder.build(LD.Sim.VEHICLES.get('motogp-gp26'));
  record('Phase 5', 'CockpitBuilder degrades cleanly when THREE is null',
    headlessHandle !== null && typeof headlessHandle.update === 'function',
    'headless cockpit handle verified');

  /* Render summary table */
  const tbody = document.querySelector('#results tbody');
  let passed = 0;
  rows.forEach(function (r) {
    if (r.ok) passed++;
    const tr = document.createElement('tr');
    tr.innerHTML = '<td>' + r.phase + '</td><td>' + r.name + '</td><td class="' + (r.ok ? 'pass' : 'fail') + '">' + (r.ok ? 'PASS' : 'FAIL') + '</td><td>' + r.details + '</td>';
    tbody.appendChild(tr);
  });
  document.getElementById('summary').innerHTML =
    'Passed <span class="pass">' + passed + '/' + rows.length + '</span> acceptance checks.';
})();
