/* Lighting Dash — configuration: vehicle models, circuits, palettes, rivals. */
window.LD = window.LD || {};

LD.CONFIG = {
  segmentLength: 200,
  rumbleLength: 3,
  roadWidth: 2000,
  lanes: 3,
  fieldOfView: 100,
  drawDistance: 240,
  fogDensity: 2.4,
  laps: 3,
  gridOffsets: [-0.72, -0.43, -0.14, 0.14, 0.43, 0.72],
  playerGridSlot: 2,
  startGrace: 1.2,
  speedKmhDivisor: 42,
  gravity: 9.81,

  carModels: ['vortex-gt', 'thunder-ss', 'apex-rs', 'rally-x'],
  bikeModels: ['neon-r1', 'shadow-cruiser', 'volt-rx'],

  vehicles: {
    'vortex-gt': {
      name: 'Vortex GT', type: 'car', style: 'coupe',
      desc: 'Balanced sport coupe. Clean gear shifts, strong brakes and a friendly chassis.',
      maxSpeedKmh: 285, boostKmh: 308,
      mass: 1320, drag: 0.32, rollCrr: 0.014, traction: 0.62,
      brakeForce: 14500, engineBrake: 900,
      idleRpm: 900, redlineRpm: 7200, peakFrac: 0.62, shiftTime: 0.16, finalDrive: 3.8, wheelRadius: 0.33,
      steer: 2.10, centrifugal: 0.30, offroadGrip: 0.42,
      hitHalf: 0.13, hitLong: 300, worldWidth: 520, cameraHeight: 1150,
      colors: { body: '#ff2e63', dark: '#6d0b2b', accent: '#ffd166' },
      stats: { speed: 80, accel: 78, handling: 76, brakes: 78, offroad: 40 }
    },
    'thunder-ss': {
      name: 'Thunder SS', type: 'car', style: 'muscle',
      desc: 'Big muscle car with a huge top end. Heavy in bends and lazy on the brakes.',
      maxSpeedKmh: 310, boostKmh: 332,
      mass: 1650, drag: 0.46, rollCrr: 0.015, traction: 0.60,
      brakeForce: 13000, engineBrake: 1000,
      idleRpm: 800, redlineRpm: 6400, peakFrac: 0.55, shiftTime: 0.22, finalDrive: 3.3, wheelRadius: 0.35,
      steer: 1.85, centrifugal: 0.30, offroadGrip: 0.38,
      hitHalf: 0.14, hitLong: 330, worldWidth: 550, cameraHeight: 1160,
      colors: { body: '#ffb703', dark: '#5c3600', accent: '#1f2937' },
      stats: { speed: 89, accel: 80, handling: 62, brakes: 66, offroad: 32 }
    },
    'apex-rs': {
      name: 'Apex RS', type: 'car', style: 'super',
      desc: 'Low supercar with a screaming engine. Fastest car off the line and on the straights.',
      maxSpeedKmh: 330, boostKmh: 352,
      mass: 1250, drag: 0.35, rollCrr: 0.013, traction: 0.74,
      brakeForce: 17500, engineBrake: 1000,
      idleRpm: 1000, redlineRpm: 8400, peakFrac: 0.66, shiftTime: 0.11, finalDrive: 4.0, wheelRadius: 0.33,
      steer: 2.30, centrifugal: 0.27, offroadGrip: 0.36,
      hitHalf: 0.14, hitLong: 310, worldWidth: 545, cameraHeight: 1120,
      colors: { body: '#7c5cff', dark: '#241250', accent: '#22e3ff' },
      stats: { speed: 95, accel: 94, handling: 86, brakes: 92, offroad: 28 }
    },
    'rally-x': {
      name: 'Rally X', type: 'car', style: 'rally',
      desc: 'Rally hatch with all-wheel grip. Lower top speed, but it loves gravel and corners.',
      maxSpeedKmh: 248, boostKmh: 266,
      mass: 1280, drag: 0.50, rollCrr: 0.016, traction: 0.68,
      brakeForce: 15500, engineBrake: 950,
      idleRpm: 900, redlineRpm: 6800, peakFrac: 0.58, shiftTime: 0.18, finalDrive: 4.2, wheelRadius: 0.32,
      steer: 2.45, centrifugal: 0.33, offroadGrip: 0.74,
      hitHalf: 0.13, hitLong: 290, worldWidth: 515, cameraHeight: 1170,
      colors: { body: '#38d39f', dark: '#0f3d2e', accent: '#f8fafc' },
      stats: { speed: 70, accel: 76, handling: 84, brakes: 82, offroad: 88 }
    },
    'neon-r1': {
      name: 'Neon R1', type: 'bike', style: 'sport',
      desc: 'Sport bike. Quick off the line and sharp in turns, but it leans wide in long bends.',
      maxSpeedKmh: 300, boostKmh: 324,
      mass: 210, drag: 0.26, rollCrr: 0.015, traction: 0.80,
      brakeForce: 2600, engineBrake: 220,
      idleRpm: 1400, redlineRpm: 12500, peakFrac: 0.68, shiftTime: 0.10, finalDrive: 2.9, wheelRadius: 0.30,
      steer: 2.70, centrifugal: 0.40, offroadGrip: 0.42,
      hitHalf: 0.10, hitLong: 260, worldWidth: 360, cameraHeight: 1040,
      colors: { body: '#22e3ff', dark: '#0b3b52', accent: '#f8fafc' },
      stats: { speed: 86, accel: 90, handling: 80, brakes: 84, offroad: 22 }
    },
    'shadow-cruiser': {
      name: 'Shadow Cruiser', type: 'bike', style: 'cruiser',
      desc: 'Heavy cruiser with a big low-end pull. Calm and steady, not a track weapon.',
      maxSpeedKmh: 262, boostKmh: 282,
      mass: 295, drag: 0.34, rollCrr: 0.016, traction: 0.72,
      brakeForce: 2300, engineBrake: 260,
      idleRpm: 1100, redlineRpm: 7200, peakFrac: 0.48, shiftTime: 0.16, finalDrive: 2.6, wheelRadius: 0.32,
      steer: 2.30, centrifugal: 0.34, offroadGrip: 0.48,
      hitHalf: 0.12, hitLong: 290, worldWidth: 390, cameraHeight: 1080,
      colors: { body: '#8d99ae', dark: '#1f2937', accent: '#ffd166' },
      stats: { speed: 74, accel: 72, handling: 70, brakes: 74, offroad: 30 }
    },
    'volt-rx': {
      name: 'Volt RX', type: 'bike', style: 'super',
      desc: 'Superbike with the highest top speed in the game. Brutal power, little patience.',
      maxSpeedKmh: 340, boostKmh: 364,
      mass: 200, drag: 0.24, rollCrr: 0.014, traction: 0.86,
      brakeForce: 2900, engineBrake: 230,
      idleRpm: 1500, redlineRpm: 13600, peakFrac: 0.70, shiftTime: 0.08, finalDrive: 3.0, wheelRadius: 0.30,
      steer: 2.85, centrifugal: 0.44, offroadGrip: 0.36,
      hitHalf: 0.10, hitLong: 255, worldWidth: 365, cameraHeight: 1030,
      colors: { body: '#ff8a3d', dark: '#5a2000', accent: '#f8fafc' },
      stats: { speed: 97, accel: 98, handling: 86, brakes: 90, offroad: 18 }
    }
  },

  ai: [
    { name: 'Vega', model: 'thunder-ss', color: '#ffd166', skill: 0.955, lane: -0.45 },
    { name: 'Ryu', model: 'neon-r1', color: '#7cf03d', skill: 0.970, lane: 0.40 },
    { name: 'Nyx', model: 'volt-rx', color: '#b388ff', skill: 0.940, lane: 0.50 },
    { name: 'Kira', model: 'rally-x', color: '#ff7ad9', skill: 0.985, lane: -0.35 },
    { name: 'Bolt', model: 'vortex-gt', color: '#ff8a3d', skill: 0.950, lane: 0.0 }
  ],

  tracks: [
    {
      id: 'neon-bay', name: 'Neon Bay', theme: 'night', style: 'mixed', kind: 'Mixed city bay',
      seed: 20260401, desc: 'A bit of everything: sweepers, a crest and a glowing shore straight.'
    },
    {
      id: 'aurora-coast', name: 'Aurora Coast', theme: 'dawn', style: 'sweepers', kind: 'Fast sweepers',
      seed: 48211, desc: 'Long flowing bends by a calm morning sea. A top-speed track.'
    },
    {
      id: 'sunset-ridge', name: 'Sunset Ridge', theme: 'sunset', style: 'hills', kind: 'Hill circuit',
      seed: 7731, desc: 'Rolling hills and blind crests at golden hour. Mind the landings.'
    },
    {
      id: 'midnight-city', name: 'Midnight City', theme: 'dusk', style: 'technical', kind: 'Technical streets',
      seed: 99173, desc: 'Tight downtown corners and short bursts. Brake early, turn late.'
    },
    {
      id: 'red-mesa', name: 'Red Mesa', theme: 'desert', style: 'hills', kind: 'Desert climbs',
      seed: 30517, desc: 'Big climbs and steep drops across red rock country.'
    },
    {
      id: 'glacier-pass', name: 'Glacier Pass', theme: 'glacier', style: 'technical', kind: 'Ice pass',
      seed: 61207, desc: 'A narrow climb through blue ice walls and twisting turns.'
    }
  ]
};

/* ---------- Derived physics fields ---------- */
(function prepareVehicles() {
  const C = LD.CONFIG;
  const CAR_FRACTIONS = [0.36, 0.52, 0.68, 0.82, 0.93, 1.0];
  const BIKE_FRACTIONS = [0.34, 0.50, 0.66, 0.80, 0.91, 1.0];
  const K = C.speedKmhDivisor * 3.6;

  Object.keys(C.vehicles).forEach(function (id) {
    const m = C.vehicles[id];
    m.id = id;
    m.label = m.type === 'car' ? 'CAR' : 'BIKE';
    m.maxSpeedMs = m.maxSpeedKmh / 3.6;
    m.boostMaxMs = m.boostKmh / 3.6;
    m.roll = m.mass * C.gravity * m.rollCrr;
    /* Engine power chosen so the car just reaches its top speed at the red line. */
    m.power = (m.drag * m.maxSpeedMs * m.maxSpeedMs + m.roll) * m.maxSpeedMs / 0.72;
    const fracs = m.type === 'car' ? CAR_FRACTIONS : BIKE_FRACTIONS;
    m.gearRatios = fracs.map(function (f) {
      return (m.redlineRpm * 2 * Math.PI / 60) * m.wheelRadius / ((m.maxSpeedMs * f) * m.finalDrive);
    });
    m.launchRpm = m.redlineRpm * 0.55;
    m.reverseMaxMs = m.type === 'car' ? 6.5 : 3.5;
    m.reverseForce = m.mass * (m.type === 'car' ? 2.4 : 1.6);
    /* Game-unit values: speed units = km/h * 42. */
    m.maxSpeed = m.maxSpeedKmh * C.speedKmhDivisor;
    const avgAccelMs = Math.min(m.traction * C.gravity, m.power / (m.mass * 22));
    m.aiAccel = avgAccelMs * K * 1.25;
    m.aiBrake = m.aiAccel * 2.4;
  });
})();

/* ---------- Circuit palettes ---------- */
LD.PALETTES = {
  night: {
    skyTop: '#04010d', skyMid: '#1b0940', skyBottom: '#ff2e88',
    sunTop: '#ffe08a', sunBottom: '#ff3d8b', horizonGlow: 'rgba(255, 70, 160, 0.35)',
    mountain: '#160a33', skyline: '#0b0520', skylineLight: '#1c0d3f', window: '#ffd166',
    fog: '#2a0f4a',
    light: { grass: '#131b3d', road: '#2c3149', rumble: '#ff2e88', lane: '#e8ecff' },
    dark: { grass: '#0e1530', road: '#24283d', rumble: '#22e3ff', lane: null },
    start: { grass: '#131b3d', road: '#f1f5f9', rumble: '#22e3ff', lane: null }
  },
  dawn: {
    skyTop: '#1b2a6b', skyMid: '#b64b8c', skyBottom: '#ffd6a1',
    sunTop: '#fff6d6', sunBottom: '#ff9a76', horizonGlow: 'rgba(255, 200, 150, 0.4)',
    mountain: '#5a3a78', skyline: '#2e2350', skylineLight: '#40306a', window: '#ffd9a0',
    fog: '#d98aa0',
    light: { grass: '#2f2a55', road: '#5b5670', rumble: '#ff9a76', lane: '#fff2e2' },
    dark: { grass: '#241f47', road: '#4c4860', rumble: '#ffd6a1', lane: null },
    start: { grass: '#2f2a55', road: '#fff7ee', rumble: '#ffd6a1', lane: null }
  },
  sunset: {
    skyTop: '#161a5c', skyMid: '#7a2e8c', skyBottom: '#ffa25e',
    sunTop: '#fff3b0', sunBottom: '#ff6b6b', horizonGlow: 'rgba(255, 170, 90, 0.4)',
    mountain: '#4a2350', skyline: '#2a1238', skylineLight: '#3d1c4f', window: '#ffe8a3',
    fog: '#8a3f6e',
    light: { grass: '#2a2140', road: '#4a3a55', rumble: '#ffd166', lane: '#fff4e6' },
    dark: { grass: '#201a33', road: '#3c2f47', rumble: '#ff6b6b', lane: null },
    start: { grass: '#2a2140', road: '#fff7ed', rumble: '#ffd166', lane: null }
  },
  dusk: {
    skyTop: '#020617', skyMid: '#0b2a4a', skyBottom: '#22d3ee',
    sunTop: '#e0fcff', sunBottom: '#38bdf8', horizonGlow: 'rgba(56, 189, 248, 0.35)',
    mountain: '#081827', skyline: '#06121f', skylineLight: '#0e2233', window: '#7dd3fc',
    fog: '#0a2a3d',
    light: { grass: '#0b2f33', road: '#2b3440', rumble: '#e2e8f0', lane: '#f8fafc' },
    dark: { grass: '#082327', road: '#232b35', rumble: '#22d3ee', lane: null },
    start: { grass: '#0b2f33', road: '#f0f9ff', rumble: '#22d3ee', lane: null }
  },
  desert: {
    skyTop: '#3a1c3a', skyMid: '#c0543f', skyBottom: '#ffcf7a',
    sunTop: '#fff0b3', sunBottom: '#ff7b3d', horizonGlow: 'rgba(255, 160, 80, 0.4)',
    mountain: '#7a3a2a', skyline: '#4a2018', skylineLight: '#642c20', window: '#ffe0a3',
    fog: '#d98a5a',
    light: { grass: '#5a3524', road: '#5e4a3f', rumble: '#ffd166', lane: '#fff1de' },
    dark: { grass: '#482a1c', road: '#4f3e35', rumble: '#ff7b3d', lane: null },
    start: { grass: '#5a3524', road: '#fff3e0', rumble: '#ffd166', lane: null }
  },
  glacier: {
    skyTop: '#041226', skyMid: '#0e3d6b', skyBottom: '#8fe3ff',
    sunTop: '#f0fdff', sunBottom: '#7dd3fc', horizonGlow: 'rgba(140, 220, 255, 0.4)',
    mountain: '#1b3a5c', skyline: '#0c2440', skylineLight: '#16385c', window: '#c9f3ff',
    fog: '#7fb8d8',
    light: { grass: '#1b3a4a', road: '#3c5266', rumble: '#e0f7ff', lane: '#ffffff' },
    dark: { grass: '#152f3c', road: '#324659', rumble: '#38bdf8', lane: null },
    start: { grass: '#1b3a4a', road: '#f0f9ff', rumble: '#38bdf8', lane: null }
  }
};
