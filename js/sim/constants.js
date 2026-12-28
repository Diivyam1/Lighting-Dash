/* Lighting Dash 3D — physics constants, rulesets, surface profiles and shared enums. */
(function () {
  'use strict';

  window.LD = window.LD || {};
  LD.Sim = LD.Sim || {};

  const SIM_CONSTANTS = {
    /* Fixed physics step: 120 Hz for stiff F1/motorcycle suspension stability. */
    FIXED_DT: 1 / 120,
    MAX_FRAME_DT: 0.05,
    MAX_SUBSTEPS: 8,

    /* Environmental constants (SI units). */
    GRAVITY: 9.80665,
    AIR_DENSITY: 1.225, /* kg/m^3 at sea level, 15 C */
    MS_TO_KMH: 3.6,
    MS_TO_MPH: 2.23693629,
    RAD_TO_DEG: 180 / Math.PI,
    DEG_TO_RAD: Math.PI / 180,

    /* Rulesets — nitro is strictly restricted to ARCADE mode. */
    RULESET: {
      SIMULATOR: 'simulator',
      ARCADE: 'arcade'
    },

    /* Vehicle categories used across physics, damage, cockpit and HUD. */
    CATEGORY: {
      CAR: 'car',
      F1: 'f1',
      SUPERBIKE: 'superbike',
      CRUISER: 'cruiser',
      MOTOGP: 'motogp'
    },

    /* Driven axle layout. */
    DRIVETRAIN: {
      FWD: 'FWD',
      RWD: 'RWD',
      AWD: 'AWD'
    },

    /* Camera modes supported by the 3D simulator. */
    CAMERA_MODE: {
      CHASE: 'chase',
      COCKPIT: 'cockpit',
      HOOD: 'hood',
      CINEMATIC: 'cinematic'
    },

    /* ERS deployment modes for Formula 1 cars. */
    ERS_MODE: {
      HARVEST: 'harvest',
      BALANCED: 'balanced',
      OVERTAKE: 'overtake'
    },

    /* Track surface grip and rolling resistance modifiers. */
    SURFACES: {
      asphalt: { id: 'asphalt', grip: 1.0, rollMul: 1.0, dragAdd: 0.0, bumpAmp: 0.0 },
      curb: { id: 'curb', grip: 0.86, rollMul: 1.25, dragAdd: 0.05, bumpAmp: 0.018 },
      wet: { id: 'wet', grip: 0.72, rollMul: 1.15, dragAdd: 0.08, bumpAmp: 0.002 },
      gravel: { id: 'gravel', grip: 0.54, rollMul: 3.2, dragAdd: 0.85, bumpAmp: 0.032 },
      grass: { id: 'grass', grip: 0.46, rollMul: 3.6, dragAdd: 1.1, bumpAmp: 0.028 }
    },

    /* Track world scaling from legacy track segment units to SI metres. */
    TRACK: {
      SEG_TO_METERS: 4.0,     /* 200 segment units -> 4 m */
      ROAD_HALF_WIDTH: 7.5,   /* 15 m wide racing circuit */
      BARRIER_HALF_WIDTH: 12.2,
      ELEVATION_SCALE: 0.025
    },

    /* Impact severity thresholds in m/s relative closing speed. */
    IMPACT_SEVERITY: {
      LOW_MIN: 1.8,
      MED_MIN: 9.0,
      HIGH_MIN: 20.0
    },

    /* Rapier3D CDN ES module URL (used when online and WebAssembly is allowed). */
    RAPIER_CDN_URL: 'https://cdn.jsdelivr.net/npm/@dimforge/rapier3d-compat@0.14.0/rapier.mjs',
    THREE_CDN_URL: 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js'
  };

  LD.Sim.CONSTANTS = SIM_CONSTANTS;
})();
