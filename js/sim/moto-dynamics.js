/* Lighting Dash 3D — dedicated two-wheel motorcycle dynamics (NOT a car).
 *
 * Implements:
 * - Countersteering roll impulse and speed-dependent lean balance.
 * - Distinct max lean angle, lean rate, trail/rake feel for Cruiser, Superbike and MotoGP.
 * - Independent front/rear suspension dive and squat.
 * - Tire grip with lean-angle camber thrust and friction ellipse.
 * - Acceleration wheelie tendency (modulated by MotoGP winglet aero + anti-wheelie).
 * - Braking stability and stoppie pitch under heavy front braking.
 * - Controlled non-graphic low-side/tip-over fall and automatic upright recovery state.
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

  function createMotoState(vehicle) {
    const optT = (vehicle.tire.optimalTempC || 88) - 20;
    return {
      wheels: [
        {
          id: 'F', isFront: true, compression: 0.05, prevCompression: 0.05,
          normalLoad: 0, slipRatio: 0, slipAngle: 0, fx: 0, fy: 0,
          wheelSpinAngle: 0, wheelOmega: 0, steerAngle: 0, surface: 'asphalt',
          grounded: true, locked: false, spinning: false, skidIntensity: 0, tempC: optT, wear: 0
        },
        {
          id: 'R', isFront: false, compression: 0.06, prevCompression: 0.06,
          normalLoad: 0, slipRatio: 0, slipAngle: 0, fx: 0, fy: 0,
          wheelSpinAngle: 0, wheelOmega: 0, steerAngle: 0, surface: 'asphalt',
          grounded: true, locked: false, spinning: false, skidIntensity: 0, tempC: optT, wear: 0
        }
      ],
      drivetrain: DT.createDrivetrainState(vehicle),
      steerAngle: 0,
      countersteerTorque: 0,
      leanRad: 0,
      leanDeg: 0,
      leanRate: 0,
      wheelieRad: 0,
      wheelieDeg: 0,
      wheelieRate: 0,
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
      antiWheelieActive: false,
      offroad: false,
      tireSimActive: true,
      /* Non-graphic fall & recovery state */
      fallen: false,
      fallTimer: 0,
      fallSide: 1,
      damageState: null
    };
  }

  function stepMoto(motoState, body, vehicle, controls, bridge, groundQuery, dt) {
    const dmg = motoState.damageState || {};
    const bikeCfg = vehicle.bike;
    const susp = vehicle.suspension;
    const aeroCfg = vehicle.aero;
    const totalMass = vehicle.totalMass || (vehicle.mass + (vehicle.riderMass || 70));

    const sinY = Math.sin(body.yaw);
    const cosY = Math.cos(body.yaw);
    const fwdX = sinY, fwdZ = cosY;
    const rightX = cosY, rightZ = -sinY;

    const vFwd = body.velocity.x * fwdX + body.velocity.z * fwdZ;
    const vLat = body.velocity.x * rightX + body.velocity.z * rightZ;
    const speedAbs = Math.hypot(vFwd, vLat);
    motoState.forwardSpeedMs = vFwd;
    motoState.lateralSpeedMs = vLat;
    motoState.speedMs = speedAbs;

    /* --- Handle controlled fall & automatic upright recovery --- */
    if (motoState.fallen) {
      motoState.fallTimer -= dt;
      motoState.leanRad += (motoState.fallSide * 1.28 - motoState.leanRad) * Math.min(1, dt * 8);
      motoState.leanDeg = motoState.leanRad * C.RAD_TO_DEG;
      motoState.wheelieRad *= Math.max(0, 1 - dt * 10);
      motoState.wheelieDeg = motoState.wheelieRad * C.RAD_TO_DEG;
      body.velocity.x *= Math.max(0, 1 - dt * 2.8);
      body.velocity.z *= Math.max(0, 1 - dt * 2.8);
      body.yawRate *= Math.max(0, 1 - dt * 5);
      body.roll = motoState.leanRad;
      body.pitch = 0;
      if (motoState.fallTimer <= 0) {
        motoState.fallen = false;
        motoState.leanRad = 0;
        motoState.leanDeg = 0;
        motoState.leanRate = 0;
        body.roll = 0;
      }
      return motoState;
    }

    const steerInput = clamp(controls.steer || 0, -1, 1);
    const maxLeanRad = bikeCfg.maxLeanDeg * C.DEG_TO_RAD;

    /* --- 1. Countersteering & dynamic lean balance ---
     * To lean right (positive lean), rider briefly countersteers left at speed,
     * generating roll torque that drops the bike into the turn, then steers into it.
     */
    const speedStabilize = clamp(speedAbs / 12, 0.15, 1.0);
    // Reserve some of the available grip for the driven rear tyre or braking.
    const load = Math.max(controls.throttle || 0, controls.brake || 0);
    const safeLean = Math.atan(vehicle.tire.peakMu * (controls.grip ?? 1) * (.97 - .18*load));
    const leanCap = controls.player && controls.tcEnabled!==false ? Math.min(maxLeanRad,safeLean) : maxLeanRad;
    const targetLean = steerInput * leanCap * speedStabilize;
    const leanError = targetLean - motoState.leanRad;
    /* Countersteer spike proportional to lean rate demand */
    motoState.countersteerTorque = leanError * bikeCfg.countersteerGain;
    const recovering = Math.abs(targetLean) < Math.abs(motoState.leanRad);
    const response = controls.player ? (recovering ? 1.8 : 1.2) : 1;
    const omegaLean = response * bikeCfg.leanRate * (0.75 + 0.35 * speedStabilize);
    const leanAccel = (leanError * omegaLean * omegaLean) - (motoState.leanRate * omegaLean * 1.72);
    motoState.leanRate += leanAccel * dt;
    motoState.leanRad = clamp(motoState.leanRad + motoState.leanRate * dt, -maxLeanRad * 1.06, maxLeanRad * 1.06);
    motoState.leanDeg = motoState.leanRad * C.RAD_TO_DEG;

    /* Handlebar steer angle: direct at low speed, subtle countersteer offset at high speed */
    const lowSpeedBlend = clamp(1 - speedAbs / 8, 0, 1);
    const desiredBar = lowSpeedBlend * (steerInput * 0.42) + (1 - lowSpeedBlend) * (motoState.leanRad * 0.22 - motoState.leanRate * 0.03);
    motoState.steerAngle += (desiredBar - motoState.steerAngle) * Math.min(1, dt * 12);
    const dmgSteer = motoState.steerAngle * (1 - .22*Math.abs(dmg.steeringPull || 0));

    /* --- 2. Aerodynamics (MotoGP winglets add meaningful front downforce!) --- */
    const q = 0.5 * C.AIR_DENSITY * vFwd * vFwd;
    const dragAero = q * aeroCfg.cdA;
    const dfFront = Math.max(0, q * (aeroCfg.clAFront || 0));
    const dfRear = Math.max(0, q * (aeroCfg.clARear || 0));
    motoState.dragN = dragAero;
    motoState.downforceN = dfFront + dfRear;

    /* --- 3. Front & rear telescopic suspension --- */
    const weightF = totalMass * C.GRAVITY * vehicle.weightFront;
    const weightR = totalMass * C.GRAVITY * (1 - vehicle.weightFront);
    const longTransfer = (totalMass * motoState.longAccel * vehicle.cogHeight) / Math.max(0.5, vehicle.wheelbase);

    let offroad = false;
    for (let i = 0; i < 2; i++) {
      const w = motoState.wheels[i];
      const localZ = (w.isFront ? 1 : -1) * (vehicle.wheelbase * 0.5);
      const wx = body.position.x + fwdX * localZ;
      const wz = body.position.z + fwdZ * localZ;
      const ray = bridge.raycastGround(wx, body.position.y + 0.08 + (body.slopeX||0)*(wx-body.position.x) + (body.slopeZ||0)*(wz-body.position.z), wz, susp.restLength + vehicle.wheelRadius, groundQuery);
      w.grounded = ray.hit;
      w.surface = ray.surface;
      if (ray.surface === 'grass' || ray.surface === 'gravel') offroad = true;
      w.prevCompression = w.compression;
      const rawComp = ray.hit ? clamp((susp.restLength + vehicle.wheelRadius) - ray.distance, 0, susp.travel) : 0;
      w.compression += (rawComp - w.compression) * Math.min(1, dt * 20);
      const compVel = (w.compression - w.prevCompression) / dt;
      const k = w.isFront ? susp.springF : susp.springR;
      const c = compVel >= 0 ? (w.isFront ? susp.damperBumpF : susp.damperBumpR) : (w.isFront ? susp.damperReboundF : susp.damperReboundR);
      const staticLoad = w.isFront ? (weightF + dfFront - longTransfer) : (weightR + dfRear + longTransfer);
      w.normalLoad = w.grounded ? Math.max(0, staticLoad + compVel * c * 0.1) : 0;
    }
    motoState.offroad = offroad;

    /* --- 4. Drivetrain (RWD chain/shaft) --- */
    const driveOut = DT.stepDrivetrain(motoState.drivetrain, vehicle, {
      throttle: controls.throttle,
      brake: controls.brake,
      speedMs: vFwd,
      manual: !!controls.manualTransmission,
      shiftUp: !!controls.shiftUp,
      shiftDown: !!controls.shiftDown,
      clutchPressed: !!controls.clutch,
      ruleset: controls.ruleset,
      nitro: !!controls.nitro,
      damagePowerMul: 1 - clamp(dmg.powerLoss || 0, 0, 0.45)
    }, dt);

    /* Anti-wheelie modulation (stronger on MotoGP/Superbike when TC is enabled) */
    const wheelieLimit = 18 * C.DEG_TO_RAD;
    let rearDriveForce = driveOut.rearForce;
    let antiWheelieOn = false;
    if (controls.tcEnabled !== false && motoState.wheelieRad > 0.08 && rearDriveForce > 0) {
      const cut = clamp((motoState.wheelieRad - 0.06) / wheelieLimit, 0, 0.45) * (bikeCfg.antiWheelieDefault ?? 0.35) * 1.8;
      rearDriveForce *= (1 - cut);
      antiWheelieOn = true;
    }
    motoState.antiWheelieActive = antiWheelieOn;

    /* --- 5. Tire contact forces with lean camber thrust --- */
    const absEnabled = controls.absEnabled !== false;
    const tcEnabled = controls.tcEnabled !== false;
    let absTriggered = false;
    let tcTriggered = false;
    let sumFx = 0;
    let sumFy = 0;
    let sumYawTorque = 0;

    for (let i = 0; i < 2; i++) {
      const w = motoState.wheels[i];
      const surf = C.SURFACES[w.surface] || C.SURFACES.asphalt;
      const localZ = (w.isFront ? 1 : -1) * (vehicle.wheelbase * 0.5);
      const delta = w.isFront ? dmgSteer : 0;
      w.steerAngle = delta;

      const wxVelFwd = vFwd;
      const wxVelLat = vLat + body.yawRate * localZ;
      const vWheelLong = wxVelFwd * Math.cos(delta) + wxVelLat * Math.sin(delta);
      const vWheelLat = -wxVelFwd * Math.sin(delta) + wxVelLat * Math.cos(delta);

      const slipAngle = Math.atan2(vWheelLat, Math.max(Math.abs(vWheelLong), vehicle.tire.B * vehicle.tire.C * C.GRAVITY * vehicle.tire.peakMu * dt * 2.5));
      const brakeF = clamp(controls.brake || 0, 0, 1) * vehicle.brakes.maxForce * (w.isFront ? vehicle.brakes.biasFront : (1 - vehicle.brakes.biasFront));
      let driveF = w.isFront ? 0 : rearDriveForce;

      /* Reduce allowable braking slightly at extreme lean for realistic cornering stability */
      const leanPenalty = 1 - clamp((Math.abs(motoState.leanRad) / maxLeanRad) * 0.32, 0, 0.35);
      const rearPedal = !w.isFront && controls.handbrake ? vehicle.brakes.maxForce*.32 : 0;
      const effBrake = Math.max(rearPedal,brakeF) * leanPenalty;
      const reqLong = driveF - (Math.abs(vWheelLong) > 0.15 ? Math.sign(vWheelLong) * effBrake : 0);
      const maxGrip = Math.max(10, w.normalLoad * vehicle.tire.peakMu * surf.grip);
      let slipRatio = clamp(reqLong / Math.max(maxGrip * 1.15, 1), -1.5, 1.5);

      if (absEnabled && effBrake > 120 && slipRatio < -0.22 && Math.abs(vWheelLong) > 2.0) {
        absTriggered = true;
        slipRatio = -0.14;
      }
      if (tcEnabled && driveF > 0 && slipRatio > 0.22 && Math.abs(vWheelLong) > 0.5) {
        tcTriggered = true;
        slipRatio = 0.14;
      }

      const thermalMul = motoState.tireSimActive
        ? Tire.thermalGripMultiplier(w.tempC, vehicle.tire.optimalTempC || 88, w.wear)
        : 1.0;

      const forces = Tire.computeTireForces({
        normalLoad: w.normalLoad,
        slipRatio: slipRatio,
        slipAngle: slipAngle,
        tire: vehicle.tire,
        surfaceGrip: surf.grip * (controls.grip ?? 1),
        thermalMul: thermalMul,
        damageMul: 1 - clamp((dmg.wheelGripLoss && dmg.wheelGripLoss[w.id]) || 0, 0, 0.4),
        camberRad: motoState.leanRad
      });

      forces.fx = Math.sign(forces.fx)*Math.min(Math.abs(forces.fx),Math.abs(reqLong));
      w.fx = forces.fx;
      w.fy = forces.fy;
      w.slipRatio = slipRatio;
      w.slipAngle = slipAngle;
      w.locked = forces.locked;
      w.spinning = forces.spinning;
      w.skidIntensity = clamp(Math.max(0, forces.utilization - 0.74) / 0.26, 0, 1);
      w.wheelOmega = w.locked ? 0 : (vWheelLong / Math.max(vehicle.wheelRadius, 0.1));
      w.wheelSpinAngle += w.wheelOmega * dt;

      if (motoState.tireSimActive) {
        const slipWork = Math.abs(forces.fx * slipRatio * Math.max(speedAbs, 2)) + Math.abs(forces.fy * slipAngle * Math.max(speedAbs, 2));
        Tire.updateTireState(w, slipWork, speedAbs, vehicle.tire.optimalTempC || 88, 24, dt);
      }

      const fBodyX = forces.fx * Math.sin(delta) + forces.fy * Math.cos(delta);
      const fBodyZ = forces.fx * Math.cos(delta) - forces.fy * Math.sin(delta);
      sumFx += fBodyZ;
      sumFy += fBodyX;
      sumYawTorque += localZ * fBodyX;
    }

    motoState.absActive = absTriggered;
    motoState.tcActive = tcTriggered;

    /* Cornering turn rate from lean angle geometry (tan(lean) * g / v). */
    if (controls.player) {
      // Blend bar steering into lean steering without snapping at walking pace.
      const low = Math.tan(steerInput * .42) * vFwd / vehicle.wheelbase;
      const slip = Math.atan2(vLat, Math.max(vFwd, 6));
      const high = Math.tan(motoState.leanRad) * C.GRAVITY / Math.max(speedAbs, 6)
        + clamp(slip, -.24, .24) * 1.6;
      const blend = clamp((speedAbs - 2) / 5, 0, 1);
      body.yawRate += (low + (high-low)*blend - body.yawRate) * -Math.expm1(-dt*10);
    } else if (speedAbs > 2.2) {
      const targetYawRate = (Math.tan(motoState.leanRad) * C.GRAVITY) / Math.max(speedAbs, 6.0);
      body.yawRate += (targetYawRate - body.yawRate) * Math.min(1, dt * 8.5);
    } else {
      body.yawRate = (sumYawTorque / (totalMass * 0.6)) * dt * 10 + steerInput * (speedAbs * 0.75);
    }
    body.yawRate = clamp(body.yawRate, -3.8, 3.8);

    /* Rolling resistance + aero drag */
    const surf = C.SURFACES[motoState.wheels[0].surface] || C.SURFACES.asphalt;
    const signFwd = Math.abs(vFwd) > 0.05 ? Math.sign(vFwd) : 0;
    sumFx -= signFwd * (dragAero + totalMass * C.GRAVITY * vehicle.tire.rollCrr * surf.rollMul + surf.dragAdd * totalMass * 0.7);

    if (speedAbs < 0.25 && controls.throttle < 0.04 && controls.brake > 0.1) {
      body.velocity.x *= Math.max(0, 1 - dt * 12);
      body.velocity.z *= Math.max(0, 1 - dt * 12);
      motoState.longAccel = 0;
      motoState.latAccel = 0;
    } else {
      const aLong = sumFx / totalMass;
      motoState.longAccel = aLong;
      motoState.latAccel = sumFy / totalMass;
      bridge.applyForceWorld(body.id, fwdX * sumFx + rightX * sumFy, 0, fwdZ * sumFx + rightZ * sumFy, dt);
    }

    /* --- 6. Pitch: Wheelie under hard accel & stoppie under hard front brake --- */
    const wheelieDrive = Math.max(0, motoState.longAccel - 5.2) * bikeCfg.wheelieTorqueFactor * 0.045;
    const wingHoldDown = (dfFront / (totalMass * C.GRAVITY)) * 0.28;
    const stoppiePitch = Math.max(0, -motoState.longAccel - 7.8) * 0.032;
    const targetWheelie = clamp(wheelieDrive - wingHoldDown - stoppiePitch, -bikeCfg.stoppieLimitDeg * C.DEG_TO_RAD, 0.34);
    motoState.wheelieRate += ((targetWheelie - motoState.wheelieRad) * 26 - motoState.wheelieRate * 6.5) * dt;
    motoState.wheelieRad = clamp(motoState.wheelieRad + motoState.wheelieRate * dt, -bikeCfg.stoppieLimitDeg * C.DEG_TO_RAD, 0.38);
    motoState.wheelieDeg = motoState.wheelieRad * C.RAD_TO_DEG;

    body.roll = motoState.leanRad;
    body.pitch = -motoState.wheelieRad;

    return motoState;
  }

  /**
   * Triggers a non-graphic controlled motorcycle fall and automatic upright recovery.
   */
  function triggerFall(motoState, side, durationSec) {
    if (!motoState || motoState.fallen) return;
    motoState.fallen = true;
    motoState.fallSide = side >= 0 ? 1 : -1;
    motoState.fallTimer = clamp(durationSec || 1.6, 0.8, 3.0);
  }

  LD.Sim.MotoDynamics = {
    createMotoState: createMotoState,
    stepMoto: stepMoto,
    triggerFall: triggerFall
  };
})();
