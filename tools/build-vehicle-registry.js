#!/usr/bin/env node
/* Lighting Dash — Phase 2 vehicle registry builder.
 *
 * Single source of truth for the 40-vehicle master catalogue described in the
 * supplied cars-bikes.txt reference (10 F1 cars, 10 supercars/hypercars,
 * 10 superbikes, 10 MotoGP motorcycles). Run with:
 *
 *   node tools/build-vehicle-registry.js
 *
 * It writes:
 *   js/vehicles/catalogue-data.js        browser-readable catalogue (LD.VehicleCatalogueData)
 *   data/vehicles/catalogue.json         machine-readable registry (central vehicle registry)
 *   data/vehicles/assets.manifest.json   asset pipeline manifest (paths, licence, status)
 *
 * IMPORTANT: no GLB/glTF asset is downloaded or invented here. Every entry is
 * marked "unavailable" until a verified, legally redistributable model is
 * recorded in ASSET_OVERRIDES. The game never shows a different vehicle under
 * a requested name.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const VERSION = '2026.12.28';

const MAKES = {
  'McLaren': { body: '#ff8000', dark: '#3a1600', accent: '#47c7fc' },
  'Ferrari': { body: '#dc0000', dark: '#3d0000', accent: '#fff200' },
  'Red Bull': { body: '#1e2a78', dark: '#0b1030', accent: '#f5d033' },
  'Mercedes': { body: '#00d2be', dark: '#003a34', accent: '#c8ccd0' },
  'Aston Martin': { body: '#00665e', dark: '#00201d', accent: '#cedc00' },
  'Alpine': { body: '#0093cc', dark: '#002a3b', accent: '#ff87bc' },
  'Williams': { body: '#1868db', dark: '#061b3d', accent: '#ffffff' },
  'Haas': { body: '#b6babd', dark: '#3a3d40', accent: '#e10600' },
  'Racing Bulls': { body: '#6692ff', dark: '#16265a', accent: '#e10600' },
  'Sauber': { body: '#52e252', dark: '#0b3b0b', accent: '#111111' },
  'Lamborghini': { body: '#7fd12b', dark: '#1d3b06', accent: '#e8d44d' },
  'Bugatti': { body: '#1b2a4a', dark: '#060b17', accent: '#c0c0c0' },
  'Koenigsegg': { body: '#f5f5f5', dark: '#4a4a4a', accent: '#2b2b2b' },
  'Rimac': { body: '#0b0f1a', dark: '#000000', accent: '#37e0ff' },
  'Mercedes-AMG': { body: '#c0c0c0', dark: '#333333', accent: '#00d2be' },
  'Porsche': { body: '#d5001c', dark: '#380008', accent: '#f5f5f5' },
  'Ford': { body: '#00274d', dark: '#00101f', accent: '#f5f5f5' },
  'Ducati': { body: '#cc0000', dark: '#3a0000', accent: '#f5f5f5' },
  'BMW': { body: '#1c69d4', dark: '#061c3d', accent: '#e10600' },
  'Kawasaki': { body: '#1a9e3a', dark: '#052b0d', accent: '#111111' },
  'Aprilia': { body: '#0b0b0b', dark: '#000000', accent: '#e60012' },
  'Honda': { body: '#e60012', dark: '#3d0004', accent: '#ffffff' },
  'Yamaha': { body: '#0b2f8a', dark: '#03112f', accent: '#ffffff' },
  'Suzuki': { body: '#0033a0', dark: '#000f2e', accent: '#e4002b' },
  'KTM': { body: '#ff6900', dark: '#3d1900', accent: '#1c1c1c' },
  'MV Agusta': { body: '#b61e2e', dark: '#2e0509', accent: '#c0c0c0' }
};

const CAMERAS = {
  f1: { preset: 'f1-open-wheel', chaseDist: 7.2, chaseHeight: 2.7, fov: 68, eyeOffset: [-0.34, 1.02, 0.1], hoodOffset: [0, 1.1, 1.6] },
  hypercar: { preset: 'hypercar-low', chaseDist: 6.4, chaseHeight: 2.4, fov: 67, eyeOffset: [-0.36, 0.95, 0.12], hoodOffset: [0, 1.02, 1.45] },
  superbike: { preset: 'superbike-lean', chaseDist: 3.8, chaseHeight: 1.6, fov: 70, eyeOffset: [0, 1.12, 0.16], hoodOffset: [0, 0.92, 0.56] },
  motogp: { preset: 'motogp-prototype', chaseDist: 3.5, chaseHeight: 1.5, fov: 72, eyeOffset: [0, 1.1, 0.14], hoodOffset: [0, 0.88, 0.52] }
};

const CATEGORY_META = {
  f1: { label: 'Formula 1', plural: 'F1 cars', previewShape: 'f1', physicsProfile: 'apex-f1' },
  hypercar: { label: 'Supercars / Hypercars', plural: 'Supercars and hypercars', previewShape: 'supercar', physicsProfile: 'apex-rs' },
  superbike: { label: 'Superbikes', plural: 'Superbikes', previewShape: 'superbike', physicsProfile: 'volt-rx' },
  motogp: { label: 'MotoGP', plural: 'MotoGP motorcycles', previewShape: 'motogp', physicsProfile: 'motogp-gp26' }
};

/* Raw catalogue: category, name (exact reference identity), make, model,
 * modelYear, engineType, powerHp, torqueNm, topSpeedKmh, zeroTo100Sec,
 * weightKg, drivetrain, gears, extra {displacementCc, notes}. */
const RAW = [
  /* ---------- Formula 1 (2025 grid) ---------- */
  { category: 'f1', name: 'McLaren MCL39', make: 'McLaren', model: 'MCL39', year: 2025, engineType: 'Mercedes-AMG 1.6 V6 turbo hybrid', powerHp: 1000, torqueNm: null, topSpeedKmh: 355, zeroTo100: 2.4, weightKg: 798, drive: 'RWD', gears: 8, cc: 1600, notes: '2025 regulations, ground-effect aero, 8-speed seamless.' },
  { category: 'f1', name: 'Ferrari SF-25', make: 'Ferrari', model: 'SF-25', year: 2025, engineType: 'Ferrari 1.6 V6 turbo hybrid', powerHp: 1000, torqueNm: null, topSpeedKmh: 352, zeroTo100: 2.4, weightKg: 798, drive: 'RWD', gears: 8, cc: 1600, notes: '2025 regulations, pull-rod front suspension layout.' },
  { category: 'f1', name: 'Red Bull RB21', make: 'Red Bull', model: 'RB21', year: 2025, engineType: 'Honda RBPT 1.6 V6 turbo hybrid', powerHp: 1000, torqueNm: null, topSpeedKmh: 352, zeroTo100: 2.4, weightKg: 798, drive: 'RWD', gears: 8, cc: 1600, notes: '2025 regulations, high-rake evolution.' },
  { category: 'f1', name: 'Mercedes W16', make: 'Mercedes', model: 'W16', year: 2025, engineType: 'Mercedes 1.6 V6 turbo hybrid', powerHp: 1000, torqueNm: null, topSpeedKmh: 354, zeroTo100: 2.4, weightKg: 798, drive: 'RWD', gears: 8, cc: 1600, notes: '2025 regulations, low-drag aero package.' },
  { category: 'f1', name: 'Aston Martin AMR25', make: 'Aston Martin', model: 'AMR25', year: 2025, engineType: 'Mercedes 1.6 V6 turbo hybrid', powerHp: 1000, torqueNm: null, topSpeedKmh: 350, zeroTo100: 2.4, weightKg: 798, drive: 'RWD', gears: 8, cc: 1600, notes: '2025 regulations, customer Mercedes power unit.' },
  { category: 'f1', name: 'Alpine A525', make: 'Alpine', model: 'A525', year: 2025, engineType: 'Renault 1.6 V6 turbo hybrid', powerHp: 990, torqueNm: null, topSpeedKmh: 348, zeroTo100: 2.5, weightKg: 798, drive: 'RWD', gears: 8, cc: 1600, notes: '2025 regulations, works Renault power unit.' },
  { category: 'f1', name: 'Williams FW47', make: 'Williams', model: 'FW47', year: 2025, engineType: 'Mercedes 1.6 V6 turbo hybrid', powerHp: 1000, torqueNm: null, topSpeedKmh: 353, zeroTo100: 2.4, weightKg: 798, drive: 'RWD', gears: 8, cc: 1600, notes: '2025 regulations, customer Mercedes power unit.' },
  { category: 'f1', name: 'Haas VF-25', make: 'Haas', model: 'VF-25', year: 2025, engineType: 'Ferrari 1.6 V6 turbo hybrid', powerHp: 1000, torqueNm: null, topSpeedKmh: 350, zeroTo100: 2.4, weightKg: 798, drive: 'RWD', gears: 8, cc: 1600, notes: '2025 regulations, customer Ferrari power unit.' },
  { category: 'f1', name: 'Racing Bulls VCARB 02', make: 'Racing Bulls', model: 'VCARB 02', year: 2025, engineType: 'Honda RBPT 1.6 V6 turbo hybrid', powerHp: 1000, torqueNm: null, topSpeedKmh: 351, zeroTo100: 2.4, weightKg: 798, drive: 'RWD', gears: 8, cc: 1600, notes: '2025 regulations, Honda RBPT power unit.' },
  { category: 'f1', name: 'Sauber C45', make: 'Sauber', model: 'C45', year: 2025, engineType: 'Ferrari 1.6 V6 turbo hybrid', powerHp: 1000, torqueNm: null, topSpeedKmh: 349, zeroTo100: 2.5, weightKg: 798, drive: 'RWD', gears: 8, cc: 1600, notes: '2025 regulations, final Sauber-branded season before Audi.' },

  /* ---------- Supercars / Hypercars ---------- */
  { category: 'hypercar', name: 'Ferrari SF90 Stradale', make: 'Ferrari', model: 'SF90 Stradale', year: 2020, engineType: '4.0 twin-turbo V8 + 3 electric motors (plug-in hybrid)', powerHp: 986, torqueNm: 800, topSpeedKmh: 340, zeroTo100: 2.5, weightKg: 1570, drive: 'AWD', gears: 8, cc: 3990, notes: 'eAWD, 8-speed dual-clutch, 16 km EV range.' },
  { category: 'hypercar', name: 'Lamborghini Revuelto', make: 'Lamborghini', model: 'Revuelto', year: 2023, engineType: '6.5 naturally aspirated V12 + 3 electric motors', powerHp: 1001, torqueNm: 725, topSpeedKmh: 350, zeroTo100: 2.5, weightKg: 1772, drive: 'AWD', gears: 8, cc: 6498, notes: 'V12 plug-in hybrid, transverse 8-speed DCT.' },
  { category: 'hypercar', name: 'McLaren 750S', make: 'McLaren', model: '750S', year: 2023, engineType: '4.0 twin-turbo V8', powerHp: 740, torqueNm: 800, topSpeedKmh: 332, zeroTo100: 2.8, weightKg: 1389, drive: 'RWD', gears: 7, cc: 3994, notes: 'Carbon monocoque, hydraulic suspension.' },
  { category: 'hypercar', name: 'Bugatti Chiron Super Sport', make: 'Bugatti', model: 'Chiron Super Sport', year: 2021, engineType: '8.0 quad-turbo W16', powerHp: 1578, torqueNm: 1600, topSpeedKmh: 440, zeroTo100: 2.4, weightKg: 1995, drive: 'AWD', gears: 7, cc: 7993, notes: 'Longtail body, electronically limited 440 km/h.' },
  { category: 'hypercar', name: 'Koenigsegg Jesko Absolut', make: 'Koenigsegg', model: 'Jesko Absolut', year: 2022, engineType: '5.0 twin-turbo V8', powerHp: 1280, torqueNm: 1500, topSpeedKmh: 500, zeroTo100: 2.5, weightKg: 1320, drive: 'RWD', gears: 9, cc: 5065, notes: 'Low-drag Absolut body, 9-speed Light Speed Transmission. Top speed is a target, not a measured figure.' },
  { category: 'hypercar', name: 'Rimac Nevera', make: 'Rimac', model: 'Nevera', year: 2021, engineType: 'Four permanent-magnet electric motors (battery electric)', powerHp: 1914, torqueNm: 2360, topSpeedKmh: 412, zeroTo100: 1.85, weightKg: 2150, drive: 'AWD', gears: 1, cc: 0, notes: '120 kWh battery, torque vectoring, single-speed per motor.' },
  { category: 'hypercar', name: 'Mercedes-AMG One', make: 'Mercedes-AMG', model: 'One', year: 2022, engineType: '1.6 V6 turbo hybrid (F1-derived)', powerHp: 1063, torqueNm: null, topSpeedKmh: 352, zeroTo100: 2.9, weightKg: 1695, drive: 'AWD', gears: 7, cc: 1599, notes: 'Four electric motors, 11,000 rpm ICE.' },
  { category: 'hypercar', name: 'Aston Martin Valkyrie', make: 'Aston Martin', model: 'Valkyrie', year: 2021, engineType: '6.5 naturally aspirated V12 + KERS hybrid', powerHp: 1160, torqueNm: 900, topSpeedKmh: 355, zeroTo100: 2.5, weightKg: 1270, drive: 'RWD', gears: 7, cc: 6498, notes: 'Cosworth V12, 7-speed automated manual.' },
  { category: 'hypercar', name: 'Porsche 911 GT2 RS', make: 'Porsche', model: '911 GT2 RS', year: 2017, engineType: '3.8 twin-turbo flat-six (991.2)', powerHp: 690, torqueNm: 750, topSpeedKmh: 340, zeroTo100: 2.8, weightKg: 1470, drive: 'RWD', gears: 7, cc: 3800, notes: '992-generation successor is not this model; 991.2 GT2 RS.' },
  { category: 'hypercar', name: 'Ford GT', make: 'Ford', model: 'GT', year: 2017, engineType: '3.5 twin-turbo V6 EcoBoost', powerHp: 647, torqueNm: 746, topSpeedKmh: 348, zeroTo100: 2.9, weightKg: 1385, drive: 'RWD', gears: 7, cc: 3497, notes: 'Second-generation carbon-fibre supercar, 7-speed DCT.' },

  /* ---------- Superbikes ---------- */
  { category: 'superbike', name: 'Ducati Panigale V4 R', make: 'Ducati', model: 'Panigale V4 R', year: 2023, engineType: '998 cc Desmosedici Stradale R V4', powerHp: 237, torqueNm: 118, topSpeedKmh: 305, zeroTo100: 3.1, weightKg: 193, drive: 'RWD', gears: 6, cc: 998, notes: 'WorldSBK homologation special; 240.5 hp with race exhaust.' },
  { category: 'superbike', name: 'BMW M 1000 RR', make: 'BMW', model: 'M 1000 RR', year: 2021, engineType: '999 cc inline-four', powerHp: 205, torqueNm: 113, topSpeedKmh: 306, zeroTo100: 3.1, weightKg: 192, drive: 'RWD', gears: 6, cc: 999, notes: 'M winglets, carbon wheels on M Competition.' },
  { category: 'superbike', name: 'Kawasaki Ninja H2R', make: 'Kawasaki', model: 'Ninja H2R', year: 2015, engineType: '998 cc supercharged inline-four', powerHp: 310, torqueNm: 165, topSpeedKmh: 400, zeroTo100: 2.6, weightKg: 238, drive: 'RWD', gears: 6, cc: 998, notes: 'Track-only forced-induction hyperbike.' },
  { category: 'superbike', name: 'Aprilia RSV4 Factory', make: 'Aprilia', model: 'RSV4 Factory', year: 2021, engineType: '1099 cc 65-degree V4', powerHp: 217, torqueNm: 125, topSpeedKmh: 305, zeroTo100: 3.1, weightKg: 202, drive: 'RWD', gears: 6, cc: 1099, notes: 'Öhlins semi-active suspension, winglets.' },
  { category: 'superbike', name: 'Honda CBR1000RR-R Fireblade SP', make: 'Honda', model: 'CBR1000RR-R Fireblade SP', year: 2020, engineType: '1000 cc inline-four', powerHp: 214, torqueNm: 113, topSpeedKmh: 299, zeroTo100: 3.1, weightKg: 201, drive: 'RWD', gears: 6, cc: 1000, notes: 'MotoGP-inspired aero, titanium con-rods.' },
  { category: 'superbike', name: 'Yamaha YZF-R1M', make: 'Yamaha', model: 'YZF-R1M', year: 2022, engineType: '998 cc crossplane inline-four', powerHp: 197, torqueNm: 113, topSpeedKmh: 299, zeroTo100: 3.1, weightKg: 202, drive: 'RWD', gears: 6, cc: 998, notes: 'Öhlins electronic race suspension, carbon fairing.' },
  { category: 'superbike', name: 'Kawasaki Ninja ZX-10RR', make: 'Kawasaki', model: 'Ninja ZX-10RR', year: 2021, engineType: '998 cc inline-four', powerHp: 201, torqueNm: 113, topSpeedKmh: 299, zeroTo100: 3.1, weightKg: 207, drive: 'RWD', gears: 6, cc: 998, notes: 'WorldSBK homologation model, race ECU.' },
  { category: 'superbike', name: 'Ducati Panigale V4 S', make: 'Ducati', model: 'Panigale V4 S', year: 2022, engineType: '1103 cc Desmosedici Stradale V4', powerHp: 215, torqueNm: 124, topSpeedKmh: 300, zeroTo100: 3.0, weightKg: 195, drive: 'RWD', gears: 6, cc: 1103, notes: 'Öhlins NPX fork and TTX36 shock.' },
  { category: 'superbike', name: 'Suzuki Hayabusa', make: 'Suzuki', model: 'Hayabusa', year: 2021, engineType: '1340 cc inline-four', powerHp: 187, torqueNm: 150, topSpeedKmh: 299, zeroTo100: 3.2, weightKg: 264, drive: 'RWD', gears: 6, cc: 1340, notes: 'Third-generation Hayabusa, electronically limited top speed.' },
  { category: 'superbike', name: 'MV Agusta F4 RC', make: 'MV Agusta', model: 'F4 RC', year: 2017, engineType: '998 cc inline-four', powerHp: 205, torqueNm: 115, topSpeedKmh: 302, zeroTo100: 3.1, weightKg: 183, drive: 'RWD', gears: 6, cc: 998, notes: 'Reparto Corse limited edition with race kit.' },

  /* ---------- MotoGP prototypes ---------- */
  { category: 'motogp', name: 'Ducati Desmosedici GP25', make: 'Ducati', model: 'Desmosedici GP25', year: 2025, engineType: '1000 cc 90-degree V4 four-stroke prototype', powerHp: 255, torqueNm: null, topSpeedKmh: 366, zeroTo100: 2.5, weightKg: 157, drive: 'RWD', gears: 6, cc: 1000, notes: 'MotoGP prototype class. Power and top speed are estimates.' },
  { category: 'motogp', name: 'Ducati Desmosedici GP24', make: 'Ducati', model: 'Desmosedici GP24', year: 2024, engineType: '1000 cc 90-degree V4 four-stroke prototype', powerHp: 252, torqueNm: null, topSpeedKmh: 365, zeroTo100: 2.5, weightKg: 157, drive: 'RWD', gears: 6, cc: 1000, notes: 'MotoGP prototype class. Power and top speed are estimates.' },
  { category: 'motogp', name: 'Yamaha YZR-M1', make: 'Yamaha', model: 'YZR-M1', year: 2024, engineType: '1000 cc inline-four four-stroke prototype', powerHp: 245, torqueNm: null, topSpeedKmh: 357, zeroTo100: 2.6, weightKg: 157, drive: 'RWD', gears: 6, cc: 1000, notes: 'MotoGP prototype class, inline-four layout. Estimates.' },
  { category: 'motogp', name: 'Honda RC213V', make: 'Honda', model: 'RC213V', year: 2024, engineType: '1000 cc V4 four-stroke prototype', powerHp: 250, torqueNm: null, topSpeedKmh: 358, zeroTo100: 2.6, weightKg: 157, drive: 'RWD', gears: 6, cc: 1000, notes: 'MotoGP prototype class. Estimates.' },
  { category: 'motogp', name: 'KTM RC16', make: 'KTM', model: 'RC16', year: 2024, engineType: '1000 cc V4 four-stroke prototype', powerHp: 250, torqueNm: null, topSpeedKmh: 360, zeroTo100: 2.6, weightKg: 157, drive: 'RWD', gears: 6, cc: 1000, notes: 'MotoGP prototype class, steel trellis frame, WP suspension. Estimates.' },
  { category: 'motogp', name: 'Aprilia RS-GP', make: 'Aprilia', model: 'RS-GP', year: 2024, engineType: '1000 cc 65-degree V4 four-stroke prototype', powerHp: 250, torqueNm: null, topSpeedKmh: 360, zeroTo100: 2.6, weightKg: 157, drive: 'RWD', gears: 6, cc: 1000, notes: 'MotoGP prototype class. Estimates.' },
  { category: 'motogp', name: 'Suzuki GSX-RR', make: 'Suzuki', model: 'GSX-RR', year: 2022, engineType: '1000 cc inline-four four-stroke prototype', powerHp: 240, torqueNm: null, topSpeedKmh: 356, zeroTo100: 2.6, weightKg: 157, drive: 'RWD', gears: 6, cc: 1000, notes: 'MotoGP prototype class, Suzuki works inline-four. Estimates.' },
  { category: 'motogp', name: 'Honda RC211V', make: 'Honda', model: 'RC211V', year: 2003, engineType: '990 cc 90-degree V5 four-stroke prototype', powerHp: 245, torqueNm: null, topSpeedKmh: 340, zeroTo100: 2.6, weightKg: 145, drive: 'RWD', gears: 6, cc: 990, notes: 'Historic 990 cc MotoGP prototype (V5). Estimates.' },
  { category: 'motogp', name: 'Ducati GP7', make: 'Ducati', model: 'GP7', year: 2007, engineType: '800 cc 90-degree V4 four-stroke prototype', powerHp: 220, torqueNm: null, topSpeedKmh: 330, zeroTo100: 2.7, weightKg: 148, drive: 'RWD', gears: 6, cc: 800, notes: 'Historic 800 cc MotoGP prototype (V4). Estimates.' },
  { category: 'motogp', name: 'Yamaha M1 (2004)', make: 'Yamaha', model: 'M1', year: 2004, engineType: '990 cc inline-four four-stroke prototype', powerHp: 230, torqueNm: null, topSpeedKmh: 335, zeroTo100: 2.7, weightKg: 148, drive: 'RWD', gears: 6, cc: 990, notes: 'Historic 990 cc MotoGP prototype (inline-four). Estimates.' }
];

/* Engine architecture -> audio profile. Every audio profile is a designed
 * Web Audio approximation, never a licensed recording. */
function audioProfileFor(raw) {
  const e = raw.engineType.toLowerCase();
  if (raw.category === 'f1') return 'f1-v6-hybrid-turbo';
  if (raw.category === 'motogp') {
    if (e.indexOf('inline-four') >= 0) return 'motogp-inline4';
    if (e.indexOf('v5') >= 0) return 'motogp-v5';
    if (e.indexOf('800 cc') >= 0) return 'motogp-v4-800';
    return 'motogp-v4';
  }
  if (raw.category === 'superbike') {
    if (e.indexOf('supercharged') >= 0) return 'inline4-supercharged';
    if (e.indexOf('1340') >= 0) return 'inline4-big-bore';
    if (e.indexOf('v4') >= 0) return 'v4-road-superbike';
    return 'inline4-superbike';
  }
  if (raw.category === 'hypercar' && e.indexOf('battery electric') >= 0) return 'electric-quad-motor';
  if (e.indexOf('w16') >= 0) return 'w16-quad-turbo';
  if (e.indexOf('v12') >= 0) return 'v12-naturally-aspirated';
  if (e.indexOf('v8') >= 0) {
    if (raw.category === 'hypercar' && e.indexOf('hybrid') >= 0) return 'v8-twin-turbo-hybrid';
    if (e.indexOf('turbo') >= 0) return 'v8-twin-turbo';
    return 'v8-naturally-aspirated';
  }
  if (e.indexOf('flat-six') >= 0) return 'flat-six-turbo';
  if (e.indexOf('v6') >= 0) {
    if (e.indexOf('hybrid') >= 0) return 'v6-turbo-hybrid-f1';
    return 'v6-twin-turbo';
  }
  return 'v6-twin-turbo';
}

function physicsProfileFor(raw) {
  if (raw.category === 'f1') return 'apex-f1';
  if (raw.category === 'motogp') return 'motogp-gp26';
  if (raw.category === 'superbike') {
    if (/hayabusa/i.test(raw.name)) return 'neon-r1';
    if (/supercharged/i.test(raw.engineType) || /v4/i.test(raw.engineType)) return 'volt-rx';
    return 'volt-rx';
  }
  if (raw.drive === 'AWD' || /mid|electric/i.test(raw.notes)) return 'apex-rs';
  if (/gt2 rs/i.test(raw.name)) return 'thunder-ss';
  return 'vortex-gt';
}

function slug(s) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function buildEntry(raw) {
  const colors = MAKES[raw.make] || { body: '#94a3b8', dark: '#1e293b', accent: '#e2e8f0' };
  const meta = CATEGORY_META[raw.category];
  const cam = CAMERAS[raw.category];
  const id = slug(raw.make + '-' + raw.model + '-' + raw.year);
  const powerKw = Math.round(raw.powerHp * 0.7457);
  return {
    id: id,
    name: raw.name,
    make: raw.make,
    model: raw.model,
    category: raw.category,
    categoryLabel: meta.label,
    modelYear: raw.year,
    engineType: raw.engineType,
    specs: {
      powerHp: raw.powerHp,
      powerKw: powerKw,
      torqueNm: raw.torqueNm,
      topSpeedKmh: raw.topSpeedKmh,
      zeroTo100Sec: raw.zeroTo100,
      weightKg: raw.weightKg,
      drivetrain: raw.drive,
      gears: raw.gears,
      displacementCc: raw.cc,
      powerToWeightHpPerTonne: Math.round((raw.powerHp / raw.weightKg) * 1000)
    },
    physics: {
      profileId: physicsProfileFor(raw),
      baselineRef: 'LD.Sim.VEHICLES.PROFILES',
      note: 'Physics profile is a handling class mapping, not a manufacturer measurement.'
    },
    audio: {
      profileId: audioProfileFor(raw),
      approximation: true,
      note: 'Designed Web Audio synthesis approximation. No licensed recording is included.'
    },
    camera: {
      preset: cam.preset,
      chaseDist: cam.chaseDist,
      chaseHeight: cam.chaseHeight,
      fov: cam.fov,
      eyeOffset: cam.eyeOffset,
      hoodOffset: cam.hoodOffset
    },
    preview: {
      shape: meta.previewShape,
      label: 'PLACEHOLDER',
      bodyColor: colors.body,
      darkColor: colors.dark,
      accentColor: colors.accent
    },
    asset: {
      status: 'unavailable',
      placeholder: true,
      expectedGlb: 'assets/vehicles/' + id + '/model.glb',
      glb: null,
      lods: [],
      textures: [],
      source: null,
      creator: null,
      license: null,
      licenseVerified: false,
      attribution: null,
      redistribution: null
    },
    status: 'catalogue-only',
    statusNote: 'No verified, legally redistributable GLB/glTF model for this exact model year has been supplied. A clearly labelled placeholder preview is shown. No other vehicle is shown under this name.',
    referenceNotes: raw.notes
  };
}

/* Asset override table. Add an entry only after recording source, creator,
 * licence, attribution and redistribution restrictions. Left empty on purpose:
 * no licensed asset was found in this environment. */
const ASSET_OVERRIDES = {
  "mclaren-mcl39-2025": {
    "glb": "assets/vehicles/f1-mclaren-mcl39.glb",
    "lods": [],
    "textures": [],
    "source": "procedural/original (Lighting Dash)",
    "creator": "Lighting Dash (generated with Blender)",
    "license": "MIT",
    "licenseVerified": true,
    "attribution": "Generated by Lighting Dash Blender generator (original procedural geometry, no manufacturer data).",
    "redistribution": "Allowed under MIT"
  },
  "ferrari-sf-25-2025": {
    "glb": "assets/vehicles/f1-ferrari-sf25.glb",
    "lods": [],
    "textures": [],
    "source": "procedural/original (Lighting Dash)",
    "creator": "Lighting Dash (generated with Blender)",
    "license": "MIT",
    "licenseVerified": true,
    "attribution": "Generated by Lighting Dash Blender generator (original procedural geometry, no manufacturer data).",
    "redistribution": "Allowed under MIT"
  },
  "red-bull-rb21-2025": {
    "glb": "assets/vehicles/f1-redbull-rb21.glb",
    "lods": [],
    "textures": [],
    "source": "procedural/original (Lighting Dash)",
    "creator": "Lighting Dash (generated with Blender)",
    "license": "MIT",
    "licenseVerified": true,
    "attribution": "Generated by Lighting Dash Blender generator (original procedural geometry, no manufacturer data).",
    "redistribution": "Allowed under MIT"
  },
  "mercedes-w16-2025": {
    "glb": "assets/vehicles/f1-mercedes-w16.glb",
    "lods": [],
    "textures": [],
    "source": "procedural/original (Lighting Dash)",
    "creator": "Lighting Dash (generated with Blender)",
    "license": "MIT",
    "licenseVerified": true,
    "attribution": "Generated by Lighting Dash Blender generator (original procedural geometry, no manufacturer data).",
    "redistribution": "Allowed under MIT"
  },
  "aston-martin-amr25-2025": {
    "glb": "assets/vehicles/f1-astonmartin-amr25.glb",
    "lods": [],
    "textures": [],
    "source": "procedural/original (Lighting Dash)",
    "creator": "Lighting Dash (generated with Blender)",
    "license": "MIT",
    "licenseVerified": true,
    "attribution": "Generated by Lighting Dash Blender generator (original procedural geometry, no manufacturer data).",
    "redistribution": "Allowed under MIT"
  },
  "alpine-a525-2025": {
    "glb": "assets/vehicles/f1-alpine-a525.glb",
    "lods": [],
    "textures": [],
    "source": "procedural/original (Lighting Dash)",
    "creator": "Lighting Dash (generated with Blender)",
    "license": "MIT",
    "licenseVerified": true,
    "attribution": "Generated by Lighting Dash Blender generator (original procedural geometry, no manufacturer data).",
    "redistribution": "Allowed under MIT"
  },
  "williams-fw47-2025": {
    "glb": "assets/vehicles/f1-williams-fw47.glb",
    "lods": [],
    "textures": [],
    "source": "procedural/original (Lighting Dash)",
    "creator": "Lighting Dash (generated with Blender)",
    "license": "MIT",
    "licenseVerified": true,
    "attribution": "Generated by Lighting Dash Blender generator (original procedural geometry, no manufacturer data).",
    "redistribution": "Allowed under MIT"
  },
  "haas-vf-25-2025": {
    "glb": "assets/vehicles/f1-haas-vf25.glb",
    "lods": [],
    "textures": [],
    "source": "procedural/original (Lighting Dash)",
    "creator": "Lighting Dash (generated with Blender)",
    "license": "MIT",
    "licenseVerified": true,
    "attribution": "Generated by Lighting Dash Blender generator (original procedural geometry, no manufacturer data).",
    "redistribution": "Allowed under MIT"
  },
  "racing-bulls-vcarb-02-2025": {
    "glb": "assets/vehicles/f1-racingbulls-vcarb02.glb",
    "lods": [],
    "textures": [],
    "source": "procedural/original (Lighting Dash)",
    "creator": "Lighting Dash (generated with Blender)",
    "license": "MIT",
    "licenseVerified": true,
    "attribution": "Generated by Lighting Dash Blender generator (original procedural geometry, no manufacturer data).",
    "redistribution": "Allowed under MIT"
  },
  "sauber-c45-2025": {
    "glb": "assets/vehicles/f1-sauber-c45.glb",
    "lods": [],
    "textures": [],
    "source": "procedural/original (Lighting Dash)",
    "creator": "Lighting Dash (generated with Blender)",
    "license": "MIT",
    "licenseVerified": true,
    "attribution": "Generated by Lighting Dash Blender generator (original procedural geometry, no manufacturer data).",
    "redistribution": "Allowed under MIT"
  },
  "ferrari-sf90-stradale-2020": {
    "glb": "assets/vehicles/sc-ferrari-sf90.glb",
    "lods": [],
    "textures": [],
    "source": "procedural/original (Lighting Dash)",
    "creator": "Lighting Dash (generated with Blender)",
    "license": "MIT",
    "licenseVerified": true,
    "attribution": "Generated by Lighting Dash Blender generator (original procedural geometry, no manufacturer data).",
    "redistribution": "Allowed under MIT"
  },
  "lamborghini-revuelto-2023": {
    "glb": "assets/vehicles/sc-lamborghini-revuelto.glb",
    "lods": [],
    "textures": [],
    "source": "procedural/original (Lighting Dash)",
    "creator": "Lighting Dash (generated with Blender)",
    "license": "MIT",
    "licenseVerified": true,
    "attribution": "Generated by Lighting Dash Blender generator (original procedural geometry, no manufacturer data).",
    "redistribution": "Allowed under MIT"
  },
  "mclaren-750s-2023": {
    "glb": "assets/vehicles/sc-mclaren-750s.glb",
    "lods": [],
    "textures": [],
    "source": "procedural/original (Lighting Dash)",
    "creator": "Lighting Dash (generated with Blender)",
    "license": "MIT",
    "licenseVerified": true,
    "attribution": "Generated by Lighting Dash Blender generator (original procedural geometry, no manufacturer data).",
    "redistribution": "Allowed under MIT"
  },
  "bugatti-chiron-super-sport-2021": {
    "glb": "assets/vehicles/sc-bugatti-chiron-ss.glb",
    "lods": [],
    "textures": [],
    "source": "procedural/original (Lighting Dash)",
    "creator": "Lighting Dash (generated with Blender)",
    "license": "MIT",
    "licenseVerified": true,
    "attribution": "Generated by Lighting Dash Blender generator (original procedural geometry, no manufacturer data).",
    "redistribution": "Allowed under MIT"
  },
  "koenigsegg-jesko-absolut-2022": {
    "glb": "assets/vehicles/sc-koenigsegg-jesko-absolut.glb",
    "lods": [],
    "textures": [],
    "source": "procedural/original (Lighting Dash)",
    "creator": "Lighting Dash (generated with Blender)",
    "license": "MIT",
    "licenseVerified": true,
    "attribution": "Generated by Lighting Dash Blender generator (original procedural geometry, no manufacturer data).",
    "redistribution": "Allowed under MIT"
  },
  "rimac-nevera-2021": {
    "glb": "assets/vehicles/sc-rimac-nevera.glb",
    "lods": [],
    "textures": [],
    "source": "procedural/original (Lighting Dash)",
    "creator": "Lighting Dash (generated with Blender)",
    "license": "MIT",
    "licenseVerified": true,
    "attribution": "Generated by Lighting Dash Blender generator (original procedural geometry, no manufacturer data).",
    "redistribution": "Allowed under MIT"
  },
  "mercedes-amg-one-2022": {
    "glb": "assets/vehicles/sc-mercedes-amg-one.glb",
    "lods": [],
    "textures": [],
    "source": "procedural/original (Lighting Dash)",
    "creator": "Lighting Dash (generated with Blender)",
    "license": "MIT",
    "licenseVerified": true,
    "attribution": "Generated by Lighting Dash Blender generator (original procedural geometry, no manufacturer data).",
    "redistribution": "Allowed under MIT"
  },
  "aston-martin-valkyrie-2021": {
    "glb": "assets/vehicles/sc-astonmartin-valkyrie.glb",
    "lods": [],
    "textures": [],
    "source": "procedural/original (Lighting Dash)",
    "creator": "Lighting Dash (generated with Blender)",
    "license": "MIT",
    "licenseVerified": true,
    "attribution": "Generated by Lighting Dash Blender generator (original procedural geometry, no manufacturer data).",
    "redistribution": "Allowed under MIT"
  },
  "porsche-911-gt2-rs-2017": {
    "glb": "assets/vehicles/sc-porsche-911-gt2rs.glb",
    "lods": [],
    "textures": [],
    "source": "procedural/original (Lighting Dash)",
    "creator": "Lighting Dash (generated with Blender)",
    "license": "MIT",
    "licenseVerified": true,
    "attribution": "Generated by Lighting Dash Blender generator (original procedural geometry, no manufacturer data).",
    "redistribution": "Allowed under MIT"
  },
  "ford-gt-2017": {
    "glb": "assets/vehicles/sc-ford-gt.glb",
    "lods": [],
    "textures": [],
    "source": "procedural/original (Lighting Dash)",
    "creator": "Lighting Dash (generated with Blender)",
    "license": "MIT",
    "licenseVerified": true,
    "attribution": "Generated by Lighting Dash Blender generator (original procedural geometry, no manufacturer data).",
    "redistribution": "Allowed under MIT"
  },
  "ducati-panigale-v4-r-2023": {
    "glb": "assets/vehicles/sb-ducati-panigale-v4r.glb",
    "lods": [],
    "textures": [],
    "source": "procedural/original (Lighting Dash)",
    "creator": "Lighting Dash (generated with Blender)",
    "license": "MIT",
    "licenseVerified": true,
    "attribution": "Generated by Lighting Dash Blender generator (original procedural geometry, no manufacturer data).",
    "redistribution": "Allowed under MIT"
  },
  "bmw-m-1000-rr-2021": {
    "glb": "assets/vehicles/sb-bmw-m1000rr.glb",
    "lods": [],
    "textures": [],
    "source": "procedural/original (Lighting Dash)",
    "creator": "Lighting Dash (generated with Blender)",
    "license": "MIT",
    "licenseVerified": true,
    "attribution": "Generated by Lighting Dash Blender generator (original procedural geometry, no manufacturer data).",
    "redistribution": "Allowed under MIT"
  },
  "kawasaki-ninja-h2r-2015": {
    "glb": "assets/vehicles/sb-kawasaki-ninja-h2r.glb",
    "lods": [],
    "textures": [],
    "source": "procedural/original (Lighting Dash)",
    "creator": "Lighting Dash (generated with Blender)",
    "license": "MIT",
    "licenseVerified": true,
    "attribution": "Generated by Lighting Dash Blender generator (original procedural geometry, no manufacturer data).",
    "redistribution": "Allowed under MIT"
  },
  "aprilia-rsv4-factory-2021": {
    "glb": "assets/vehicles/sb-aprilia-rsv4-factory.glb",
    "lods": [],
    "textures": [],
    "source": "procedural/original (Lighting Dash)",
    "creator": "Lighting Dash (generated with Blender)",
    "license": "MIT",
    "licenseVerified": true,
    "attribution": "Generated by Lighting Dash Blender generator (original procedural geometry, no manufacturer data).",
    "redistribution": "Allowed under MIT"
  },
  "honda-cbr1000rr-r-fireblade-sp-2020": {
    "glb": "assets/vehicles/sb-honda-cbr1000rr-r.glb",
    "lods": [],
    "textures": [],
    "source": "procedural/original (Lighting Dash)",
    "creator": "Lighting Dash (generated with Blender)",
    "license": "MIT",
    "licenseVerified": true,
    "attribution": "Generated by Lighting Dash Blender generator (original procedural geometry, no manufacturer data).",
    "redistribution": "Allowed under MIT"
  },
  "yamaha-yzf-r1m-2022": {
    "glb": "assets/vehicles/sb-yamaha-yzf-r1m.glb",
    "lods": [],
    "textures": [],
    "source": "procedural/original (Lighting Dash)",
    "creator": "Lighting Dash (generated with Blender)",
    "license": "MIT",
    "licenseVerified": true,
    "attribution": "Generated by Lighting Dash Blender generator (original procedural geometry, no manufacturer data).",
    "redistribution": "Allowed under MIT"
  },
  "kawasaki-ninja-zx-10rr-2021": {
    "glb": "assets/vehicles/sb-kawasaki-zx10rr.glb",
    "lods": [],
    "textures": [],
    "source": "procedural/original (Lighting Dash)",
    "creator": "Lighting Dash (generated with Blender)",
    "license": "MIT",
    "licenseVerified": true,
    "attribution": "Generated by Lighting Dash Blender generator (original procedural geometry, no manufacturer data).",
    "redistribution": "Allowed under MIT"
  },
  "ducati-panigale-v4-s-2022": {
    "glb": "assets/vehicles/sb-ducati-panigale-v4s.glb",
    "lods": [],
    "textures": [],
    "source": "procedural/original (Lighting Dash)",
    "creator": "Lighting Dash (generated with Blender)",
    "license": "MIT",
    "licenseVerified": true,
    "attribution": "Generated by Lighting Dash Blender generator (original procedural geometry, no manufacturer data).",
    "redistribution": "Allowed under MIT"
  },
  "suzuki-hayabusa-2021": {
    "glb": "assets/vehicles/sb-suzuki-hayabusa.glb",
    "lods": [],
    "textures": [],
    "source": "procedural/original (Lighting Dash)",
    "creator": "Lighting Dash (generated with Blender)",
    "license": "MIT",
    "licenseVerified": true,
    "attribution": "Generated by Lighting Dash Blender generator (original procedural geometry, no manufacturer data).",
    "redistribution": "Allowed under MIT"
  },
  "mv-agusta-f4-rc-2017": {
    "glb": "assets/vehicles/sb-mvagusta-f4rc.glb",
    "lods": [],
    "textures": [],
    "source": "procedural/original (Lighting Dash)",
    "creator": "Lighting Dash (generated with Blender)",
    "license": "MIT",
    "licenseVerified": true,
    "attribution": "Generated by Lighting Dash Blender generator (original procedural geometry, no manufacturer data).",
    "redistribution": "Allowed under MIT"
  },
  "ducati-desmosedici-gp25-2025": {
    "glb": "assets/vehicles/mg-ducati-gp25.glb",
    "lods": [],
    "textures": [],
    "source": "procedural/original (Lighting Dash)",
    "creator": "Lighting Dash (generated with Blender)",
    "license": "MIT",
    "licenseVerified": true,
    "attribution": "Generated by Lighting Dash Blender generator (original procedural geometry, no manufacturer data).",
    "redistribution": "Allowed under MIT"
  },
  "ducati-desmosedici-gp24-2024": {
    "glb": "assets/vehicles/mg-ducati-gp24.glb",
    "lods": [],
    "textures": [],
    "source": "procedural/original (Lighting Dash)",
    "creator": "Lighting Dash (generated with Blender)",
    "license": "MIT",
    "licenseVerified": true,
    "attribution": "Generated by Lighting Dash Blender generator (original procedural geometry, no manufacturer data).",
    "redistribution": "Allowed under MIT"
  },
  "yamaha-yzr-m1-2024": {
    "glb": "assets/vehicles/mg-yamaha-yzrm1.glb",
    "lods": [],
    "textures": [],
    "source": "procedural/original (Lighting Dash)",
    "creator": "Lighting Dash (generated with Blender)",
    "license": "MIT",
    "licenseVerified": true,
    "attribution": "Generated by Lighting Dash Blender generator (original procedural geometry, no manufacturer data).",
    "redistribution": "Allowed under MIT"
  },
  "honda-rc213v-2024": {
    "glb": "assets/vehicles/mg-honda-rc213v.glb",
    "lods": [],
    "textures": [],
    "source": "procedural/original (Lighting Dash)",
    "creator": "Lighting Dash (generated with Blender)",
    "license": "MIT",
    "licenseVerified": true,
    "attribution": "Generated by Lighting Dash Blender generator (original procedural geometry, no manufacturer data).",
    "redistribution": "Allowed under MIT"
  },
  "ktm-rc16-2024": {
    "glb": "assets/vehicles/mg-ktm-rc16.glb",
    "lods": [],
    "textures": [],
    "source": "procedural/original (Lighting Dash)",
    "creator": "Lighting Dash (generated with Blender)",
    "license": "MIT",
    "licenseVerified": true,
    "attribution": "Generated by Lighting Dash Blender generator (original procedural geometry, no manufacturer data).",
    "redistribution": "Allowed under MIT"
  },
  "aprilia-rs-gp-2024": {
    "glb": "assets/vehicles/mg-aprilia-rsgp.glb",
    "lods": [],
    "textures": [],
    "source": "procedural/original (Lighting Dash)",
    "creator": "Lighting Dash (generated with Blender)",
    "license": "MIT",
    "licenseVerified": true,
    "attribution": "Generated by Lighting Dash Blender generator (original procedural geometry, no manufacturer data).",
    "redistribution": "Allowed under MIT"
  },
  "suzuki-gsx-rr-2022": {
    "glb": "assets/vehicles/mg-suzuki-gsxrr.glb",
    "lods": [],
    "textures": [],
    "source": "procedural/original (Lighting Dash)",
    "creator": "Lighting Dash (generated with Blender)",
    "license": "MIT",
    "licenseVerified": true,
    "attribution": "Generated by Lighting Dash Blender generator (original procedural geometry, no manufacturer data).",
    "redistribution": "Allowed under MIT"
  },
  "honda-rc211v-2003": {
    "glb": "assets/vehicles/mg-honda-rc211v.glb",
    "lods": [],
    "textures": [],
    "source": "procedural/original (Lighting Dash)",
    "creator": "Lighting Dash (generated with Blender)",
    "license": "MIT",
    "licenseVerified": true,
    "attribution": "Generated by Lighting Dash Blender generator (original procedural geometry, no manufacturer data).",
    "redistribution": "Allowed under MIT"
  },
  "ducati-gp7-2007": {
    "glb": "assets/vehicles/mg-ducati-gp7.glb",
    "lods": [],
    "textures": [],
    "source": "procedural/original (Lighting Dash)",
    "creator": "Lighting Dash (generated with Blender)",
    "license": "MIT",
    "licenseVerified": true,
    "attribution": "Generated by Lighting Dash Blender generator (original procedural geometry, no manufacturer data).",
    "redistribution": "Allowed under MIT"
  },
  "yamaha-m1-2004": {
    "glb": "assets/vehicles/mg-yamaha-m1-2004.glb",
    "lods": [],
    "textures": [],
    "source": "procedural/original (Lighting Dash)",
    "creator": "Lighting Dash (generated with Blender)",
    "license": "MIT",
    "licenseVerified": true,
    "attribution": "Generated by Lighting Dash Blender generator (original procedural geometry, no manufacturer data).",
    "redistribution": "Allowed under MIT"
  }
}


function main() {
  const entries = RAW.map(buildEntry);
  entries.forEach(function (entry) {
    const ov = ASSET_OVERRIDES[entry.id];
    if (ov) {
      entry.asset = Object.assign({}, entry.asset, ov, { expectedGlb: ov.glb, status: 'available', placeholder: false });
      entry.status = 'available';
      entry.statusNote = 'Verified asset recorded: ' + ov.license + ' (' + ov.creator + ').';
    }
  });

  const ids = new Set();
  const names = new Set();
  entries.forEach(function (e) {
    if (ids.has(e.id)) throw new Error('Duplicate vehicle id: ' + e.id);
    if (names.has(e.name)) throw new Error('Duplicate catalogue name: ' + e.name);
    ids.add(e.id);
    names.add(e.name);
  });
  ['f1', 'hypercar', 'superbike', 'motogp'].forEach(function (cat) {
    const n = entries.filter(function (e) { return e.category === cat; }).length;
    if (n !== 10) throw new Error('Category ' + cat + ' has ' + n + ' entries, expected 10');
  });

  const catalogue = {
    schema: 'lighting-dash.vehicle-registry/1',
    version: VERSION,
    sourceReference: 'cars-bikes.txt (supplied master catalogue reference)',
    sourceReferenceNote: 'The separate cars-bikes.txt file was not present in this workspace. The 40 exact vehicle identities from the task brief are used verbatim.',
    counts: { total: entries.length, f1: 10, hypercar: 10, superbike: 10, motogp: 10 },
    assetPolicy: 'No asset is claimed as manufacturer-accurate or commercially usable unless source, creator, licence, attribution and redistribution rights are recorded and verified.',
    categories: Object.keys(CATEGORY_META).map(function (k) { return { id: k, label: CATEGORY_META[k].label, plural: CATEGORY_META[k].plural, count: 10 }; }),
    vehicles: entries
  };

  const manifest = {
    schema: 'lighting-dash.asset-manifest/1',
    version: VERSION,
    generatedFrom: 'data/vehicles/catalogue.json',
    policy: 'Missing assets must fail gracefully and be reported clearly. Placeholder previews are code-drawn and are not manufacturer geometry.',
    assets: entries.map(function (e) {
      return {
        vehicleId: e.id,
        name: e.name,
        category: e.category,
        expectedGlb: e.asset.expectedGlb,
        present: e.asset.status === 'available',
        status: e.asset.status,
        placeholderPreview: e.preview.shape,
        source: e.asset.source,
        creator: e.asset.creator,
        license: e.asset.license,
        licenseVerified: e.asset.licenseVerified,
        attribution: e.asset.attribution,
        redistribution: e.asset.redistribution
      };
    })
  };

  /* The browser file embeds the compact raw data and the same build logic
   * instead of repeating the expanded catalogue 40 times, which keeps the
   * committed file small while LD.VehicleCatalogueData stays identical. */
  const js = '/* Lighting Dash — GENERATED FILE. Do not edit by hand.\n' +
    ' * Run: node tools/build-vehicle-registry.js\n' +
    ' * Catalogue version: ' + VERSION + '\n' +
    ' * Expands raw rows with the same logic as the generator.\n' +
    ' */\n' +
    '(function () {\n' +
    '  \'use strict\';\n' +
    '  window.LD = window.LD || {};\n' +
    '  const VERSION = ' + JSON.stringify(VERSION) + ';\n' +
    '  const MAKES = ' + JSON.stringify(MAKES, null, 1) + ';\n' +
    '  const CAMERAS = ' + JSON.stringify(CAMERAS, null, 1) + ';\n' +
    '  const CATEGORY_META = ' + JSON.stringify(CATEGORY_META, null, 1) + ';\n' +
    '  const RAW = ' + JSON.stringify(RAW, null, 1) + ';\n' +
    '  const ASSET_OVERRIDES = ' + JSON.stringify(ASSET_OVERRIDES, null, 2) + ';\n' +
    '  const audioProfileFor = ' + audioProfileFor.toString() + ';\n' +
    '  const physicsProfileFor = ' + physicsProfileFor.toString() + ';\n' +
    '  const slug = ' + slug.toString() + ';\n' +
    '  const buildEntry = ' + buildEntry.toString() + ';\n' +
    '  function assemble() {\n' +
    '    const entries = RAW.map(buildEntry);\n' +
    '    entries.forEach(function (entry) {\n' +
    '      const ov = ASSET_OVERRIDES[entry.id];\n' +
    '      if (ov) {\n' +
    '        entry.asset = Object.assign({}, entry.asset, ov, { expectedGlb: ov.glb, status: \'available\', placeholder: false });\n' +
    '        entry.status = \'available\';\n' +
    '        entry.statusNote = \'Verified asset recorded: \' + ov.license + \' (\' + ov.creator + \').\';\n' +
    '      }\n' +
    '    });\n' +
    '    return {\n' +
    '      schema: \'lighting-dash.vehicle-registry/1\',\n' +
    '      version: VERSION,\n' +
    '      sourceReference: \'cars-bikes.txt (supplied master catalogue reference)\',\n' +
    '      sourceReferenceNote: \'The separate cars-bikes.txt file was not present in this workspace. The 40 exact vehicle identities from the task brief are used verbatim.\',\n' +
    '      counts: { total: entries.length, f1: 10, hypercar: 10, superbike: 10, motogp: 10 },\n' +
    '      assetPolicy: \'No asset is claimed as manufacturer-accurate or commercially usable unless source, creator, licence, attribution and redistribution rights are recorded and verified.\',\n' +
    '      categories: Object.keys(CATEGORY_META).map(function (k) { return { id: k, label: CATEGORY_META[k].label, plural: CATEGORY_META[k].plural, count: 10 }; }),\n' +
    '      vehicles: entries\n' +
    '    };\n' +
    '  }\n' +
    '  LD.VehicleCatalogueData = assemble();\n' +
    '})();\n';

  const written = [
    ['js/vehicles/catalogue-data.js', js],
    ['data/vehicles/catalogue.json', JSON.stringify(catalogue, null, 2) + '\n'],
    ['data/vehicles/assets.manifest.json', JSON.stringify(manifest, null, 2) + '\n']
  ];
  written.forEach(function (pair) {
    const file = path.join(ROOT, pair[0]);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, pair[1]);
    console.log('wrote ' + pair[0] + ' (' + Buffer.byteLength(pair[1]) + ' bytes)');
  });
  console.log('vehicles: ' + entries.length + ' · available assets: ' + entries.filter(function (e) { return e.asset.status === 'available'; }).length + ' · placeholders: ' + entries.filter(function (e) { return e.asset.placeholder; }).length);
}

if (require.main === module) main();
module.exports = { RAW: RAW, buildEntry: buildEntry, audioProfileFor: audioProfileFor, physicsProfileFor: physicsProfileFor, CATEGORY_META: CATEGORY_META, CAMERAS: CAMERAS };
