/* Lighting Dash 3D — engine torque curve, gearbox, clutch, differential, ERS and arcade nitro. */
(function () {
  'use strict';

  window.LD = window.LD || {};
  LD.Sim = LD.Sim || {};

  const C = LD.Sim.CONSTANTS;
  const DT = C.DRIVETRAIN;

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  /**
   * Linearly interpolates a vehicle's torque curve table [[rpmFrac, factor], ...].
   */
  function sampleTorqueCurve(curve, rpmFrac) {
    if (!curve || !curve.length) return 1.0;
    const x = clamp(rpmFrac, 0, 1);
    if (x <= curve[0][0]) return curve[0][1];
    for (let i = 1; i < curve.length; i++) {
      const prev = curve[i - 1];
      const next = curve[i];
      if (x <= next[0]) {
        const span = Math.max(1e-5, next[0] - prev[0]);
        const t = (x - prev[0]) / span;
        return prev[1] + (next[1] - prev[1]) * t;
      }
    }
    return curve[curve.length - 1][1];
  }

  /**
   * Returns peak engine torque (Nm) derived from peak power (kW) near peak torque RPM.
   */
  function computePeakTorqueNm(engine) {
    const powerW = engine.peakPowerKw * 1000;
    const peakOmega = (engine.redlineRpm * 0.72) * (2 * Math.PI / 60);
    return powerW / Math.max(peakOmega, 100);
  }

  function createDrivetrainState(vehicle) {
    return {
      gear: 1,                  /* -1=R, 0=N, 1..N=forward gears */
      rpm: vehicle.engine.idleRpm,
      clutch: 1.0,              /* 0=disengaged (pressed), 1=fully engaged */
      shiftTimer: 0,
      shiftDir: 0,
      limiterCut: false,
      engineTorqueNm: 0,
      wheelDriveForce: 0,
      /* ERS state (Formula 1 only) */
      ersSoC: vehicle.energy.ers ? 1.0 : 0.0,
      ersMode: C.ERS_MODE.BALANCED,
      ersDeployingKw: 0,
      ersRegenKw: 0,
      ersLapDeployedMj: 0,
      /* Fuel state */
      fuelLiters: vehicle.energy.fuelLiters || 50,
      /* Arcade nitro (strictly gated by RULESET.ARCADE) */
      nitro: 1.0,
      nitroActive: false,
      /* Reverse hold timer for auto transmission */
      reverseHold: 0,
      /* Warning telemetry */
      shiftLight: 0,            /* 0..1 fill across shift LEDs */
      overRev: false
    };
  }

  function gearRatioFor(engine, gear) {
    if (gear === -1) return -(engine.reverseRatio || 0);
    if (gear === 0) return 0;
    return engine.gearRatios[gear - 1] || 0;
  }

  /**
   * Updates engine, transmission, clutch, ERS/nitro and computes total wheel drive force
   * plus per-axle FWD/RWD/AWD split and differential lock bias.
   */
  function stepDrivetrain(state, vehicle, params, dt) {
    const eng = vehicle.engine;
    let throttle = clamp(params.throttle || 0, 0, 1);
    const brake = clamp(params.brake || 0, 0, 1);
    const speedMs = params.speedMs || 0;
    const manual = !!params.manual;
    const ruleset = params.ruleset || C.RULESET.SIMULATOR;
    const damagePowerMul = params.damagePowerMul == null ? 1 : params.damagePowerMul;
    const isBike = vehicle.type === 'bike';

    if (state.shiftTimer > 0) state.shiftTimer = Math.max(0, state.shiftTimer - dt);

    // Refuse a downshift that would mechanically over-rev the engine.
    const lowerRpm = Math.abs(speedMs) * gearRatioFor(eng,state.gear-1) * eng.finalDrive *
      30 / (Math.PI * vehicle.wheelRadius);
    const safeDown = state.gear > 1 ? lowerRpm < eng.redlineRpm : Math.abs(speedMs)<1.5;
    /* Handle manual shift requests */
    if (manual) {
      if (params.shiftUp && state.shiftTimer <= 0 && state.gear < eng.gearRatios.length) {
        if (state.gear === -1 && !isBike) state.gear = 0;
        else if (state.gear === 0) state.gear = 1;
        else state.gear += 1;
        state.shiftTimer = eng.shiftTime;
        state.shiftDir = 1;
      } else if (params.shiftDown && safeDown && state.shiftTimer <= 0 && state.gear > (isBike ? 0 : -1)) {
        if (state.gear === 1) state.gear = isBike ? 0 : 0;
        else if (state.gear === 0 && !isBike && Math.abs(speedMs) < 1.5) state.gear = -1;
        else if (state.gear > 0) state.gear -= 1;
        state.shiftTimer = eng.shiftTime * 0.85;
        state.shiftDir = -1;
      }
      /* Manual clutch pedal (0=pressed/open, 1=released/closed) */
      state.clutch = params.clutchPressed ? 0.05 : 1.0;
    } else {
      state.clutch = state.shiftTimer > 0 ? 0.15 : 1.0;
      /* Automatic reverse switching for cars only */
      if (!isBike) {
        if (state.gear === -1) {
          if (throttle > 0.12 && speedMs > -0.6) {
            state.gear = 1;
            state.reverseHold = 0;
          }
        } else if (brake > 0.25 && throttle < 0.05 && Math.abs(speedMs) < 0.6) {
          state.reverseHold += dt;
          if (state.reverseHold > 0.52) {
            state.gear = -1;
            state.reverseHold = 0;
          }
        } else {
          state.reverseHold = 0;
          if (state.gear === 0 && (throttle > 0.05 || Math.abs(speedMs) > 0.2)) state.gear = 1;
        }
      } else if (state.gear <= 0) {
        state.gear = 1;
      }
    }

    if (!manual && state.gear === -1) {
      // Hold S to manoeuvre. Taper reverse power approaching 25 km/h and
      // let W brake immediately, even while the S input is ramping down.
      throttle = throttle > .12 ? 0 : brake * .44 * clamp((speedMs+7)/2,0,1);
    }
    const ratio = gearRatioFor(eng, state.gear);
    const totalRatio = Math.abs(ratio) * eng.finalDrive;
    const wheelOmega = Math.abs(speedMs) / Math.max(vehicle.wheelRadius, 0.1);
    const wheelCoupledRpm = wheelOmega * totalRatio * (60 / (2 * Math.PI));

    /* Automatic gear shifts based on RPM */
    if (!manual && state.gear > 0 && state.shiftTimer <= 0) {
      const gears = eng.gearRatios.length;
      if (wheelCoupledRpm > eng.redlineRpm * eng.shiftUpFrac && state.gear < gears && speedMs > 1.5) {
        state.gear += 1;
        state.shiftTimer = eng.shiftTime;
        state.shiftDir = 1;
      } else if (state.gear > 1) {
        const lowerRatio = gearRatioFor(eng, state.gear - 1) * eng.finalDrive;
        const lowerRpm = wheelOmega * lowerRatio * (60 / (2 * Math.PI));
        if (wheelCoupledRpm < eng.redlineRpm * eng.shiftDownFrac && lowerRpm < eng.redlineRpm * 0.84) {
          state.gear -= 1;
          state.shiftTimer = eng.shiftTime * 0.65;
          state.shiftDir = -1;
        }
      }
    }

    const activeRatio = gearRatioFor(eng, state.gear);
    const activeTotalRatio = Math.abs(activeRatio) * eng.finalDrive;
    const coupledRpm = wheelOmega * activeTotalRatio * (60 / (2 * Math.PI));

    /* Clutch slip on launch / neutral revving */
    const freeRevTarget = eng.idleRpm + throttle * (eng.redlineRpm - eng.idleRpm) * 0.92;
    let targetRpm;
    if (state.gear === 0 || state.clutch < 0.2) {
      targetRpm = freeRevTarget;
    } else if (Math.abs(speedMs) < 3.2 && Math.abs(state.gear) === 1) {
      const launchTarget = eng.idleRpm + throttle * (eng.redlineRpm * 0.48 - eng.idleRpm);
      targetRpm = Math.max(coupledRpm, launchTarget);
      state.clutch = clamp(0.35 + (Math.abs(speedMs) / 3.2) * 0.65, 0.35, 1.0);
    } else {
      targetRpm = Math.max(eng.idleRpm, coupledRpm);
    }

    /* Rev limiter fuel cut */
    state.limiterCut = targetRpm >= eng.cutRpm;
    if (targetRpm > eng.cutRpm) targetRpm = eng.redlineRpm * 0.985;

    const rpmBlend = (state.gear === 0 || state.clutch < 0.2) ? 10 : 18;
    state.rpm += (targetRpm - state.rpm) * Math.min(1, dt * rpmBlend);
    state.rpm = clamp(state.rpm, eng.idleRpm, eng.cutRpm);

    /* Shift LED progression (starts lighting at 72% redline) */
    state.shiftLight = clamp((state.rpm - eng.redlineRpm * 0.72) / (eng.redlineRpm * 0.24), 0, 1);
    state.overRev = state.rpm >= eng.redlineRpm * 0.96;

    /* Fuel check (graceful limp if empty) */
    const outOfFuel = state.fuelLiters <= 0.01;
    const fuelMul = outOfFuel ? 0.15 : 1.0;

    /* Engine torque calculation */
    const rpmFrac = (state.rpm - eng.idleRpm) / Math.max(100, eng.redlineRpm - eng.idleRpm);
    const peakTorque = computePeakTorqueNm(eng);
    const curveMul = sampleTorqueCurve(eng.torqueCurve, rpmFrac);

    let torqueNm = 0;
    if (throttle > 0.01 && !state.limiterCut && state.shiftTimer <= 0 && state.gear !== 0) {
      // Single-speed electrics deliver constant launch torque up to base speed,
      // then taper at the motor power limit.
      const motorNm = eng.electric ? eng.peakPowerKw * 1000 /
        Math.max(eng.redlineRpm * .38, coupledRpm) * 30 / Math.PI : peakTorque * curveMul;
      torqueNm = motorNm * throttle * fuelMul * damagePowerMul;
    } else if (throttle <= 0.01 && state.gear !== 0 && Math.abs(speedMs) > 0.8) {
      /* Engine braking proportional to RPM */
      torqueNm = -(eng.engineBrakeNm * (0.35 + 0.65 * clamp(rpmFrac, 0, 1)));
    }

    // Exhaust load builds pressure gradually and bleeds off on lift / shifts.
    const targetBoost = eng.turbo && throttle > .25 && state.gear > 0 && !state.shiftTimer
      ? clamp((rpmFrac-.2)*2,0,1) * throttle : 0;
    const pressure = state.boostPressure || 0;
    state.boostPressure = pressure + (targetBoost-pressure)*(1-Math.exp(-dt/(targetBoost>pressure? .41:.16)));
    state.overboost = eng.turbo && params.nitro && ruleset !== C.RULESET.ARCADE &&
      state.boostPressure>.42 && (state.boostHeat || 0)<1 && !state.cooling;
    state.boostHeat = clamp((state.boostHeat || 0) + dt*(state.overboost? .18:-.085),0,1);
    if (state.boostHeat>=1) state.cooling=true;
    if (state.boostHeat<.32) state.cooling=false;
    if (eng.turbo && torqueNm>0) torqueNm *= .86 + state.boostPressure * (state.overboost? .32:.14);

    /* ERS hybrid system (Formula 1 only, independent of Arcade nitro) */
    state.ersDeployingKw = 0;
    state.ersRegenKw = 0;
    let ersForce = 0;
    if (vehicle.energy.ers) {
      if (params.ersMode && C.ERS_MODE[params.ersMode.toUpperCase()]) {
        state.ersMode = params.ersMode;
      }
      const maxMj = vehicle.energy.ersMaxMj || 4.0;
      const deployCap = state.ersLapDeployedMj < maxMj;
      const wantDeploy = (throttle > 0.6 && state.gear > 0 && state.ersSoC > 0.04 && deployCap) &&
        (state.ersMode === C.ERS_MODE.OVERTAKE || (state.ersMode === C.ERS_MODE.BALANCED && speedMs > 28));
      if (wantDeploy) {
        const powerFactor = state.ersMode === C.ERS_MODE.OVERTAKE ? 1.0 : 0.62;
        const kw = vehicle.energy.ersPowerKw * powerFactor;
        const mjUsed = (kw / 1000) * dt;
        state.ersSoC = clamp(state.ersSoC - mjUsed / maxMj, 0, 1);
        state.ersLapDeployedMj += mjUsed;
        state.ersDeployingKw = kw;
        ersForce = (kw * 1000) / Math.max(Math.abs(speedMs), 8);
      } else if (brake > 0.15 && speedMs > 8 && state.ersSoC < 1.0) {
        const regenScale = state.ersMode === C.ERS_MODE.HARVEST ? 1.0 : 0.7;
        const kw = Math.min(vehicle.energy.ersPowerKw, brake * 110 * regenScale);
        const mjGain = (kw / 1000) * dt * 0.85;
        state.ersSoC = clamp(state.ersSoC + mjGain / maxMj, 0, 1);
        state.ersRegenKw = kw;
      }
    }

    /* Nitro: strictly disabled in SIMULATOR mode and on disallowed vehicles (F1/MotoGP). */
    const nitroAllowed = ruleset === C.RULESET.ARCADE && vehicle.nitroAllowedInArcade !== false;
    state.nitroActive = !!(nitroAllowed && params.nitro && throttle > 0.1 && state.gear > 0 && state.nitro > 0.01);
    if (state.nitroActive) {
      state.nitro = Math.max(0, state.nitro - dt * 0.28);
      torqueNm *= 1.42;
    } else if (nitroAllowed) {
      state.nitro = Math.min(1, state.nitro + dt * 0.05);
    }

    /* Consume fuel proportionally to throttle and RPM */
    if (!outOfFuel && throttle > 0.02) {
      const distKm = Math.abs(speedMs) * dt / 1000;
      state.fuelLiters = Math.max(0, state.fuelLiters - distKm * (vehicle.energy.fuelBurnPerKm || 0.12) * (0.4 + 0.6 * throttle));
    }

    state.engineTorqueNm = torqueNm;

    /* Wheel force at contact patch */
    const sign = state.gear < 0 ? -1 : 1;
    let wheelForce = 0;
    if (state.gear !== 0) {
      const drivelineEff = 0.88;
      wheelForce = (torqueNm * activeTotalRatio * drivelineEff * state.clutch) / Math.max(vehicle.wheelRadius, 0.1);
      wheelForce = wheelForce * sign + ersForce * sign;
    }
    state.wheelDriveForce = wheelForce;

    /* Axle split according to FWD / RWD / AWD layout */
    let frontFrac = 0;
    let rearFrac = 1;
    if (vehicle.drivetrain === DT.FWD) {
      frontFrac = 1;
      rearFrac = 0;
    } else if (vehicle.drivetrain === DT.AWD) {
      frontFrac = vehicle.diff.frontSplit != null ? vehicle.diff.frontSplit : 0.45;
      rearFrac = 1 - frontFrac;
    }

    return {
      totalDriveForce: wheelForce,
      frontForce: wheelForce * frontFrac,
      rearForce: wheelForce * rearFrac,
      diffLock: throttle > 0.05 ? (vehicle.diff ? vehicle.diff.lockAccel : 0.35) : (vehicle.diff ? vehicle.diff.lockCoast : 0.15)
    };
  }

  /**
   * Computes left/right wheel torque distribution across a driven axle using a limited-slip diff model.
   */
  function applyDifferential(axleForce, wheelSpeedDiff, lockRatio) {
    // Right-minus-left speed. Transfer torque away from the faster shaft.
    // Limit lock torque to a fraction of delivered axle torque, including coast.
    const transfer = Math.abs(axleForce)*.25*lockRatio*Math.tanh(wheelSpeedDiff/10);
    return {left: axleForce*.5 + transfer, right: axleForce*.5 - transfer};
  }

  LD.Sim.Drivetrain = {
    sampleTorqueCurve: sampleTorqueCurve,
    computePeakTorqueNm: computePeakTorqueNm,
    createDrivetrainState: createDrivetrainState,
    stepDrivetrain: stepDrivetrain,
    applyDifferential: applyDifferential,
    gearRatioFor: gearRatioFor
  };
})();
