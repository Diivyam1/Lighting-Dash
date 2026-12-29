/* Lighting Dash — Phase 7 graphics presets, device detection and persistence. */
(function () {
  'use strict';

  window.LD = window.LD || {};
  LD.Scene3D = LD.Scene3D || {};

  const STORAGE_KEY = 'lightingdash.graphics.v1';

  const PRESETS = {
    low: {
      id: 'low', label: 'Low',
      antialias: false, pixelRatioCap: 0.8, resolutionScale: 0.8,
      shadows: false, shadowMapSize: 512, reflections: false,
      effects: 0.35, particles: 0.35, propDensity: 0.35, shadowsEnabled: false,
      environmentMap: false, motionBlur: false, textureAnisotropy: 1, fogDensityMul: 0.7, reflectionScale: 0.35, autoOptimize: true,
      grade: 0.65, bloom: 0.25, volumetric: false,
       gradeProfile: "daylight", gradeTemperature: 0, gradeShadows: 0, gradeHighlights: 0, gradeSharpen: 0
    },
    medium: {
      id: 'medium', label: 'Medium',
      antialias: true, pixelRatioCap: 1.0, resolutionScale: 1.0,
      shadows: true, shadowMapSize: 1024, reflections: true,
      effects: 0.65, particles: 0.65, propDensity: 0.6, shadowsEnabled: true,
      environmentMap: true, motionBlur: false, textureAnisotropy: 2, fogDensityMul: 0.85, reflectionScale: 0.5, autoOptimize: true,
      grade: 0.9, bloom: 0.55, volumetric: true,
       gradeProfile: "daylight", gradeTemperature: 0, gradeShadows: 0, gradeHighlights: 0, gradeSharpen: 0
    },
    high: {
      id: 'high', label: 'High',
      antialias: true, pixelRatioCap: 1.5, resolutionScale: 1.0,
      shadows: true, shadowMapSize: 2048, reflections: true,
      effects: 1.0, particles: 1.0, propDensity: 1.0, shadowsEnabled: true,
      environmentMap: true, motionBlur: true, textureAnisotropy: 4, fogDensityMul: 1.0, reflectionScale: 0.7, autoOptimize: true,
      grade: 1.0, bloom: 0.8, volumetric: true,
       gradeProfile: "cinematic", gradeTemperature: 0, gradeShadows: 0, gradeHighlights: 0, gradeSharpen: 0
    },
    ultra: {
      id: 'ultra', label: 'Ultra',
      antialias: true, pixelRatioCap: 2.0, resolutionScale: 1.0,
      shadows: true, shadowMapSize: 4096, reflections: true,
      effects: 1.25, particles: 1.35, propDensity: 1.35, shadowsEnabled: true,
      environmentMap: true, motionBlur: true, textureAnisotropy: 8, fogDensityMul: 1.0, reflectionScale: 0.9, autoOptimize: true,
      grade: 1.15, bloom: 1.1, volumetric: true,
       gradeProfile: "cinematic", gradeTemperature: 0, gradeShadows: 0, gradeHighlights: 0, gradeSharpen: 0
    }
  };

  const DEFAULT_SETTINGS = {
    preset: 'high',
    resolutionScale: 1.0,
    shadows: true,
    reflections: true,
    effects: true,
    textureQuality: 'high',
    grade: 1.0,
    bloom: 0.8,
    volumetric: true,
    reflectionScale: 0.7,
    showPerf: true
  };

  function load() {
    try {
      const raw = JSON.parse((LD.PlayerStorage || localStorage).getItem(STORAGE_KEY) || 'null');
      if (raw && typeof raw === 'object') return Object.assign({}, DEFAULT_SETTINGS, raw);
    } catch (e) { /* ignore */ }
    return null;
  }

  function save(s) {
    try { (LD.PlayerStorage || localStorage).setItem(STORAGE_KEY, JSON.stringify(s)); } catch (e) { /* ignore */ }
  }

  /* Conservative device capability detection. Never enables the heaviest
   * effects on weak or mobile hardware. */
  function detectTier() {
    const nav = window.navigator || {};
    const cores = nav.hardwareConcurrency || 4;
    const mem = nav.deviceMemory || 4;
    const touch = ('ontouchstart' in window) || (nav.maxTouchPoints && nav.maxTouchPoints > 0);
    const mobileUa = /Android|iPhone|iPad|iPod|Mobile/i.test(nav.userAgent || '');
    const dpr = window.devicePixelRatio || 1;
    const webgl2 = (function () {
      try {
        const c = document.createElement('canvas');
        return !!c.getContext('webgl2');
      } catch (e) { return false; }
    })();
    if (!webgl2) return 'low';
    if (mobileUa || (touch && cores <= 4)) return (cores >= 6 && mem >= 6 && dpr <= 3) ? 'medium' : 'low';
    if (cores <= 2 || mem <= 2) return 'low';
    if (cores <= 4 || mem <= 4) return 'medium';
    if (cores >= 8 && mem >= 8) return 'ultra';
    return 'high';
  }

  const GraphicsSettings = {
    PRESETS: PRESETS,
    DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    settings: Object.assign({}, DEFAULT_SETTINGS),
    detectedTier: 'high',

    init: function () {
      this.detectedTier = detectTier();
      const stored = load();
      if (stored) {
        this.settings = stored;
      } else {
        const tier = this.detectedTier;
        this.settings.preset = (tier === 'ultra') ? 'high' : tier;
        this.settings.resolutionScale = PRESETS[this.settings.preset].resolutionScale;
        save(this.settings);
      }
      return this;
    },

    /* Resolved preset values with user overrides applied. */
    resolve: function (settings) {
      const s = settings || this.settings;
      const p = PRESETS[s.preset] || PRESETS.high;
      const resolutionScale = Math.max(0.5, Math.min(1.5, Number(s.resolutionScale) || p.resolutionScale || 1));
      return Object.assign({}, p, {
        resolutionScale: resolutionScale,
        autoOptimize:s.autoOptimize!==false,
        shadows: s.shadows !== false && p.shadows,
        reflections: s.reflections !== false && p.reflections,
        environmentMap: s.reflections !== false && p.environmentMap,
        effects: s.effects === false ? 0 : p.effects,
        particles: (s.effects === false ? 0.25 : 1) * p.particles,
        propDensity: p.propDensity * (s.effects === false ? 0.7 : 1),
        textureQuality: s.textureQuality || 'high',
        grade: Math.max(0, Math.min(1.5, Number(s.grade != null ? s.grade : p.grade))),
        bloom: Math.max(0, Math.min(1.5, Number(s.bloom != null ? s.bloom : p.bloom))),
        volumetric: s.volumetric !== false && p.volumetric !== false,
        reflectionScale: Math.max(0.25, Math.min(1, Number(s.reflectionScale != null ? s.reflectionScale : p.reflectionScale)))
      });
    },

    set: function (patch) {
      Object.assign(this.settings, patch || {});
      if (patch && patch.preset) {
        const p = PRESETS[patch.preset];
        if (p) {
          /* Choosing a preset resets the individual toggles to that preset. */
          if (patch.resolutionScale == null) this.settings.resolutionScale = p.resolutionScale;
          if (patch.shadows == null) this.settings.shadows = p.shadows;
          if (patch.reflections == null) this.settings.reflections = p.reflections;
          if (patch.effects == null) this.settings.effects = p.effects > 0;
          if (patch.grade == null) this.settings.grade = p.grade;
          if (patch.bloom == null) this.settings.bloom = p.bloom;
          if (patch.volumetric == null) this.settings.volumetric = p.volumetric;
          if (patch.gradeProfile == null) this.settings.gradeProfile = p.gradeProfile;
          if (patch.gradeTemperature == null) this.settings.gradeTemperature = p.gradeTemperature;
          if (patch.gradeShadows == null) this.settings.gradeShadows = p.gradeShadows;
          if (patch.gradeHighlights == null) this.settings.gradeHighlights = p.gradeHighlights;
          if (patch.gradeSharpen == null) this.settings.gradeSharpen = p.gradeSharpen;
          if (patch.autoOptimize == null) this.settings.autoOptimize = p.autoOptimize;
          if (patch.reflectionScale == null) this.settings.reflectionScale = p.reflectionScale;
        }
      }
      save(this.settings);
      return this.resolve();
    },

    reset: function () {
      this.settings = Object.assign({}, DEFAULT_SETTINGS, { preset: this.detectedTier === 'ultra' ? 'high' : this.detectedTier });
      save(this.settings);
      return this.resolve();
    },

    get: function () { return Object.assign({}, this.settings); },
    getPreset: function (id) { return PRESETS[id] || PRESETS.high; }
  };

  GraphicsSettings.init();
  LD.Scene3D.GraphicsSettings = GraphicsSettings;
})();
