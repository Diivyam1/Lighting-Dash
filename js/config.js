/* Lighting Dash — game configuration: vehicle stats, circuits, palettes, rivals. */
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

  vehicles: {
    car: {
      name: 'Vortex GT',
      label: 'CAR',
      maxSpeed: 12000,
      boostMax: 13600,
      accel: 2900,
      brake: 9800,
      decel: 1300,
      offRoadDecel: 3200,
      offRoadLimit: 3400,
      steer: 2.1,
      centrifugal: 0.30,
      hitHalf: 0.13,
      hitLong: 300,
      worldWidth: 520,
      cameraHeight: 1150,
      colors: { body: '#ff2e63', dark: '#6d0b2b', accent: '#ffd166' }
    },
    bike: {
      name: 'Neon R1',
      label: 'BIKE',
      maxSpeed: 12600,
      boostMax: 14600,
      accel: 3500,
      brake: 10200,
      decel: 1400,
      offRoadDecel: 3600,
      offRoadLimit: 3600,
      steer: 2.7,
      centrifugal: 0.40,
      hitHalf: 0.10,
      hitLong: 260,
      worldWidth: 360,
      cameraHeight: 1040,
      colors: { body: '#22e3ff', dark: '#0b3b52', accent: '#f8fafc' }
    }
  },

  ai: [
    { name: 'Vega', vehicle: 'car', color: '#ffd166', skill: 0.985, lane: -0.45 },
    { name: 'Ryu', vehicle: 'bike', color: '#7cf03d', skill: 0.995, lane: 0.40 },
    { name: 'Nyx', vehicle: 'car', color: '#b388ff', skill: 0.965, lane: 0.50 },
    { name: 'Kira', vehicle: 'bike', color: '#ff7ad9', skill: 1.005, lane: -0.35 },
    { name: 'Bolt', vehicle: 'car', color: '#ff8a3d', skill: 0.975, lane: 0.0 }
  ]
};

LD.TRACKS = [
  { id: 'neon-bay', name: 'Neon Bay', theme: 'night', seed: 20260401, desc: 'Wide sweepers along a glowing shore straight.' },
  { id: 'sunset-ridge', name: 'Sunset Ridge', theme: 'sunset', seed: 7731, desc: 'Rolling hills and blind crests at golden hour.' },
  { id: 'midnight-city', name: 'Midnight City', theme: 'dusk', seed: 99173, desc: 'Tight downtown S-curves under cyan lights.' }
];

LD.PALETTES = {
  night: {
    skyTop: '#04010d',
    skyMid: '#1b0940',
    skyBottom: '#ff2e88',
    sunTop: '#ffe08a',
    sunBottom: '#ff3d8b',
    horizonGlow: 'rgba(255, 70, 160, 0.35)',
    mountain: '#160a33',
    skyline: '#0b0520',
    skylineLight: '#1c0d3f',
    window: '#ffd166',
    fog: '#2a0f4a',
    light: { grass: '#131b3d', road: '#2c3149', rumble: '#ff2e88', lane: '#e8ecff' },
    dark: { grass: '#0e1530', road: '#24283d', rumble: '#22e3ff', lane: null },
    start: { grass: '#131b3d', road: '#f1f5f9', rumble: '#22e3ff', lane: null }
  },
  sunset: {
    skyTop: '#161a5c',
    skyMid: '#7a2e8c',
    skyBottom: '#ffa25e',
    sunTop: '#fff3b0',
    sunBottom: '#ff6b6b',
    horizonGlow: 'rgba(255, 170, 90, 0.4)',
    mountain: '#4a2350',
    skyline: '#2a1238',
    skylineLight: '#3d1c4f',
    window: '#ffe8a3',
    fog: '#8a3f6e',
    light: { grass: '#2a2140', road: '#4a3a55', rumble: '#ffd166', lane: '#fff4e6' },
    dark: { grass: '#201a33', road: '#3c2f47', rumble: '#ff6b6b', lane: null },
    start: { grass: '#2a2140', road: '#fff7ed', rumble: '#ffd166', lane: null }
  },
  dusk: {
    skyTop: '#020617',
    skyMid: '#0b2a4a',
    skyBottom: '#22d3ee',
    sunTop: '#e0fcff',
    sunBottom: '#38bdf8',
    horizonGlow: 'rgba(56, 189, 248, 0.35)',
    mountain: '#081827',
    skyline: '#06121f',
    skylineLight: '#0e2233',
    window: '#7dd3fc',
    fog: '#0a2a3d',
    light: { grass: '#0b2f33', road: '#2b3440', rumble: '#e2e8f0', lane: '#f8fafc' },
    dark: { grass: '#082327', road: '#232b35', rumble: '#22d3ee', lane: null },
    start: { grass: '#0b2f33', road: '#f0f9ff', rumble: '#22d3ee', lane: null }
  }
};
