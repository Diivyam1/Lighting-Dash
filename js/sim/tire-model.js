/* Lighting Dash 3D — Pacejka-inspired tire force, friction ellipse and thermal model. */
(function () {
  'use strict';

  window.LD = window.LD || {};
  LD.Sim = LD.Sim || {};

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  /**
   * Simplified Pacejka Magic Formula normalized shape:
   * y(x) = sin(C * atan(B * x - E * (B * x - atan(B * x))))
   */
  function magicFormula(slip, B, C, E) {
    const bx = B * slip;
    const inner = bx - E * (bx - Math.atan(bx));
    return Math.sin(C * Math.atan(inner));
  }

  /**
   * Computes tire grip multiplier from temperature and tread wear.
   * Returned only when tire simulation is enabled; cold or overheated tires lose grip.
   */
  function thermalGripMultiplier(tempC, optimalTempC, wear) {
    const diff = tempC - optimalTempC;
    const tempLoss = diff < 0
      ? clamp(Math.abs(diff) / 140, 0, 0.24)
      : clamp(diff / 95, 0, 0.28);
    const wearLoss = clamp(wear * 0.22, 0, 0.22);
    return clamp(1.0 - tempLoss - wearLoss, 0.58, 1.04);
  }

  /**
   * Updates tire temperature and wear from slip work and ambient cooling.
   */
  function updateTireState(tireState, slipWork, speedMs, optimalTempC, ambientTempC, dt) {
    const heating = slipWork * 0.00042;
    const airflowCooling = (0.04 + Math.abs(speedMs) * 0.0038) * (tireState.tempC - ambientTempC);
    tireState.tempC = clamp(tireState.tempC + (heating - airflowCooling) * dt, ambientTempC, optimalTempC + 68);
    const wearRate = (Math.max(0, slipWork - 80) * 0.00000028) * (tireState.tempC > optimalTempC + 20 ? 1.8 : 1.0);
    tireState.wear = clamp(tireState.wear + wearRate * dt, 0, 1);
  }

  /**
   * Computes combined longitudinal (Fx) and lateral (Fy) tire forces in N
   * using a friction-ellipse clamp so braking + steering share total tire traction.
   *
   * @param {object} params
   * @param {number} params.normalLoad   Vertical load Fz (N)
   * @param {number} params.slipRatio    Longitudinal slip ratio (dimensionless, -1..1+)
   * @param {number} params.slipAngle    Lateral slip angle (radians)
   * @param {object} params.tire         Vehicle tire profile
   * @param {number} params.surfaceGrip  Surface multiplier (asphalt=1, gravel=0.54, ...)
   * @param {number} params.thermalMul   Temperature & wear multiplier
   * @param {number} [params.damageMul]  Damage grip multiplier (default 1)
   * @param {number} [params.camberRad]  Optional motorcycle lean angle for camber thrust
   */
  function computeTireForces(params) {
    const fz = Math.max(0, params.normalLoad || 0);
    if (fz <= 1) return { fx: 0, fy: 0, totalSlip: 0, utilization: 0, locked: false, spinning: false };

    const t = params.tire;
    /* Subtle load sensitivity: higher normal load slightly reduces mu (real tires). */
    const loadRef = 3500;
    const loadSens = clamp(1.06 - 0.06 * (fz / loadRef), 0.86, 1.08);
    const muEff = t.peakMu * loadSens * (params.surfaceGrip ?? 1) * (params.thermalMul || 1) * (params.damageMul || 1);
    const maxForce = fz * muEff;

    const kappa = clamp(params.slipRatio || 0, -2.0, 2.0);
    const alpha = clamp(params.slipAngle || 0, -1.2, 1.2);

    const rawFxNorm = magicFormula(kappa, t.B * 1.15, t.C, t.E);
    const rawFyNorm = -magicFormula(alpha, t.B * 0.92, t.C * 0.98, t.E);

    /* Camber thrust for leaning motorcycles (pushes toward inside of turn). */
    const camberForce = (params.camberRad && t.camberThrust)
      ? Math.sin(params.camberRad) * fz * t.camberThrust * (params.surfaceGrip || 1) * 0.35
      : 0;

    let fx = rawFxNorm * maxForce;
    let fy = rawFyNorm * maxForce + camberForce;

    /* Friction ellipse: combined vector cannot exceed muEff * Fz. */
    const combined = Math.hypot(fx, fy);
    if (combined > maxForce && combined > 1e-6) {
      const s = maxForce / combined;
      fx *= s;
      fy *= s;
    }

    return {
      fx: fx,
      fy: fy,
      muEff: muEff,
      maxForce: maxForce,
      totalSlip: Math.hypot(kappa, Math.tan(alpha)),
      utilization: maxForce > 1 ? Math.min(1, combined / maxForce) : 0,
      locked: kappa < -0.22,
      spinning: kappa > 0.24
    };
  }

  // Invert the rising branch of the tyre curve once per contact. A force
  // utilisation of 50% does not mean the wheel is spinning 50% faster.
  function contact(w,tire,request,angle,surface,thermal,damage,speed,braking,abs,tc,locked,camber=0,reserveCornering=false) {
    const capacity=w.normalLoad*tire.peakMu*surface*thermal*damage*
      clamp(1.06-.06*w.normalLoad/3500,.86,1.08);
    const demand=Math.abs(request)/Math.max(1,capacity);
    const brakingTorque=braking && request*speed<0;
    const lateral=magicFormula(angle,tire.B*.92,tire.C*.98,tire.E);
    // Player car TC reserves the measured lateral demand during power-on
    // recovery. Keep braking, unassisted driving and bike calibration separate.
    const reserve=reserveCornering && !brakingTorque && tc
      ? Math.sqrt(Math.max(0,1-lateral*lateral))
      : Math.sqrt(Math.max(.25,1-.72*lateral*lateral));
    const regulated=!locked && (brakingTorque ? abs && Math.abs(speed)>2 : tc && request*speed>=0);
    const limit=regulated ? .95*reserve : 1;
    const use=Math.min(limit,demand);
    // Inverse of the E=0 curve with a correction for progressive curvature.
    const a=Math.tan(Math.asin(use)/tire.C);
    const elastic=(a+tire.E*(a-Math.atan(a)))/(1.15*tire.B);
    let slipRatio=Math.sign(request)*(elastic+(regulated?0:Math.min(1,Math.max(0,demand-1)*.55)));
    if(locked && Math.abs(speed)>.6)slipRatio=-Math.sign(speed);
    if(!w.grounded)slipRatio=0;
    const f=computeTireForces({normalLoad:w.normalLoad,slipRatio,slipAngle:angle,tire,
      surfaceGrip:surface,thermalMul:thermal,damageMul:damage,camberRad:camber});
    f.fx=Math.sign(f.fx)*Math.min(Math.abs(f.fx),Math.abs(request));
    f.slipRatio=slipRatio;
    f.abs=w.grounded && regulated && brakingTorque && demand>limit;
    f.tc=w.grounded && regulated && !brakingTorque && demand>limit;
    return f;
  }

  LD.Sim.TireModel = {
    contact,
    magicFormula: magicFormula,
    thermalGripMultiplier: thermalGripMultiplier,
    updateTireState: updateTireState,
    computeTireForces: computeTireForces
  };
})();
