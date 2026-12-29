/* Lighting Dash 3D — 4-wheel car and Formula 1 vehicle dynamics model.
 *
 * Implements:
 * - Four-wheel raycast suspension with spring force, bump/rebound damping and anti-roll bars.
 * - Longitudinal and lateral weight transfer (CoG height, wheelbase, track width).
 * - Ackermann-style steering geometry and speed-sensitive steering limits.
 * - Understeer / oversteer balance driven by FWD / RWD / AWD split, diff lock and tire slip.
 * - Aerodynamic drag, front/rear downforce and F1 DRS flap.
 * - Configurable ABS and traction control (TC) assists.
 * - Handbrake rear-axle lock for suitable cars.
 */
(function () {
  'use strict';

  window.LD = window.LD || {};
  LD.Sim = LD.Sim || {};

  const C = LD.Sim.CONSTANTS;
  const Tire = LD.Sim.TireModel;
  const DT = LD.Sim.Drivetrain;

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function createCarState(vehicle) {
    const wheels = ['FL', 'FR', 'RL', 'RR'].map(function (name, idx) {
      const isFront = idx < 2;
      const isLeft = idx % 2 === 0;
      return {
        id: name,
        isFront: isFront,
        isLeft: isLeft,
        localX: (isLeft ? -1 : 1) * (vehicle.trackWidth * 0.5),
        localZ: (isFront ? 1 : -1) * (vehicle.wheelbase * 0.5),
        compression: 0.06,
        prevCompression: 0.06,
        normalLoad: 0,
        slipRatio: 0,
        slipAngle: 0,
        fx: 0,
        fy: 0,
        wheelSpinAngle: 0,
        wheelOmega: 0,
        steerAngle: 0,
        surface: 'asphalt',
        grounded: true,
        locked: false,
        spinning: false,
        skidIntensity: 0,
        tempC: (vehicle.tire.optimalTempC || 85) - 22,
        wear: 0
      };
    });

    return {
      wheels: wheels,
      drivetrain: DT.createDrivetrainState(vehicle),
      steerAngle: 0,
      longAccel: 0,
      latAccel: 0,
      speedMs: 0,
      forwardSpeedMs: 0,
      lateralSpeedMs: 0,
      downforceN: 0,
      dragN: 0,
      drsActive: false,
      absActive: false,
      tcActive: false,
      handbrakeActive: false,
      offroad: false,
      pitchTarget: 0,
      rollTarget: 0,
      wheelieDeg: 0,
      leanDeg: 0,
      tireSimActive: true,
      damageState: null
    };
  }

  /**
   * Advances a 4-wheel car or F1 vehicle by one fixed physics step dt.
   */
  function stepCar(carState, body, vehicle, controls, bridge, groundQuery, dt) {
    const dmg = carState.damageState || {};
    const susp = vehicle.suspension;
    const steerCfg = vehicle.steering;
    const brakeCfg = vehicle.brakes;
    const aeroCfg = vehicle.aero;

    const sinY = Math.sin(body.yaw);
    const cosY = Math.cos(body.yaw);
    /* Forward unit vector (0,0,1) rotated by yaw around +Y. Right unit vector (cos, 0, -sin). */
    const fwdX = sinY, fwdZ = cosY;
    const rightX = cosY, rightZ = -sinY;

    /* Transform world velocity into car local frame. */
    const vFwd = body.velocity.x * fwdX + body.velocity.z * fwdZ;
    const vLat = body.velocity.x * rightX + body.velocity.z * rightZ;
    const speedAbs = Math.hypot(vFwd, vLat);
    carState.forwardSpeedMs = vFwd;
    carState.lateralSpeedMs = vLat;
    carState.speedMs = speedAbs;

    /* --- 1. Steering response, speed sensitivity & damage pull --- */
    const steerInput = clamp(controls.steer || 0, -1, 1);
    const speedFactor = 1 / (1 + Math.pow(speedAbs / 28, 1.35) * steerCfg.speedSensitive);
    let maxSteerRad = steerCfg.maxAngleDeg * C.DEG_TO_RAD * speedFactor;
    // A full keyboard command requests usable cornering lock at speed.
    // The tyre slip allowance keeps the rack responsive on long sweeping bends.
    const assist = controls.player && !controls.handbrake ? controls.stability ?? .75 : 0;
    const grip = (controls.grip ?? 1) * (carState.offroad ? .55 : 1);
    const loadG = carState.downforceN / (vehicle.mass * C.GRAVITY);
    const lateralLimit = C.GRAVITY * vehicle.tire.peakMu * grip * (.95 + .55 * loadG);
    if (controls.player) {
      const lock = Math.atan2(vehicle.wheelbase * lateralLimit, speedAbs * speedAbs);
      maxSteerRad = Math.min(maxSteerRad, lock + (.105 - .055 * assist) * grip);
    }
    const targetSteer = steerInput * maxSteerRad;
    const rate = Math.abs(steerInput) > Math.abs(carState.steerAngle / Math.max(0.01, maxSteerRad))
      ? steerCfg.rate : steerCfg.returnRate;
    carState.steerAngle += (targetSteer - carState.steerAngle) * Math.min(1, dt * rate * (controls.player ? (rate === steerCfg.returnRate ? 1.9 : 1.38) : 1));
    if (!steerInput && Math.abs(carState.steerAngle)<1e-5) carState.steerAngle=0;
    const damagedSteer = carState.steerAngle * (1 - .22*Math.abs(dmg.steeringPull || 0));

    /* --- 2. DRS flap (Formula 1 only, above 140 km/h with throttle open) --- */
    const wantDrs = aeroCfg.drsAvailable && controls.drs && controls.throttle > 0.5 && vFwd > 38 && Math.abs(steerInput) < 0.35;
    carState.drsActive = wantDrs;
    const drsDragMul = wantDrs ? (aeroCfg.drsDragMul || 0.72) : 1.0;
    const drsDfMul = wantDrs ? (aeroCfg.drsDownforceMul || 0.64) : 1.0;
    const aeroDmgLoss = 1 - clamp(dmg.aeroLoss || 0, 0, 0.55);

    /* --- 3. Aerodynamic drag & front/rear downforce --- */
    const q = 0.5 * C.AIR_DENSITY * vFwd * vFwd;
    const dragAero = q * aeroCfg.cdA * drsDragMul * (1 + (dmg.aeroLoss || 0) * 0.45);
    const dfFront = Math.max(0, q * aeroCfg.clAFront * drsDfMul * aeroDmgLoss);
    const dfRear = Math.max(0, q * aeroCfg.clARear * drsDfMul * aeroDmgLoss);
    carState.dragN = dragAero;
    carState.downforceN = dfFront + dfRear;

    /* --- 4. Four-wheel suspension raycasts & anti-roll transfer --- */
    const halfW = vehicle.trackWidth * 0.5;
    const halfL = vehicle.wheelbase * 0.5;
    const weightF = vehicle.mass * C.GRAVITY * vehicle.weightFront;
    const weightR = vehicle.mass * C.GRAVITY * (1 - vehicle.weightFront);

    /* Dynamic longitudinal & lateral weight transfer from previous step's accelerations. */
    const longTransfer = (vehicle.mass * carState.longAccel * vehicle.cogHeight) / Math.max(0.5, vehicle.wheelbase);
    const latTransfer = (vehicle.mass * carState.latAccel * vehicle.cogHeight) / Math.max(0.5, vehicle.trackWidth);
    const latTransferF = latTransfer * 0.54;
    const latTransferR = latTransfer * 0.46;

    let offroadCount = 0;
    for (let i = 0; i < 4; i++) {
      const w = carState.wheels[i];
      const wx = body.position.x + rightX * w.localX + fwdX * w.localZ;
      const wz = body.position.z + rightZ * w.localX + fwdZ * w.localZ;
      const mountY = body.position.y + 0.08 + (body.slopeX||0)*(wx-body.position.x) + (body.slopeZ||0)*(wz-body.position.z);
      const ray = bridge.raycastGround(wx, mountY, wz, susp.restLength + vehicle.wheelRadius, groundQuery);
      w.grounded = ray.hit;
      w.surface = ray.surface;
      if (ray.surface === 'grass' || ray.surface === 'gravel') offroadCount++;

      w.prevCompression = w.compression;
      const rawComp = ray.hit
        ? clamp((susp.restLength + vehicle.wheelRadius) - ray.distance, 0, susp.travel)
        : 0;
      w.compression += (rawComp - w.compression) * Math.min(1, dt * 22);
    }
    carState.offroad = offroadCount >= 2;

    /* Compute static + aero + transfer + spring/damper + anti-roll load per corner. */
    const arbF = (carState.wheels[0].compression - carState.wheels[1].compression) * susp.antiRollF;
    const arbR = (carState.wheels[2].compression - carState.wheels[3].compression) * susp.antiRollR;

    for (let i = 0; i < 4; i++) {
      const w = carState.wheels[i];
      const compVel = (w.compression - w.prevCompression) / dt;
      const k = w.isFront ? susp.springF : susp.springR;
      const c = compVel >= 0
        ? (w.isFront ? susp.damperBumpF : susp.damperBumpR)
        : (w.isFront ? susp.damperReboundF : susp.damperReboundR);
      const baseLoad = (w.isFront ? (weightF + dfFront - longTransfer) : (weightR + dfRear + longTransfer)) * 0.5;
      const latSign = w.isLeft ? 1 : -1;
      const arbForce = (w.isFront ? arbF : arbR) * (w.isLeft ? 1 : -1);
      const cornerSusp = (w.compression - susp.travel * 0.25) * k * 0.22 + compVel * c * 0.14;
      const load = baseLoad + latSign * (w.isFront ? latTransferF : latTransferR) + arbForce * 0.35 + cornerSusp;
      w.normalLoad = w.grounded ? Math.max(0, load) : 0;
    }

    /* --- 5. Drivetrain & differential --- */
    const driveOut = DT.stepDrivetrain(carState.drivetrain, vehicle, {
      throttle: controls.throttle,
      brake: controls.brake,
      speedMs: vFwd,
      manual: !!controls.manualTransmission,
      shiftUp: !!controls.shiftUp,
      shiftDown: !!controls.shiftDown,
      clutchPressed: !!controls.clutch,
      ruleset: controls.ruleset,
      ersMode: controls.ersMode,
      nitro: !!controls.nitro,
      damagePowerMul: 1 - clamp(dmg.powerLoss || 0, 0, 0.45)
    }, dt);

    const frontPair = DT.applyDifferential(driveOut.frontForce, (carState.wheels[1].wheelOmega - carState.wheels[0].wheelOmega), driveOut.diffLock);
    const rearPair = DT.applyDifferential(driveOut.rearForce, (carState.wheels[3].wheelOmega - carState.wheels[2].wheelOmega), driveOut.diffLock);

    /* --- 6. Brake force, ABS and Handbrake --- */
    const handbrakeOn = !!controls.handbrake && brakeCfg.handbrakeRear > 0;
    carState.handbrakeActive = handbrakeOn;
    const brakeInput = clamp(controls.brake || 0, 0, 1);
    const autoReverse = !controls.manualTransmission && carState.drivetrain.gear === -1;
    const brakeMul = autoReverse ? controls.throttle || 0 : brakeInput;
    const absEnabled = controls.absEnabled !== false;
    const tcEnabled = controls.tcEnabled !== false;

    let absTriggered = false;
    let tcTriggered = false;
    let sumFx = 0;
    let sumFy = 0;
    let sumYawTorque = 0;

    for (let i = 0; i < 4; i++) {
      const w = carState.wheels[i];
      const surf = C.SURFACES[w.surface] || C.SURFACES.asphalt;

      /* Ackermann steering angles on front wheels */
      let delta = 0;
      if (w.isFront) {
        const insideBoost = (damagedSteer > 0 && !w.isLeft) || (damagedSteer < 0 && w.isLeft)
          ? (1 + 0.14 * steerCfg.ackermann) : (1 - 0.08 * steerCfg.ackermann);
        delta = damagedSteer * insideBoost;
      }
      w.steerAngle = delta;

      /* Local velocity at wheel contact patch */
      const wxVelFwd = vFwd - body.yawRate * w.localX;
      const wxVelLat = vLat + body.yawRate * w.localZ;

      const cosD = Math.cos(delta);
      const sinD = Math.sin(delta);
      const vWheelLong = wxVelFwd * cosD + wxVelLat * sinD;
      const vWheelLat = -wxVelFwd * sinD + wxVelLat * cosD;

      /* Slip angle with low-speed stabilization to prevent singularities at standstill */
      const denom = Math.max(Math.abs(vWheelLong), vehicle.tire.B * vehicle.tire.C * C.GRAVITY * vehicle.tire.peakMu * dt * 2.5);
      let slipAngle = Math.atan2(vWheelLat, denom);
      if (w.isFront && vehicle.tire.understeerBias) {
        slipAngle *= (1 - vehicle.tire.understeerBias * 0.45);
      }

      /* Drive + brake force requested on this corner */
      let driveF = i === 0 ? frontPair.left : i === 1 ? frontPair.right : i === 2 ? rearPair.left : rearPair.right;
      const cornerBrakeMax = brakeCfg.maxForce * (w.isFront ? brakeCfg.biasFront : (1 - brakeCfg.biasFront)) * 0.5;
      let brakeF = brakeMul * cornerBrakeMax;
      if (handbrakeOn && !w.isFront) brakeF = Math.max(brakeF, brakeCfg.handbrakeRear * 0.5);

      const maxGrip = Math.max(10, w.normalLoad * vehicle.tire.peakMu * surf.grip);
      let reqLong = driveF - (Math.abs(vWheelLong) > 0.15 ? Math.sign(vWheelLong) * brakeF : 0);

      /* Longitudinal slip ratio estimate from requested force vs available grip */
      let slipRatio = clamp(reqLong / Math.max(maxGrip * 1.15, 1), -1.5, 1.5);
      if (handbrakeOn && !w.isFront && Math.abs(vWheelLong) > 0.6) {
        slipRatio = -Math.sign(vWheelLong) * 0.85;
      }

      /* ABS: pulse brake force if lockup slip threshold exceeded */
      if (absEnabled && brakeMul > 0.25 && !handbrakeOn && slipRatio < -0.24 && Math.abs(vWheelLong) > 2.5) {
        absTriggered = true;
        slipRatio = -0.16;
        if (controls.player) reqLong = Math.max(reqLong, -maxGrip * (controls.grip ?? 1) * .9);
        else reqLong *= .68;
      }

      /* TC: cut throttle drive if wheelspin slip threshold exceeded */
      if (tcEnabled && driveF > 0 && slipRatio > 0.22 && Math.abs(vWheelLong) > 0.5) {
        tcTriggered = true;
        slipRatio = 0.14;
        // Cap force progressively without cancelling the brake pedal.
        if (controls.player) reqLong = Math.min(reqLong, maxGrip * (controls.grip ?? 1) * .89);
        else reqLong = driveF * .58;
      }

      const thermalMul = carState.tireSimActive
        ? Tire.thermalGripMultiplier(w.tempC, vehicle.tire.optimalTempC || 85, w.wear)
        : 1.0;
      const dmgGripMul = 1 - clamp((dmg.wheelGripLoss && dmg.wheelGripLoss[w.id]) || 0, 0, 0.45);

      const forces = Tire.computeTireForces({
        normalLoad: w.normalLoad,
        slipRatio: slipRatio,
        slipAngle: slipAngle,
        tire: vehicle.tire,
        surfaceGrip: surf.grip * (controls.grip ?? 1),
        thermalMul: thermalMul,
        damageMul: dmgGripMul
      });

      /* Keep brake/drive direction accurate when moving very slowly */
      let fxWheel = Math.sign(forces.fx)*Math.min(Math.abs(forces.fx),Math.abs(reqLong));
      let fyWheel = forces.fy;
      if (Math.abs(vWheelLong) < 0.35 && brakeMul > 0.2 && Math.abs(driveF) < 200) {
        fxWheel = -vWheelLong * vehicle.mass * 2.5;
      }

      w.fx = fxWheel;
      w.fy = fyWheel;
      w.slipRatio = slipRatio;
      w.slipAngle = slipAngle;
      w.locked = forces.locked || (handbrakeOn && !w.isFront && Math.abs(vWheelLong) > 1.0);
      w.spinning = forces.spinning;
      // Utilisation peaks even on clean launches. Leave rubber only on sliding tyres.
      const sliding = Math.max(Math.abs(slipAngle)*1.6,Math.abs(slipRatio));
      w.skidIntensity = speedAbs < 2 ? 0 : clamp((sliding-.17)*4 + (w.locked ? .6 : 0),0,1);

      /* Update tire temperature & wear from real slip work */
      if (carState.tireSimActive) {
        const slipWork = Math.abs(fxWheel * slipRatio * Math.max(speedAbs, 2)) + Math.abs(fyWheel * slipAngle * Math.max(speedAbs, 2));
        Tire.updateTireState(w, slipWork, speedAbs, vehicle.tire.optimalTempC || 85, 24, dt);
      }

      /* Wheel spin angle for 3D visual rotation */
      w.wheelOmega = w.locked ? 0 : (vWheelLong / Math.max(vehicle.wheelRadius, 0.1)) * (1 + clamp(slipRatio, -0.3, 0.5) * 0.4);
      w.wheelSpinAngle += w.wheelOmega * dt;

      /* Rotate wheel force back into car body frame */
      const fBodyX = fxWheel * sinD + fyWheel * cosD;
      const fBodyZ = fxWheel * cosD - fyWheel * sinD;
      sumFx += fBodyZ;
      sumFy += fBodyX;
      /* Yaw torque around +Y: r x F => (z * Fx - x * Fz) */
      sumYawTorque += (w.localZ * fBodyX - w.localX * fBodyZ);
    }

    carState.absActive = absTriggered;
    carState.tcActive = tcTriggered;

    /* Rolling resistance + aero drag + surface drag */
    const avgSurf = C.SURFACES[carState.wheels[0].surface] || C.SURFACES.asphalt;
    const rollRes = vehicle.mass * C.GRAVITY * vehicle.tire.rollCrr * avgSurf.rollMul;
    const extraDrag = avgSurf.dragAdd * vehicle.mass * 0.8;
    const signFwd = Math.abs(vFwd) > 0.05 ? Math.sign(vFwd) : 0;
    sumFx -= signFwd * (dragAero + rollRes + extraDrag);

    /* Keep stationary cars firmly stopped instead of creeping */
    if (!autoReverse && speedAbs < 0.25 && controls.throttle < 0.04 && (controls.brake > 0.1 || Math.abs(carState.drivetrain.gear) !== 1)) {
      body.velocity.x *= Math.max(0, 1 - dt * 12);
      body.velocity.z *= Math.max(0, 1 - dt * 12);
      body.yawRate *= Math.max(0, 1 - dt * 14);
      carState.longAccel = 0;
      carState.latAccel = 0;
    } else {
      const aLong = sumFx / vehicle.mass;
      const aLat = sumFy / vehicle.mass;
      carState.longAccel = aLong;
      carState.latAccel = aLat;

      const worldFx = fwdX * sumFx + rightX * sumFy;
      const worldFz = fwdZ * sumFx + rightZ * sumFy;
      bridge.applyForceWorld(body.id, worldFx, 0, worldFz, dt);

      const yawDamp = body.yawRate * vehicle.inertia.y * (1.8 + speedAbs * 0.06);
      body.yawRate += ((sumYawTorque - yawDamp) / vehicle.inertia.y) * dt;
      if (assist > 0 && vFwd > 3) {
        // Simulate stability control with a bounded correcting moment.
        // Positive side velocity means the nose trails the actual velocity.
        const desired = steerInput * Math.min(vFwd * Math.tan(maxSteerRad) / vehicle.wheelbase,
          lateralLimit / vFwd);
        const slip = Math.atan2(vLat, vFwd);
        const correction = (desired - body.yawRate) * 8 + slip * 20;
        const blend = clamp((vFwd - 3) / 12, 0, 1);
        body.yawRate += clamp(correction, -5, 5) * assist * blend * dt;
      }
      body.yawRate = clamp(body.yawRate, -3.4, 3.4);
    }

    /* Visual body pitch & roll driven by real acceleration (clamped smoothly) */
    carState.pitchTarget = clamp(-carState.longAccel * (vehicle.cogHeight / vehicle.wheelbase) * 0.048, -0.075, 0.075);
    carState.rollTarget = clamp(carState.latAccel * (vehicle.cogHeight / vehicle.trackWidth) * 0.052, -0.10, 0.10);
    body.pitch += (carState.pitchTarget - body.pitch) * Math.min(1, dt * 10);
    body.roll += (carState.rollTarget - body.roll) * Math.min(1, dt * 10);

    return carState;
  }

  LD.Sim.CarDynamics = {
    createCarState: createCarState,
    stepCar: stepCar
  };
})();
