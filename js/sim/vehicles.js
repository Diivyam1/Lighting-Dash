/* Lighting Dash 3D — verified vehicle specifications and handling profiles. */
(function () {
  'use strict';

  window.LD = window.LD || {};
  LD.Sim = LD.Sim || {};

  const CAT = LD.Sim.CONSTANTS.CATEGORY;
  const DT = LD.Sim.CONSTANTS.DRIVETRAIN;

  /**
   * Each vehicle uses its own real-world-inspired SI spec:
   * - Cars: mass (kg), dimensions (m), CoG height, wheelbase, track width,
   *   FWD/RWD/AWD drivetrain, diff lock, spring/damper/anti-roll, torque curve,
   *   gear ratios, final drive, aero CdA/ClA, brake torque, tire Pacejka params.
   * - F1: FIA-class weight, high downforce, hybrid ERS, DRS, slick tires.
   * - Bikes: mass, trail/rake feel, max lean, wheelie/stoppie limits, front/rear suspension.
   *
   * Reference classes:
   * - vortex-gt:     Modern compact RWD sports coupe (~1320 kg, ~320 hp)
   * - thunder-ss:    Classic/modern V8 RWD muscle coupe (~1650 kg, ~480 hp)
   * - apex-rs:       Mid-engine AWD supercar (~1250 kg, ~640 hp)
   * - rally-x:       AWD turbocharged rally hatch (~1280 kg, ~300 hp)
   * - civic-fwd:     Front-wheel-drive hot hatch (~1190 kg, ~280 hp)
   * - apex-f1:       FIA 2026-style Formula 1 (~798 kg, ~750 hp ICE + 120 kW ERS)
   * - neon-r1:       1000cc inline-4 superbike (~202 kg, ~205 hp)
   * - shadow-cruiser:Heavy V-twin cruiser (~295 kg, ~92 hp)
   * - volt-rx:       Track-focused hyper-superbike (~196 kg, ~220 hp)
   * - motogp-gp26:   FIM MotoGP prototype (~157 kg, ~290 hp, winglet aero)
   */
  const PROFILES = {
    'vortex-gt': {
      id: 'vortex-gt', name: 'Vortex GT', type: 'car', category: CAT.CAR, style: 'coupe',
      drivetrain: DT.RWD, label: 'CAR · RWD',
      desc: 'Balanced rear-drive sports coupe. Crisp turn-in, progressive oversteer and strong brakes.',
      colors: { body: '#ff2e63', dark: '#5a0823', accent: '#ffd166', interior: '#1b1d26' },
      stats: { speed: 80, accel: 79, handling: 80, brakes: 80, offroad: 42 },
      mass: 1320,
      length: 4.38, width: 1.86, height: 1.30,
      wheelbase: 2.62, trackWidth: 1.58, cogHeight: 0.46, weightFront: 0.51,
      wheelRadius: 0.33,
      inertia: { x: 1850, y: 2150, z: 540 },
      suspension: {
        restLength: 0.34, travel: 0.16,
        springF: 36000, springR: 34000,
        damperBumpF: 3800, damperReboundF: 4800,
        damperBumpR: 3600, damperReboundR: 4500,
        antiRollF: 14000, antiRollR: 12000
      },
      aero: { cdA: 0.62, clAFront: 0.12, clARear: 0.18, drsAvailable: false },
      steering: { maxAngleDeg: 32, ackermann: 0.65, speedSensitive: 0.58, rate: 4.2, returnRate: 6.5 },
      diff: { frontSplit: 0.0, lockAccel: 0.35, lockCoast: 0.18 },
      brakes: { maxForce: 16200, biasFront: 0.64, handbrakeRear: 9500 },
      engine: {
        idleRpm: 900, redlineRpm: 7200, cutRpm: 7350, peakPowerKw: 245,
        /* Normalized [rpmFrac, torqueFactor] curve */
        torqueCurve: [[0.0, 0.52], [0.22, 0.72], [0.45, 0.90], [0.62, 1.0], [0.78, 0.96], [0.92, 0.86], [1.0, 0.72]],
        engineBrakeNm: 68, flywheelInertia: 0.18,
        gearRatios: [3.62, 2.19, 1.54, 1.18, 0.95, 0.78], reverseRatio: 3.45,
        finalDrive: 3.85, shiftTime: 0.15, shiftUpFrac: 0.94, shiftDownFrac: 0.44
      },
      tire: {
        peakMu: 1.12, B: 10.5, C: 1.55, D: 1.12, E: 0.92,
        optimalTempC: 88, offroadGrip: 0.48, rollCrr: 0.014,
        understeerBias: 0.02
      },
      assists: { absDefault: true, tcDefault: true },
      energy: { ers: false, fuelLiters: 55, fuelBurnPerKm: 0.12 },
      nitroAllowedInArcade: true,
      boostMaxMs: 85.5,
      camera: { chaseDist: 6.0, chaseHeight: 2.35, eyeOffset: [-0.36, 0.92, 0.16], hoodOffset: [0, 1.02, 1.35] },
      detachableParts: ['frontBumper', 'rearBumper', 'spoiler']
    },

    'thunder-ss': {
      id: 'thunder-ss', name: 'Thunder SS', type: 'car', category: CAT.CAR, style: 'muscle',
      drivetrain: DT.RWD, label: 'CAR · RWD',
      desc: 'Heavy V8 muscle coupe with massive low-end torque. Power-slides easily; demands early braking.',
      colors: { body: '#ffb703', dark: '#5c3600', accent: '#1f2937', interior: '#1f1a15' },
      stats: { speed: 88, accel: 83, handling: 64, brakes: 66, offroad: 34 },
      mass: 1650,
      length: 4.78, width: 1.94, height: 1.38,
      wheelbase: 2.75, trackWidth: 1.64, cogHeight: 0.54, weightFront: 0.55,
      wheelRadius: 0.35,
      inertia: { x: 2450, y: 3100, z: 760 },
      suspension: {
        restLength: 0.38, travel: 0.18,
        springF: 33000, springR: 29000,
        damperBumpF: 3400, damperReboundF: 4100,
        damperBumpR: 3000, damperReboundR: 3800,
        antiRollF: 12000, antiRollR: 8500
      },
      aero: { cdA: 0.78, clAFront: 0.08, clARear: 0.14, drsAvailable: false },
      steering: { maxAngleDeg: 31, ackermann: 0.6, speedSensitive: 0.62, rate: 3.4, returnRate: 5.2 },
      diff: { frontSplit: 0.0, lockAccel: 0.52, lockCoast: 0.22 },
      brakes: { maxForce: 16800, biasFront: 0.68, handbrakeRear: 10500 },
      engine: {
        idleRpm: 750, redlineRpm: 6400, cutRpm: 6550, peakPowerKw: 358,
        torqueCurve: [[0.0, 0.68], [0.22, 0.88], [0.42, 1.0], [0.58, 0.98], [0.76, 0.90], [0.92, 0.78], [1.0, 0.64]],
        engineBrakeNm: 92, flywheelInertia: 0.26,
        gearRatios: [3.26, 2.08, 1.43, 1.08, 0.84, 0.68], reverseRatio: 3.12,
        finalDrive: 3.42, shiftTime: 0.22, shiftUpFrac: 0.92, shiftDownFrac: 0.40
      },
      tire: {
        peakMu: 1.04, B: 9.8, C: 1.50, D: 1.04, E: 0.94,
        optimalTempC: 84, offroadGrip: 0.42, rollCrr: 0.015,
        understeerBias: -0.03
      },
      assists: { absDefault: true, tcDefault: true },
      energy: { ers: false, fuelLiters: 64, fuelBurnPerKm: 0.18 },
      nitroAllowedInArcade: true,
      boostMaxMs: 92.2,
      camera: { chaseDist: 6.5, chaseHeight: 2.5, eyeOffset: [-0.39, 0.96, 0.14], hoodOffset: [0, 1.12, 1.48] },
      detachableParts: ['frontBumper', 'rearBumper']
    },

    'apex-rs': {
      id: 'apex-rs', name: 'Apex RS', type: 'car', category: CAT.CAR, style: 'super',
      drivetrain: DT.AWD, label: 'CAR · AWD',
      desc: 'Mid-engine AWD supercar. Screaming high-rev engine, razor traction and carbon brakes.',
      colors: { body: '#7c5cff', dark: '#241250', accent: '#22e3ff', interior: '#13131d' },
      stats: { speed: 95, accel: 94, handling: 90, brakes: 92, offroad: 30 },
      mass: 1250,
      length: 4.52, width: 2.02, height: 1.16,
      wheelbase: 2.66, trackWidth: 1.68, cogHeight: 0.39, weightFront: 0.43,
      wheelRadius: 0.33,
      inertia: { x: 1620, y: 2050, z: 490 },
      suspension: {
        restLength: 0.28, travel: 0.12,
        springF: 52000, springR: 58000,
        damperBumpF: 4900, damperReboundF: 6200,
        damperBumpR: 5300, damperReboundR: 6600,
        antiRollF: 20000, antiRollR: 18500
      },
      aero: { cdA: 0.58, clAFront: 0.42, clARear: 0.68, drsAvailable: false },
      steering: { maxAngleDeg: 29, ackermann: 0.72, speedSensitive: 0.55, rate: 4.8, returnRate: 7.4 },
      diff: { frontSplit: 0.34, lockAccel: 0.55, lockCoast: 0.28 },
      brakes: { maxForce: 22000, biasFront: 0.62, handbrakeRear: 9000 },
      engine: {
        idleRpm: 1050, redlineRpm: 8600, cutRpm: 8800, peakPowerKw: 478,
        torqueCurve: [[0.0, 0.46], [0.25, 0.68], [0.48, 0.88], [0.68, 1.0], [0.84, 0.98], [0.95, 0.90], [1.0, 0.80]],
        engineBrakeNm: 76, flywheelInertia: 0.13,
        gearRatios: [3.40, 2.32, 1.68, 1.28, 1.02, 0.84, 0.70], reverseRatio: 3.30,
        finalDrive: 4.05, shiftTime: 0.08, shiftUpFrac: 0.95, shiftDownFrac: 0.46
      },
      tire: {
        peakMu: 1.32, B: 11.4, C: 1.60, D: 1.32, E: 0.90,
        optimalTempC: 94, offroadGrip: 0.42, rollCrr: 0.013,
        understeerBias: 0.01
      },
      assists: { absDefault: true, tcDefault: true },
      energy: { ers: false, fuelLiters: 68, fuelBurnPerKm: 0.19 },
      nitroAllowedInArcade: true,
      boostMaxMs: 97.8,
      camera: { chaseDist: 5.8, chaseHeight: 2.1, eyeOffset: [-0.34, 0.82, 0.18], hoodOffset: [0, 0.88, 1.42] },
      detachableParts: ['frontBumper', 'rearBumper', 'spoiler']
    },

    'rally-x': {
      id: 'rally-x', name: 'Rally X', type: 'car', category: CAT.CAR, style: 'rally',
      drivetrain: DT.AWD, label: 'CAR · AWD',
      desc: 'Homologation AWD rally hatch. Short gears, tall suspension, loves gravel and handbrake hairpins.',
      colors: { body: '#38d39f', dark: '#0f3d2e', accent: '#f8fafc', interior: '#192226' },
      stats: { speed: 70, accel: 82, handling: 86, brakes: 82, offroad: 94 },
      mass: 1280,
      length: 4.10, width: 1.88, height: 1.48,
      wheelbase: 2.54, trackWidth: 1.62, cogHeight: 0.56, weightFront: 0.56,
      wheelRadius: 0.32,
      inertia: { x: 1750, y: 1920, z: 580 },
      suspension: {
        restLength: 0.46, travel: 0.28,
        springF: 26000, springR: 25000,
        damperBumpF: 3600, damperReboundF: 4400,
        damperBumpR: 3500, damperReboundR: 4200,
        antiRollF: 9500, antiRollR: 9000
      },
      aero: { cdA: 0.72, clAFront: 0.18, clARear: 0.34, drsAvailable: false },
      steering: { maxAngleDeg: 36, ackermann: 0.62, speedSensitive: 0.48, rate: 4.9, returnRate: 7.0 },
      diff: { frontSplit: 0.50, lockAccel: 0.68, lockCoast: 0.42 },
      brakes: { maxForce: 17200, biasFront: 0.58, handbrakeRear: 14000 },
      engine: {
        idleRpm: 950, redlineRpm: 6800, cutRpm: 6950, peakPowerKw: 228,
        torqueCurve: [[0.0, 0.58], [0.24, 0.80], [0.46, 0.98], [0.60, 1.0], [0.76, 0.94], [0.90, 0.82], [1.0, 0.68]],
        engineBrakeNm: 74, flywheelInertia: 0.16,
        gearRatios: [3.82, 2.52, 1.82, 1.38, 1.09, 0.89], reverseRatio: 3.60,
        finalDrive: 4.25, shiftTime: 0.14, shiftUpFrac: 0.93, shiftDownFrac: 0.42
      },
      tire: {
        peakMu: 1.08, B: 9.2, C: 1.48, D: 1.08, E: 0.88,
        optimalTempC: 76, offroadGrip: 0.84, rollCrr: 0.016,
        understeerBias: 0.0
      },
      assists: { absDefault: true, tcDefault: false },
      energy: { ers: false, fuelLiters: 52, fuelBurnPerKm: 0.14 },
      nitroAllowedInArcade: true,
      boostMaxMs: 74.0,
      camera: { chaseDist: 5.9, chaseHeight: 2.55, eyeOffset: [-0.35, 1.04, 0.16], hoodOffset: [0, 1.15, 1.24] },
      detachableParts: ['frontBumper', 'rearBumper', 'spoiler']
    },

    'civic-fwd': {
      id: 'civic-fwd', name: 'Strada FWD', type: 'car', category: CAT.CAR, style: 'hatch',
      drivetrain: DT.FWD, label: 'CAR · FWD',
      desc: 'Front-wheel-drive hot hatch. Predictable lift-off rotation, noticeable power understeer.',
      colors: { body: '#3b82f6', dark: '#172554', accent: '#facc15', interior: '#171c26' },
      stats: { speed: 74, accel: 76, handling: 78, brakes: 81, offroad: 46 },
      mass: 1190,
      length: 4.28, width: 1.84, height: 1.42,
      wheelbase: 2.60, trackWidth: 1.56, cogHeight: 0.50, weightFront: 0.62,
      wheelRadius: 0.32,
      inertia: { x: 1620, y: 1850, z: 500 },
      suspension: {
        restLength: 0.36, travel: 0.17,
        springF: 34000, springR: 28000,
        damperBumpF: 3500, damperReboundF: 4400,
        damperBumpR: 3100, damperReboundR: 3900,
        antiRollF: 15000, antiRollR: 11000
      },
      aero: { cdA: 0.64, clAFront: 0.10, clARear: 0.12, drsAvailable: false },
      steering: { maxAngleDeg: 34, ackermann: 0.64, speedSensitive: 0.54, rate: 4.4, returnRate: 6.8 },
      diff: { frontSplit: 1.0, lockAccel: 0.32, lockCoast: 0.12 },
      brakes: { maxForce: 15600, biasFront: 0.72, handbrakeRear: 12500 },
      engine: {
        idleRpm: 880, redlineRpm: 7100, cutRpm: 7250, peakPowerKw: 208,
        torqueCurve: [[0.0, 0.54], [0.24, 0.74], [0.46, 0.92], [0.64, 1.0], [0.80, 0.95], [0.92, 0.84], [1.0, 0.70]],
        engineBrakeNm: 60, flywheelInertia: 0.15,
        gearRatios: [3.65, 2.24, 1.56, 1.19, 0.94, 0.77], reverseRatio: 3.50,
        finalDrive: 3.95, shiftTime: 0.16, shiftUpFrac: 0.94, shiftDownFrac: 0.43
      },
      tire: {
        peakMu: 1.06, B: 10.2, C: 1.54, D: 1.06, E: 0.90,
        optimalTempC: 85, offroadGrip: 0.50, rollCrr: 0.013,
        understeerBias: 0.09
      },
      assists: { absDefault: true, tcDefault: true },
      energy: { ers: false, fuelLiters: 48, fuelBurnPerKm: 0.11 },
      nitroAllowedInArcade: true,
      boostMaxMs: 78.5,
      camera: { chaseDist: 5.8, chaseHeight: 2.4, eyeOffset: [-0.34, 0.98, 0.18], hoodOffset: [0, 1.04, 1.32] },
      detachableParts: ['frontBumper', 'rearBumper']
    },

    'apex-f1': {
      id: 'apex-f1', name: 'Apex F1-26', type: 'car', category: CAT.F1, style: 'f1',
      drivetrain: DT.RWD, label: 'F1 · HYBRID',
      desc: 'Open-wheel Formula 1 car. Extreme downforce, 15k RPM hybrid V6, ERS energy & DRS.',
      colors: { body: '#e11d48', dark: '#18181b', accent: '#38bdf8', interior: '#0c0c10' },
      stats: { speed: 99, accel: 99, handling: 100, brakes: 100, offroad: 12 },
      mass: 798,
      length: 5.42, width: 2.00, height: 0.95,
      wheelbase: 3.55, trackWidth: 1.62, cogHeight: 0.27, weightFront: 0.46,
      wheelRadius: 0.36,
      inertia: { x: 840, y: 1220, z: 320 },
      suspension: {
        restLength: 0.18, travel: 0.07,
        springF: 145000, springR: 165000,
        damperBumpF: 9200, damperReboundF: 11800,
        damperBumpR: 10500, damperReboundR: 13200,
        antiRollF: 44000, antiRollR: 38000
      },
      /* High downforce: massive ClA makes high-speed cornering and braking extraordinary. */
      aero: { cdA: 0.98, clAFront: 1.55, clARear: 1.95, drsAvailable: true, drsDragMul: 0.72, drsDownforceMul: 0.64 },
      steering: { maxAngleDeg: 21, ackermann: 0.78, speedSensitive: 0.45, rate: 6.2, returnRate: 9.2 },
      diff: { frontSplit: 0.0, lockAccel: 0.48, lockCoast: 0.32 },
      brakes: { maxForce: 40000, biasFront: 0.56, handbrakeRear: 0 },
      engine: {
        idleRpm: 3800, redlineRpm: 15000, cutRpm: 15200, peakPowerKw: 560, /* ICE; +120 kW ERS */
        torqueCurve: [[0.0, 0.52], [0.25, 0.76], [0.50, 0.94], [0.72, 1.0], [0.88, 0.98], [0.96, 0.92], [1.0, 0.84]],
        engineBrakeNm: 105, flywheelInertia: 0.06,
        gearRatios: [3.20, 2.45, 1.98, 1.64, 1.38, 1.18, 1.02, 0.89], reverseRatio: 3.10,
        finalDrive: 3.85, shiftTime: 0.035, shiftUpFrac: 0.95, shiftDownFrac: 0.52
      },
      tire: {
        peakMu: 1.72, B: 13.8, C: 1.65, D: 1.72, E: 0.85,
        optimalTempC: 102, offroadGrip: 0.25, rollCrr: 0.011,
        understeerBias: 0.0
      },
      assists: { absDefault: false, tcDefault: false },
      energy: {
        ers: true,
        ersPowerKw: 120,
        ersMaxMj: 4.0,
        ersDeployRateMjS: 0.12,
        ersRegenRateMjS: 0.09,
        fuelLiters: 110,
        fuelBurnPerKm: 0.34
      },
      nitroAllowedInArcade: false, /* F1 uses authentic ERS, never arcade nitro */
      boostMaxMs: 96.5,
      camera: { chaseDist: 6.2, chaseHeight: 1.95, eyeOffset: [0.0, 0.64, 0.08], hoodOffset: [0.0, 0.82, 0.35] },
      detachableParts: ['aeroFront', 'aeroRear']
    },

    'neon-r1': {
      id: 'neon-r1', name: 'Neon R1', type: 'bike', category: CAT.SUPERBIKE, style: 'sport',
      drivetrain: DT.RWD, label: 'SUPERBIKE',
      desc: 'Litre-class superbike. Countersteer agility, sharp wheelie impulse and 56° lean angle.',
      colors: { body: '#22e3ff', dark: '#0b3b52', accent: '#f8fafc', interior: '#0c1620' },
      stats: { speed: 88, accel: 92, handling: 88, brakes: 86, offroad: 20 },
      mass: 202,
      riderMass: 72,
      length: 2.08, width: 0.72, height: 1.15,
      wheelbase: 1.41, cogHeight: 0.62, weightFront: 0.50,
      wheelRadius: 0.30,
      suspension: {
        restLength: 0.26, travel: 0.12,
        springF: 18000, springR: 22000,
        damperBumpF: 1800, damperReboundF: 2300,
        damperBumpR: 2100, damperReboundR: 2600
      },
      aero: { cdA: 0.34, clAFront: 0.02, clARear: 0.01 },
      bike: {
        maxLeanDeg: 56, leanRate: 4.1, countersteerGain: 1.15,
        wheelieTorqueFactor: 0.85, antiWheelieDefault: 0.35,
        stoppieLimitDeg: 18, rakeDeg: 24.0, trailMm: 102
      },
      brakes: { maxForce: 3350, biasFront: 0.74 },
      engine: {
        idleRpm: 1400, redlineRpm: 14000, cutRpm: 14250, peakPowerKw: 152,
        torqueCurve: [[0.0, 0.38], [0.25, 0.58], [0.50, 0.82], [0.72, 1.0], [0.88, 0.96], [1.0, 0.84]],
        engineBrakeNm: 22, flywheelInertia: 0.045,
        gearRatios: [2.58, 1.94, 1.56, 1.32, 1.15, 1.04], reverseRatio: 0,
        finalDrive: 2.82, shiftTime: 0.08, shiftUpFrac: 0.94, shiftDownFrac: 0.48
      },
      tire: {
        peakMu: 1.32, B: 11.2, C: 1.58, D: 1.32, E: 0.88,
        optimalTempC: 88, offroadGrip: 0.36, rollCrr: 0.014,
        camberThrust: 0.45
      },
      assists: { absDefault: true, tcDefault: true },
      energy: { ers: false, fuelLiters: 17, fuelBurnPerKm: 0.075 },
      nitroAllowedInArcade: true,
      boostMaxMs: 90.0,
      camera: { chaseDist: 3.8, chaseHeight: 1.65, eyeOffset: [0.0, 1.18, 0.14], hoodOffset: [0.0, 0.96, 0.52] },
      detachableParts: []
    },

    'shadow-cruiser': {
      id: 'shadow-cruiser', name: 'Shadow Cruiser', type: 'bike', category: CAT.CRUISER, style: 'cruiser',
      drivetrain: DT.RWD, label: 'CRUISER',
      desc: 'Heavy V-twin cruiser with calm steering, low-end torque and modest lean clearance.',
      colors: { body: '#8d99ae', dark: '#1f2937', accent: '#ffd166', interior: '#16181f' },
      stats: { speed: 72, accel: 70, handling: 66, brakes: 70, offroad: 30 },
      mass: 295,
      riderMass: 78,
      length: 2.38, width: 0.88, height: 1.12,
      wheelbase: 1.65, cogHeight: 0.52, weightFront: 0.45,
      wheelRadius: 0.32,
      suspension: {
        restLength: 0.25, travel: 0.10,
        springF: 15000, springR: 19000,
        damperBumpF: 1600, damperReboundF: 2000,
        damperBumpR: 1900, damperReboundR: 2300
      },
      aero: { cdA: 0.52, clAFront: 0.0, clARear: 0.0 },
      bike: {
        maxLeanDeg: 38, leanRate: 2.4, countersteerGain: 0.82,
        wheelieTorqueFactor: 0.25, antiWheelieDefault: 0.85,
        stoppieLimitDeg: 8, rakeDeg: 31.0, trailMm: 138
      },
      brakes: { maxForce: 2950, biasFront: 0.64 },
      engine: {
        idleRpm: 1050, redlineRpm: 6800, cutRpm: 7000, peakPowerKw: 70,
        torqueCurve: [[0.0, 0.72], [0.22, 0.94], [0.42, 1.0], [0.62, 0.90], [0.82, 0.74], [1.0, 0.58]],
        engineBrakeNm: 26, flywheelInertia: 0.09,
        gearRatios: [2.72, 1.98, 1.48, 1.18, 0.96, 0.82], reverseRatio: 0,
        finalDrive: 2.68, shiftTime: 0.16, shiftUpFrac: 0.88, shiftDownFrac: 0.40
      },
      tire: {
        peakMu: 1.05, B: 9.4, C: 1.50, D: 1.05, E: 0.92,
        optimalTempC: 72, offroadGrip: 0.44, rollCrr: 0.016,
        camberThrust: 0.30
      },
      assists: { absDefault: true, tcDefault: false },
      energy: { ers: false, fuelLiters: 19, fuelBurnPerKm: 0.068 },
      nitroAllowedInArcade: true,
      boostMaxMs: 74.0,
      camera: { chaseDist: 4.1, chaseHeight: 1.65, eyeOffset: [0.0, 1.12, -0.02], hoodOffset: [0.0, 1.0, 0.42] },
      detachableParts: []
    },

    'volt-rx': {
      id: 'volt-rx', name: 'Volt RX', type: 'bike', category: CAT.SUPERBIKE, style: 'super',
      drivetrain: DT.RWD, label: 'SUPERBIKE PRO',
      desc: 'Track-tuned superbike. Faster transition, sharper brakes and less forgiveness at full lean.',
      colors: { body: '#ff8a3d', dark: '#5a2000', accent: '#f8fafc', interior: '#17100b' },
      stats: { speed: 95, accel: 96, handling: 92, brakes: 91, offroad: 18 },
      mass: 196,
      riderMass: 70,
      length: 2.06, width: 0.70, height: 1.14,
      wheelbase: 1.40, cogHeight: 0.61, weightFront: 0.51,
      wheelRadius: 0.30,
      suspension: {
        restLength: 0.25, travel: 0.115,
        springF: 20500, springR: 25000,
        damperBumpF: 2050, damperReboundF: 2600,
        damperBumpR: 2350, damperReboundR: 2900
      },
      aero: { cdA: 0.31, clAFront: 0.06, clARear: 0.02 },
      bike: {
        maxLeanDeg: 59, leanRate: 4.6, countersteerGain: 1.24,
        wheelieTorqueFactor: 0.92, antiWheelieDefault: 0.28,
        stoppieLimitDeg: 21, rakeDeg: 23.4, trailMm: 98
      },
      brakes: { maxForce: 3650, biasFront: 0.76 },
      engine: {
        idleRpm: 1500, redlineRpm: 14500, cutRpm: 14750, peakPowerKw: 164,
        torqueCurve: [[0.0, 0.36], [0.25, 0.56], [0.50, 0.80], [0.74, 1.0], [0.90, 0.97], [1.0, 0.86]],
        engineBrakeNm: 24, flywheelInertia: 0.04,
        gearRatios: [2.62, 1.98, 1.60, 1.35, 1.18, 1.06], reverseRatio: 0,
        finalDrive: 2.86, shiftTime: 0.065, shiftUpFrac: 0.95, shiftDownFrac: 0.50
      },
      tire: {
        peakMu: 1.38, B: 11.8, C: 1.60, D: 1.38, E: 0.86,
        optimalTempC: 92, offroadGrip: 0.34, rollCrr: 0.014,
        camberThrust: 0.50
      },
      assists: { absDefault: true, tcDefault: true },
      energy: { ers: false, fuelLiters: 17, fuelBurnPerKm: 0.082 },
      nitroAllowedInArcade: true,
      boostMaxMs: 96.5,
      camera: { chaseDist: 3.7, chaseHeight: 1.62, eyeOffset: [0.0, 1.16, 0.16], hoodOffset: [0.0, 0.95, 0.54] },
      detachableParts: []
    },

    'motogp-gp26': {
      id: 'motogp-gp26', name: 'GP-26 Proto', type: 'bike', category: CAT.MOTOGP, style: 'motogp',
      drivetrain: DT.RWD, label: 'MOTOGP',
      desc: 'Prototype MotoGP racer. 157 kg, 18k RPM, seamless box, aero winglets and 64° lean.',
      colors: { body: '#ef4444', dark: '#0f172a', accent: '#facc15', interior: '#080c14' },
      stats: { speed: 100, accel: 100, handling: 99, brakes: 98, offroad: 10 },
      mass: 157,
      riderMass: 68,
      length: 2.02, width: 0.66, height: 1.10,
      wheelbase: 1.43, cogHeight: 0.59, weightFront: 0.52,
      wheelRadius: 0.30,
      suspension: {
        restLength: 0.24, travel: 0.11,
        springF: 25000, springR: 31000,
        damperBumpF: 2600, damperReboundF: 3300,
        damperBumpR: 3000, damperReboundR: 3700
      },
      /* Winglets keep the front tire loaded and curb wheelies at speed. */
      aero: { cdA: 0.29, clAFront: 0.22, clARear: 0.08 },
      bike: {
        maxLeanDeg: 64, leanRate: 5.5, countersteerGain: 1.42,
        wheelieTorqueFactor: 0.72, antiWheelieDefault: 0.45,
        stoppieLimitDeg: 24, rakeDeg: 22.8, trailMm: 94
      },
      brakes: { maxForce: 4300, biasFront: 0.80 },
      engine: {
        idleRpm: 2800, redlineRpm: 18000, cutRpm: 18300, peakPowerKw: 215,
        torqueCurve: [[0.0, 0.34], [0.28, 0.58], [0.54, 0.84], [0.76, 1.0], [0.90, 0.99], [1.0, 0.88]],
        engineBrakeNm: 28, flywheelInertia: 0.032,
        gearRatios: [2.42, 1.92, 1.60, 1.38, 1.21, 1.08], reverseRatio: 0,
        finalDrive: 2.75, shiftTime: 0.015, /* seamless gearbox */
        shiftUpFrac: 0.96, shiftDownFrac: 0.54
      },
      tire: {
        peakMu: 1.62, B: 13.0, C: 1.64, D: 1.62, E: 0.84,
        optimalTempC: 98, offroadGrip: 0.24, rollCrr: 0.012,
        camberThrust: 0.62
      },
      assists: { absDefault: false, tcDefault: true },
      energy: { ers: false, fuelLiters: 22, fuelBurnPerKm: 0.105 },
      nitroAllowedInArcade: false, /* Authentic MotoGP prototype */
      boostMaxMs: 102.0,
      camera: { chaseDist: 3.6, chaseHeight: 1.56, eyeOffset: [0.0, 1.12, 0.18], hoodOffset: [0.0, 0.92, 0.56] },
      detachableParts: []
    }
  };

  /* Compute derived max speed estimate (for UI/AI matching) and attach cleanly. */
  Object.keys(PROFILES).forEach(function (id) {
    const p = PROFILES[id];
    const totalMass = p.mass + (p.riderMass || 0);
    const maxRpm = p.engine.redlineRpm;
    const topGear = p.engine.gearRatios[p.engine.gearRatios.length - 1];
    const wheelMaxMs = (maxRpm / (topGear * p.engine.finalDrive)) * (2 * Math.PI / 60) * p.wheelRadius;
    /* Aero top-speed equilibrium with ICE (+ ERS on F1). */
    const availPowerW = (p.engine.peakPowerKw + (p.energy.ers ? p.energy.ersPowerKw : 0)) * 1000 * 0.88;
    const kDrag = 0.5 * LD.Sim.CONSTANTS.AIR_DENSITY * p.aero.cdA;
    const aeroTopMs = Math.cbrt(availPowerW / Math.max(kDrag, 0.08));
    p.totalMass = totalMass;
    p.theoreticalTopMs = Math.min(wheelMaxMs, aeroTopMs);
    p.maxSpeedKmh = Math.round(p.theoreticalTopMs * 3.6);
  });

  LD.Sim.VEHICLES = {
    PROFILES: PROFILES,
    CAR_IDS: ['vortex-gt', 'thunder-ss', 'apex-rs', 'rally-x', 'civic-fwd', 'apex-f1'],
    BIKE_IDS: ['neon-r1', 'shadow-cruiser', 'volt-rx', 'motogp-gp26'],
    ALL_IDS: Object.keys(PROFILES),
    get: function (id) {
      return PROFILES[id] || PROFILES['vortex-gt'];
    },
    isBike: function (id) {
      const p = PROFILES[id];
      return !!p && p.type === 'bike';
    },
    isF1: function (id) {
      const p = PROFILES[id];
      return !!p && p.category === CAT.F1;
    },
    isMotoGP: function (id) {
      const p = PROFILES[id];
      return !!p && p.category === CAT.MOTOGP;
    }
  };
})();
