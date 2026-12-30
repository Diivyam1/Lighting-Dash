/* Lighting Dash — Phase 6 immersive vehicle audio director.
 *
 * A dynamic, vehicle-specific Web Audio system built ONLY from synthesis.
 * No external recording is bundled, so nothing claims to be an authentic
 * recording: every engine profile is a *designed approximation*.
 *
 * Features
 *   - Per-powertrain profiles: F1 V6 turbo hybrid, V8 NA / twin-turbo / hybrid,
 *     V12 NA, W16 quad-turbo, flat-six turbo, V6 turbo, inline-4 (NA, turbo,
 *     supercharged, big-bore, superbike), V4 road superbike, V-twin cruiser,
 *     MotoGP V4 / inline-4 / V5 / 800 V4 and quad-motor electric.
 *   - Layers: starter + idle, low, mid, high, redline, acceleration /
 *     deceleration (throttle-driven exhaust noise), gear-shift cut + pop,
 *     engine braking, overrun exhaust pops, shutdown fade.
 *   - Electric drivetrains use motor whine only (never combustion audio).
 *   - Environment: tyre squeal, road noise, wind, gravel / wet / snow surface,
 *     rain, crowd, pit lane, collisions.
 *   - Spatial opponents: distance attenuation, stereo pan, Doppler pitch.
 *   - Interior / exterior filtering, volume mixer, mute, autoplay unlock,
 *     stop and release of race audio on exit.
 *   - Synchronised to live RPM, throttle, gear, speed, slip and braking.
 */
(function () {
  'use strict';

  window.LD = window.LD || {};

  const STORAGE_KEY = 'lightingdash.audio.v1';
  const LS = {
    get: function () {
      try { return JSON.parse((LD.PlayerStorage || localStorage).getItem(STORAGE_KEY) || 'null'); } catch (e) { return null; }
    },
    set: function (v) {
      try { (LD.PlayerStorage || localStorage).setItem(STORAGE_KEY, JSON.stringify(v)); } catch (e) { /* ignore */ }
    }
  };

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function safeNum(v, fallback) {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  }

  /* Designed approximations. firing = firing pulses per engine revolution
   * (cylinders / 2 for a four-stroke). All values are tunable and clearly
   * labelled as synthetic approximations in the UI and docs. */
  const PROFILES = {
    'f1-v6-hybrid-turbo': { label: 'F1 1.6 V6 turbo hybrid', kind: 'ice', cylinders: 6, firing: 3, idleRpm: 4200, redlineRpm: 15000, noise: 0.20, filterLo: 950, filterHi: 5600, growl: 0.55, turbo: 0.6, supercharger: 0, electricWhine: 0.32, pops: 0.12, seamless: true, note: 'Designed approximation of a turbo-hybrid V6.' },
    'v6-turbo-hybrid-f1': { label: '1.6 V6 turbo hybrid (F1-derived)', kind: 'ice', cylinders: 6, firing: 3, idleRpm: 1300, redlineRpm: 11000, noise: 0.17, filterLo: 820, filterHi: 4800, growl: 0.55, turbo: 0.5, supercharger: 0, electricWhine: 0.2, pops: 0.2, note: 'Designed approximation of an F1-derived turbo-hybrid V6.' },
    'v8-naturally-aspirated': { label: 'V8 naturally aspirated', kind: 'ice', cylinders: 8, firing: 4, idleRpm: 800, redlineRpm: 6800, noise: 0.24, filterLo: 560, filterHi: 3800, growl: 0.78, turbo: 0, supercharger: 0, electricWhine: 0, pops: 0.6, note: 'Cross-plane V8 burble approximation.' },
    'v8-twin-turbo': { label: 'V8 twin-turbo', kind: 'ice', cylinders: 8, firing: 4, idleRpm: 900, redlineRpm: 8000, noise: 0.2, filterLo: 620, filterHi: 4200, growl: 0.62, turbo: 0.5, supercharger: 0, electricWhine: 0, pops: 0.42, note: 'Twin-turbo V8 with blow-off whistle approximation.' },
    'v8-twin-turbo-hybrid': { label: 'V8 twin-turbo hybrid', kind: 'ice', cylinders: 8, firing: 4, idleRpm: 950, redlineRpm: 8000, noise: 0.18, filterLo: 640, filterHi: 4300, growl: 0.58, turbo: 0.45, supercharger: 0, electricWhine: 0.18, pops: 0.4, note: 'Hybrid V8 approximation with electric boost whine.' },
    'v12-naturally-aspirated': { label: 'V12 naturally aspirated', kind: 'ice', cylinders: 12, firing: 6, idleRpm: 900, redlineRpm: 8800, noise: 0.2, filterLo: 720, filterHi: 5600, growl: 0.5, turbo: 0, supercharger: 0, electricWhine: 0, pops: 0.32, note: 'High-revving V12 wail approximation.' },
    'w16-quad-turbo': { label: 'W16 quad-turbo', kind: 'ice', cylinders: 16, firing: 8, idleRpm: 700, redlineRpm: 6900, noise: 0.22, filterLo: 480, filterHi: 3300, growl: 0.55, turbo: 0.78, supercharger: 0, electricWhine: 0, pops: 0.25, note: 'Deep W16 with heavy turbo whistle approximation.' },
    'v6-twin-turbo': { label: 'V6 twin-turbo', kind: 'ice', cylinders: 6, firing: 3, idleRpm: 900, redlineRpm: 7200, noise: 0.2, filterLo: 640, filterHi: 3800, growl: 0.56, turbo: 0.48, supercharger: 0, electricWhine: 0, pops: 0.32, note: 'Twin-turbo V6 approximation.' },
    'flat-six-turbo': { label: 'Flat-six twin-turbo', kind: 'ice', cylinders: 6, firing: 3, idleRpm: 900, redlineRpm: 7400, noise: 0.26, filterLo: 560, filterHi: 3600, growl: 0.86, turbo: 0.46, supercharger: 0, electricWhine: 0, pops: 0.38, note: 'Boxer-six rumble approximation.' },
    'inline4-turbo': { label: 'Inline-4 turbo', kind: 'ice', cylinders: 4, firing: 2, idleRpm: 900, redlineRpm: 6800, noise: 0.2, filterLo: 680, filterHi: 3900, growl: 0.46, turbo: 0.52, supercharger: 0, electricWhine: 0, pops: 0.34, note: 'Turbo four with flutter approximation.' },
    'inline4-naturally-aspirated': { label: 'Inline-4 naturally aspirated', kind: 'ice', cylinders: 4, firing: 2, idleRpm: 850, redlineRpm: 7400, noise: 0.18, filterLo: 700, filterHi: 4200, growl: 0.42, turbo: 0, supercharger: 0, electricWhine: 0, pops: 0.26, note: 'Naturally aspirated four approximation.' },
    'inline4-superbike': { label: 'Inline-4 superbike', kind: 'ice', cylinders: 4, firing: 2, idleRpm: 1500, redlineRpm: 14000, noise: 0.18, filterLo: 950, filterHi: 5800, growl: 0.44, turbo: 0, supercharger: 0, electricWhine: 0, pops: 0.24, note: 'High-revving inline-four superbike approximation.' },
    'inline4-supercharged': { label: 'Supercharged inline-4', kind: 'ice', cylinders: 4, firing: 2, idleRpm: 1400, redlineRpm: 14000, noise: 0.22, filterLo: 900, filterHi: 6000, growl: 0.52, turbo: 0, supercharger: 0.62, electricWhine: 0, pops: 0.2, note: 'Supercharged four with straight-cut gear whine approximation.' },
    'inline4-big-bore': { label: 'Big-bore inline-4', kind: 'ice', cylinders: 4, firing: 2, idleRpm: 1150, redlineRpm: 9000, noise: 0.22, filterLo: 600, filterHi: 3600, growl: 0.6, turbo: 0, supercharger: 0, electricWhine: 0, pops: 0.3, note: 'Large-displacement inline-four approximation.' },
    'v4-road-superbike': { label: 'V4 road superbike', kind: 'ice', cylinders: 4, firing: 2, idleRpm: 1600, redlineRpm: 15500, noise: 0.2, filterLo: 880, filterHi: 6000, growl: 0.64, turbo: 0, supercharger: 0, electricWhine: 0, pops: 0.42, note: 'V4 superbike with overrun crackle approximation.' },
    'v2-cruiser': { label: 'V-twin cruiser', kind: 'ice', cylinders: 2, firing: 1, idleRpm: 1000, redlineRpm: 6500, noise: 0.24, filterLo: 380, filterHi: 2400, growl: 0.82, turbo: 0, supercharger: 0, electricWhine: 0, pops: 0.36, note: 'Lumpy V-twin cruiser approximation.' },
    'motogp-v4': { label: 'MotoGP V4 prototype', kind: 'ice', cylinders: 4, firing: 2, idleRpm: 2800, redlineRpm: 18000, noise: 0.18, filterLo: 1150, filterHi: 6800, growl: 0.56, turbo: 0, supercharger: 0, electricWhine: 0, pops: 0.08, seamless: true, note: 'Prototype race V4 approximation (not a road-bike sound).' },
    'motogp-inline4': { label: 'MotoGP inline-4 prototype', kind: 'ice', cylinders: 4, firing: 2, idleRpm: 3000, redlineRpm: 17500, noise: 0.18, filterLo: 1200, filterHi: 7200, growl: 0.5, turbo: 0, supercharger: 0, electricWhine: 0, pops: 0.08, seamless: true, note: 'Prototype race inline-4 approximation.' },
    'motogp-v4-800': { label: 'MotoGP 800 V4 prototype', kind: 'ice', cylinders: 4, firing: 2, idleRpm: 3200, redlineRpm: 17000, noise: 0.18, filterLo: 1250, filterHi: 7000, growl: 0.52, turbo: 0, supercharger: 0, electricWhine: 0, pops: 0.08, seamless: true, note: 'Historic 800 cc prototype approximation.' },
    'motogp-v5': { label: 'MotoGP V5 prototype', kind: 'ice', cylinders: 5, firing: 2.5, idleRpm: 3000, redlineRpm: 16500, noise: 0.18, filterLo: 1100, filterHi: 6600, growl: 0.54, turbo: 0, supercharger: 0, electricWhine: 0, pops: 0.08, seamless: true, note: 'Historic V5 prototype approximation.' },
    'electric-quad-motor': { label: 'Quad-motor electric', kind: 'electric', cylinders: 0, firing: 0, idleRpm: 0, redlineRpm: 16000, noise: 0.0, filterLo: 400, filterHi: 4200, growl: 0, turbo: 0, supercharger: 0, electricWhine: 1.0, pops: 0, seamless: true, note: 'Electric motor whine only. No combustion, exhaust or gear-shift pops.' }
  };

  const DEFAULT_SETTINGS = {
    master: 0.8, engine: 0.8, tyre: 0.7, environment: 0.65, music: 0.3, sfx: 0.9,
    muted: false, musicEnabled: false
  };

  // Warmer low-speed tyre rumble gives way to spray hiss as the tread sheds water.
  // Keep ambient rain separate: a parked car cannot make tyre or wind noise.
  function roadMix(speed,water,rough,slip,brake,cabin) {
    const v=clamp(speed,0,1.2), spray=clamp(water,0,1);
    const rolling=Math.pow(v,1.18);
    const air=cabin?.37:1;
    return {
      road:rolling*(.138+.064*spray+brake*.084),
      cutoff:230+v*(430+720*brake+205*slip),
      wind:v*v*air*.224,
      gust:440+v*(850+slip*210)-(cabin?135:0),
      surface:v*(rough?.31:spray*(.11+.05*slip))*air,
      frequency:rough?420+v*710:1650+v*1820
    };
  }

  class AudioDirector {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.vehicleId = null;
      this.profileId = 'v6-twin-turbo';
      this.profile = PROFILES[this.profileId];
      this.settings = Object.assign({}, DEFAULT_SETTINGS, LS.get() || {});
      this.muted = !!this.settings.muted;

      this.master = null;
      this.buses = {};
      this.graph = null;          /* active race engine + ambience graph */
      this.opponents = new Map(); /* id -> spatial voice */
      this.running = false;
      this.interior = false;
      this.env = { surface: 'asphalt', wetness: 0, rain: 0, crowd: 0, pit: 0 };
      this.lastGear = null;
      this.lastThrottle = 0;
      this.shiftCount = 0;
      this.popCount = 0;
      this._musicTimer = null;
      this._musicStep = 0;
      this._drive = {
        rpmPct: 0, rpm: 900, throttle: 0, braking: 0, load: 0,
        speedPct: 0, slip: 0, boosting: false, gears: 0
      };
    }

    /* ---------- lifecycle ---------- */
    unlock() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(function () {});
        return true;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      try {
        const ctx = new AC();
        this.ctx = ctx;
        this.master = ctx.createGain();
        this.master.gain.value = this.muted ? 0 : this.settings.master;
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -14;
        comp.knee.value = 18;
        comp.ratio.value = 6;
        comp.attack.value = 0.004;
        comp.release.value = 0.18;
        this.master.connect(comp);
        comp.connect(ctx.destination);
        this.limiter = comp;

        ['engine', 'tyre', 'environment', 'music', 'sfx'].forEach((name) => {
          const g = ctx.createGain();
          g.gain.value = this.settings[name];
          g.connect(this.master);
          this.buses[name] = g;
        });

        /* Reusable 2 s white-noise buffer. */
        const len = Math.floor(ctx.sampleRate * 5);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        this._noiseBuffer = buf;
        this._buildNoise = this._makeNoiseBurstBuffer(ctx);

        if (this.settings.musicEnabled) this._startMusic();
        return true;
      } catch (err) {
        this.ctx = null;
        return false;
      }
    }

    _makeNoiseBurstBuffer(ctx) {
      const len = Math.floor(ctx.sampleRate * 0.35);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        const env = Math.pow(1 - i / len, 1.8);
        d[i] = (Math.random() * 2 - 1) * env;
      }
      return buf;
    }

    saveSettings() { LS.set(Object.assign({}, this.settings, { muted: this.muted })); }

    applyVolumes() {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      this.master.gain.setTargetAtTime(this.muted ? 0 : this.settings.master, t, 0.03);
      Object.keys(this.buses).forEach((name) => {
        const v = this.settings[name];
        this.buses[name].gain.setTargetAtTime(typeof v === 'number' ? v : 0.7, t, 0.03);
      });
    }

    setMuted(muted) {
      this.muted = !!muted;
      this.settings.muted = this.muted;
      this.applyVolumes();
      this.saveSettings();
    }

    setVolume(channel, value) {
      if (!(channel in DEFAULT_SETTINGS)) return;
      this.settings[channel] = clamp(Number(value), 0, 1);
      this.applyVolumes();
      this.saveSettings();
    }

    getSettings() {
      return Object.assign({}, this.settings, { muted: this.muted });
    }

    resetSettings() {
      this.settings = Object.assign({}, DEFAULT_SETTINGS);
      this.muted = false;
      this.applyVolumes();
      this.saveSettings();
    }

    setMusicEnabled(on) {
      this.settings.musicEnabled = !!on;
      this.saveSettings();
      if (!this.ctx) return;
      if (on) this._startMusic();
      else this._stopMusic();
    }

    /* ---------- vehicle profile ---------- */
    setVehicle(vehicleIdOrProfile) {
      let id = vehicleIdOrProfile;
      if (id && typeof id === 'object') id = id.id || id.vehicleId;
      if (!id) return;
      const differentVehicle=this.vehicleId!==id;
      this.vehicleId = id;
      let pid = null;
      if (LD.VehicleRegistry && LD.VehicleRegistry.audioProfileFor) pid = LD.VehicleRegistry.audioProfileFor(id);
      else if (PROFILES[id]) pid = id;
      if (!pid || !PROFILES[pid]) pid = this.profileId;
      const changed = differentVehicle || pid !== this.profileId || !this.graph;
      this.profileId = pid;
      this.profile = PROFILES[pid];
      if (changed && this.ctx && this.running) {
        /* Rebuild the engine voice with the new profile without stopping ambience. */
        this._teardownEngineVoice();
        this._buildEngineVoice();
      }
    }

    getProfile() { return { id: this.profileId, profile: this.profile, approximation: true }; }

    /* ---------- engine graph ---------- */
    _osc(type, freq) {
      const ctx = this.ctx;
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = freq;
      return o;
    }

    _makeDistortion(amount) {
      const ctx = this.ctx;
      const ws = ctx.createWaveShaper();
      const n = 256;
      const curve = new Float32Array(n);
      const k = 1 + amount * 3.2;
      for (let i = 0; i < n; i++) {
        const x = (i * 2) / (n - 1) - 1;
        curve[i] = Math.tanh(k * x) / Math.tanh(k);
      }
      ws.curve = curve;
      ws.oversample = '2x';
      return ws;
    }

    _startAmbience() {
      if (!this.ctx || !this.buses) return;
      const ctx = this.ctx;
      const g = { layers: [], sources: [] };
      this.graph = g;

      /* ---------- Engine: three timbre layers + exhaust noise + whine ---------- */
      this._buildEngineVoice();

      /* ---------- Tyre squeal ---------- */
      const tyreSrc = ctx.createBufferSource();
      tyreSrc.buffer = this._noiseBuffer;
      tyreSrc.loop = true;
      const tyreFilter = ctx.createBiquadFilter();
      tyreFilter.type = 'bandpass';
      tyreFilter.frequency.value = 1900;
      tyreFilter.Q.value = 5.5;
      const tyreGain = ctx.createGain();
      tyreGain.gain.value = 0.0001;
      tyreSrc.connect(tyreFilter);
      tyreFilter.connect(tyreGain);
      tyreGain.connect(this.buses.tyre);
      const squealOsc = this._osc('triangle', 1050);
      const squealGain = ctx.createGain();
      squealGain.gain.value = 0.0001;
      squealOsc.connect(squealGain);
      squealGain.connect(this.buses.tyre);
      tyreSrc.start();
      squealOsc.start();
      g.tyre = { filter: tyreFilter, gain: tyreGain, osc: squealOsc, oscGain: squealGain };

      /* ---------- Road noise, wind, surface ---------- */
      const roadSrc = ctx.createBufferSource();
      roadSrc.buffer = this._noiseBuffer;
      roadSrc.loop = true;
      const roadFilter = ctx.createBiquadFilter();
      roadFilter.type = 'lowpass';
      roadFilter.frequency.value = 320;
      const roadGain = ctx.createGain();
      roadGain.gain.value = 0.0001;
      roadSrc.connect(roadFilter);
      roadFilter.connect(roadGain);
      roadGain.connect(this.buses.environment);
      roadSrc.start();

      const windSrc = ctx.createBufferSource();
      windSrc.buffer = this._noiseBuffer;
      windSrc.loop = true;
      windSrc.playbackRate.value = 0.73;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 680;
      windFilter.Q.value = 0.55;
      const windGain = ctx.createGain();
      windGain.gain.value = 0.0001;
      windSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(this.buses.environment);
      windSrc.start();

      const surfaceSrc = ctx.createBufferSource();
      surfaceSrc.buffer = this._noiseBuffer;
      surfaceSrc.loop = true;
      surfaceSrc.playbackRate.value = 1.31;
      const surfaceFilter = ctx.createBiquadFilter();
      surfaceFilter.type = 'bandpass';
      surfaceFilter.frequency.value = 720;
      surfaceFilter.Q.value = 0.9;
      const surfaceGain = ctx.createGain();
      surfaceGain.gain.value = 0.0001;
      surfaceSrc.connect(surfaceFilter);
      surfaceFilter.connect(surfaceGain);
      surfaceGain.connect(this.buses.environment);
      surfaceSrc.start();

      /* ---------- Weather + crowd ---------- */
      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = this._noiseBuffer;
      rainSrc.loop = true;
      rainSrc.playbackRate.value = 1.63;
      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = 'highpass';
      rainFilter.frequency.value = 1700;
      const rainGain = ctx.createGain();
      rainGain.gain.value = 0.0001;
      rainSrc.connect(rainFilter);
      rainFilter.connect(rainGain);
      rainGain.connect(this.buses.environment);
      rainSrc.start();

      const crowdSrc = ctx.createBufferSource();
      crowdSrc.buffer = this._noiseBuffer;
      crowdSrc.loop = true;
      crowdSrc.playbackRate.value = 0.52;
      const crowdFilter = ctx.createBiquadFilter();
      crowdFilter.type = 'bandpass';
      crowdFilter.frequency.value = 760;
      crowdFilter.Q.value = 0.7;
      const crowdGain = ctx.createGain();
      crowdGain.gain.value = 0.0001;
      crowdSrc.connect(crowdFilter);
      crowdFilter.connect(crowdGain);
      crowdGain.connect(this.buses.environment);
      crowdSrc.start();

      g.ambience = {
        roadSrc, roadFilter, roadGain, windSrc, windFilter, windGain,
        surfaceSrc, surfaceFilter, surfaceGain, rainSrc, rainFilter, rainGain,
        crowdSrc, crowdFilter, crowdGain
      };
      g.sources.push(tyreSrc, squealOsc, roadSrc, windSrc, surfaceSrc, rainSrc, crowdSrc);
      this.env = { surface: 'asphalt', wetness: 0, rain: 0, crowd: 0, pit: 0 };
    }

    // Synthesised pressure pulses over a four-stroke cycle. Valve timing is
    // illustrative. The cycle repeats once per two crankshaft revolutions.
    _combustionWave(ctx,p,layer) {
      const machine=LD.Fleet?.models.find(v=>v.id===this.vehicleId);
      const cc=machine?.specs.displacementCc || p.cylinders*420;
      const bore=Math.sqrt(cc/(p.cylinders*420));
      const uneven=/V4|crossplane/i.test(machine?.engineType||'');
      const re=new Float32Array(97), im=new Float32Array(97);
      for(let h=1;h<re.length;h++){
        const order=h/p.cylinders;
        const envelope=Math.exp(-order*(.32+.29*bore)/(layer+1)) /
          (1+Math.pow((order-(1+layer*.65))*.52,2));
        for(let j=0;j<p.cylinders;j++){
          const offset=uneven ? [0,.23,-.12,.09][j%4] : .015*Math.sin(j*2.7);
          const phase=Math.PI*2*order*(j+offset);
          const gain=envelope*(1+.16*Math.cos(j*2.4))/p.cylinders;
          re[h]+=gain*Math.cos(phase);
          im[h]+=gain*Math.sin(phase);
        }
      }
      return ctx.createPeriodicWave(re,im);
    }

    _buildEngineVoice() {
      if (!this.ctx || !this.graph) return;
      const ctx = this.ctx;
      const p = this.profile;
      const t = ctx.currentTime;
      this.running = true;
      this.silenced=false;
      this.lastGear = null;
      this.lastThrottle = 0;

      const voice = { oscillators: [], layers: [], pops: p.pops || 0 };
      this.shiftUntil=0;

      /* Layer timbres: 0 = idle/low, 1 = mid, 2 = high + redline. */
      const layerDefs = [
        { filt: 'lowpass', freq: p.filterLo * 0.55, Q: 0.9, gain: 0.55, oscs: [['sawtooth', 1.0, 0.72], ['square', 0.5, 0.42]] },
        { filt: 'lowpass', freq: p.filterLo * 1.15, Q: 1.5, gain: 0.5, oscs: [['sawtooth', 1.0, 0.6], ['square', 1.5, 0.26], ['triangle', 2.0, 0.2]] },
        { filt: 'bandpass', freq: p.filterHi * 0.6, Q: 1.1, gain: 0.42, oscs: [['sawtooth', 1.0, 0.48], ['sawtooth', 2.0, 0.22]] }
      ];
      if(p.kind!=='electric') layerDefs.forEach((def,index) => {
        const dist=this._makeDistortion(p.growl||.4);
        const pulse=this._combustionWave(ctx,p,index);
        const filter = ctx.createBiquadFilter();
        filter.type = def.filt;
        filter.frequency.value = def.freq;
        filter.Q.value = def.Q;
        const gain = ctx.createGain();
        gain.gain.value = 0.0001;
        filter.connect(dist);
        const oscs = def.oscs.map((o) => {
          const osc = this._osc(o[0], 60 * o[1]);
          if(o===def.oscs[0])osc.setPeriodicWave(pulse);
          const og = ctx.createGain();
          og.gain.value = p.kind === 'electric' ? 0.0001 : o[2] * def.gain;
          osc.connect(og);
          og.connect(filter);
          osc.start(t);
          voice.oscillators.push(osc);
          return { osc, gain: og, harmonic:o[1], pulse:o===def.oscs[0] };
        });
        dist.connect(gain);
        gain.connect(this.buses.engine);
        voice.layers.push({ filter, gain, oscs, baseFreq: def.freq });
      });

      if (p.kind === 'electric') {
        /* Electric drivetrain: pure motor whine; no exhaust, no combustion noise. */
        const whine = this._osc('sine', 420);
        const whine2 = this._osc('triangle', 840);
        const whineGain = ctx.createGain();
        whineGain.gain.value = 0.0001;
        whine.connect(whineGain);
        whine2.connect(whineGain);
        whineGain.connect(this.buses.engine);
        whine.start(t);
        whine2.start(t);
        voice.oscillators.push(whine, whine2);
        voice.electric = { whine, whine2, gain: whineGain };
        voice.noise = null;
        voice.turbo = null;
      } else {
        /* Exhaust / intake noise layer. */
        const noiseSrc = ctx.createBufferSource();
        noiseSrc.buffer = this._noiseBuffer;
        noiseSrc.loop = true;
        const noiseFilter = ctx.createBiquadFilter();
        noiseFilter.type = 'bandpass';
        noiseFilter.frequency.value = 320;
        noiseFilter.Q.value = 0.8;
        const noiseGain = ctx.createGain();
        noiseGain.gain.value = 0.0001;
        noiseSrc.connect(noiseFilter);
        noiseFilter.connect(noiseGain);
        noiseGain.connect(this.buses.engine);
        noiseSrc.start(t);
        voice.oscillators.push(noiseSrc);
        voice.noise = { src: noiseSrc, filter: noiseFilter, gain: noiseGain };

        if (p.turbo > 0) {
          const turboOsc = this._osc('sine', 2200);
          const turboGain = ctx.createGain();
          turboGain.gain.value = 0.0001;
          turboOsc.connect(turboGain);
          turboGain.connect(this.buses.engine);
          turboOsc.start(t);
          voice.oscillators.push(turboOsc);
          voice.turbo = { osc: turboOsc, gain: turboGain, amount: p.turbo };
        }
        if (p.supercharger > 0) {
          const scOsc = this._osc('sawtooth', 900);
          const scFilter = ctx.createBiquadFilter();
          scFilter.type = 'bandpass';
          scFilter.frequency.value = 1600;
          scFilter.Q.value = 2.5;
          const scGain = ctx.createGain();
          scGain.gain.value = 0.0001;
          scOsc.connect(scFilter);
          scFilter.connect(scGain);
          scGain.connect(this.buses.engine);
          scOsc.start(t);
          voice.oscillators.push(scOsc);
          voice.supercharger = { osc: scOsc, filter: scFilter, gain: scGain, amount: p.supercharger };
        }
      }

      this.graph.engine = voice;
      this._playStartup();
    }

    _teardownEngineVoice() {
      if (!this.ctx || !this.graph || !this.graph.engine) return;
      const v = this.graph.engine;
      this.silenceEngine();
      const t = this.ctx.currentTime;
      try {
        v.oscillators.forEach((o) => { if (o.stop) o.stop(t + 0.12); });
      } catch (e) { /* already stopped */ }
      this.graph.engine = null;
    }

    _playStartup() {
      if (!this.ctx) return;
      const ctx = this.ctx;
      const t = ctx.currentTime;
      const p = this.profile;
      if (p.kind === 'electric') {
        this.beep(880, 0.16, 'sine', 0.1);
        this.beep(1320, 0.2, 'sine', 0.07);
        return;
      }
      /* Starter motor: short filtered noise + low crank pulses. */
      const src = ctx.createBufferSource();
      src.buffer = this._buildNoise;
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 180;
      f.Q.value = 1.2;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.2, t + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
      src.connect(f); f.connect(g); g.connect(this.buses.sfx);
      src.start(t);
      const crank = this._osc('sawtooth', 26);
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.0001, t);
      cg.gain.linearRampToValueAtTime(0.12, t + 0.05);
      cg.gain.linearRampToValueAtTime(0.0001, t + 0.55);
      crank.frequency.setValueAtTime(22, t);
      crank.frequency.linearRampToValueAtTime(70, t + 0.55);
      crank.connect(cg); cg.connect(this.buses.sfx);
      crank.start(t); crank.stop(t + 0.6);
    }

    _playShutdown() {
      if (!this.ctx) return;
      const ctx = this.ctx;
      const t = ctx.currentTime;
      if (this.profile.kind !== 'electric') {
        const src = ctx.createBufferSource();
        src.buffer = this._buildNoise;
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.setValueAtTime(420, t);
        f.frequency.exponentialRampToValueAtTime(90, t + 0.5);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.12, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
        src.connect(f); f.connect(g); g.connect(this.buses.sfx);
        src.start(t);
      }
    }

    /* ---------- per-frame synchronisation ---------- */
    /**
     * Rich driving update. All fields optional except rpmPct.
     * state: { rpmPct, rpm, redlineRpm, throttle, braking, gear, speedPct,
     *          slip, load, boosting, overRev, limiterCut }
     */
    updateDrive(state) {
      if (!this.ctx || !this.graph || !this.graph.engine) return;
      this.silenced=false;
      const v = this.graph.engine;
      const p = this.profile;
      const ctx = this.ctx;
      const t = ctx.currentTime;
      state = state || {};

      const rpmPct = clamp(Number(state.rpmPct) || 0, 0, 1.12);
      const throttle = clamp(typeof state.throttle === 'number' ? state.throttle : (state.throttle ? 1 : 0), 0, 1);
      const braking = clamp(Number(state.braking) || 0, 0, 1);
      const speedPct = clamp(typeof state.speedPct === 'number' ? state.speedPct : rpmPct, 0, 1.2);
      const slip = clamp(Number(state.slip) || 0, 0, 1);
      const rpm = state.rpm || (p.idleRpm + rpmPct * (p.redlineRpm - p.idleRpm));
      const gear = (state.gear == null) ? this.lastGear : state.gear;
      this._drive = { rpmPct, rpm, throttle, braking, speedPct, slip, gear, boosting: !!state.boosting, load: Number(state.load) || 0 };

      /* --- Shift detection: short torque cut + pop (not on electric / seamless). --- */
      if (gear != null && this.lastGear != null && gear !== this.lastGear && p.kind !== 'electric') {
        this.shiftCount++;
        const cut = p.seamless ? 0.04 : 0.09;
        this.shiftUntil=t+cut;
        // A short filtered engagement click follows the actual shift edge.
        const click=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();
        click.buffer=this._buildNoise;
        filter.type='bandpass';
        filter.frequency.value=gear>this.lastGear?730:510;
        gain.gain.setValueAtTime(p.seamless?.045:.105,t);
        gain.gain.exponentialRampToValueAtTime(.0001,t+.07);
        click.connect(filter);filter.connect(gain);gain.connect(this.buses.engine);
        click.start(t);click.stop(t+.08);
        this._pop(p.pops * (p.seamless ? 0.35 : 0.7) * (0.5 + throttle * 0.5), false);
      }
      /* --- Overrun: throttle lifted at high rpm → exhaust crackle. --- */
      if (this.lastThrottle > 0.45 && throttle < 0.08 && rpmPct > 0.52 && p.kind !== 'electric') {
        this._pop(p.pops, true);
      }
      this.lastThrottle=throttle;
      this.lastGear = gear;

      /* --- Fundamental frequency --- */
      const firing = p.kind === 'electric' ? 0 : Math.max(0.4, p.firing);
      let fundamental = p.kind === 'electric' ? (140 + speedPct * 1500) : Math.max(18, (rpm / 60) * firing);


      /* Layer crossfade weights from rpm fraction. */
      const wLow = clamp(1 - Math.max(0, rpmPct - 0.08) * 3.2, 0, 1);
      const wMid = clamp(1 - Math.abs(rpmPct - 0.48) * 2.3, 0.08, 1);
      const wHigh = clamp((rpmPct - 0.5) * 2.3, 0, 1);
      const wRed = clamp((rpmPct - 0.88) * 7, 0, 1);
      const weights = [wLow, wMid, wHigh + wRed * 0.55];
      const interiorMul = this.interior ? 0.62 : 1;
      const loadFactor = 0.72 + throttle * 0.28 - braking * 0.12;

      if (p.kind === 'electric') {
        /* Electric: motor whine rises with speed/gear, tiny inverter hum. No pops. */
        const g = v.electric;
        const f = 110 + rpm * .15 + (state.boosting ? 320 : 0);
        g.whine.frequency.setTargetAtTime(f, t, 0.05);
        g.whine2.frequency.setTargetAtTime(f * 1.5, t, 0.05);
        g.gain.gain.setTargetAtTime((0.055 + speedPct * 0.11 + throttle * 0.03) * interiorMul, t, 0.06);
        v.layers.forEach((l) => l.gain.gain.setTargetAtTime(0.0001, t, 0.05));
        if (v.noise) v.noise.gain.gain.setTargetAtTime(0.0001, t, 0.05);
      } else {
        v.layers.forEach((layer, i) => {
          const w = weights[i]*(t<this.shiftUntil?.16:1);
          const target = i === 0
            ? 0.12 * w * loadFactor
            : (i === 1 ? 0.26 * w * loadFactor : 0.24 * w * (0.65 + throttle * 0.55));
          layer.gain.gain.setTargetAtTime(Math.max(0.0001, target * interiorMul), t, 0.045);
          layer.oscs.forEach((o, oi) => {
            const hz=o.pulse ? rpm/120 : fundamental*o.harmonic;
            o.osc.frequency.setTargetAtTime(clamp(hz,4,9000),t,.023);
          });
          const lo = p.filterLo || 600, hi = p.filterHi || 4200;
          const cutoff = clamp((lo + (hi - lo) * rpmPct) * (i === 2 ? 0.85 : 1) * (0.82 + throttle * 0.36) * (this.interior ? 0.6 : 1), 90, 9500);
          layer.filter.frequency.setTargetAtTime(cutoff, t, 0.05);
          if (layer.filter.type === 'bandpass') layer.filter.Q.value = 0.9 + rpmPct * 1.2;
        });
        if (v.noise) {
          const nAmt = p.noise || 0.2;
          v.noise.gain.gain.setTargetAtTime((0.012 + throttle * 0.075 * nAmt * 3.2 + rpmPct * 0.02) * interiorMul, t, 0.05);
          v.noise.filter.frequency.setTargetAtTime(clamp(260 + rpmPct * 1350 + throttle * 520, 150, 4200), t, 0.06);
        }
        if (v.turbo) {
          const boost = state.boostPressure ?? throttle * clamp((rpmPct - 0.18) * 2.2, 0, 1);
          v.turbo.gain.gain.setTargetAtTime(Math.max(0.0001, boost * 0.03 * v.turbo.amount * interiorMul), t, 0.08);
          v.turbo.osc.frequency.setTargetAtTime(1500 + rpmPct * 4200 + boost * 900, t, 0.08);
        }
        if (v.supercharger) {
          const boost = throttle * clamp(rpmPct * 1.6, 0, 1);
          v.supercharger.gain.gain.setTargetAtTime(Math.max(0.0001, boost * 0.035 * v.supercharger.amount * interiorMul), t, 0.08);
          v.supercharger.osc.frequency.setTargetAtTime(650 + rpmPct * 2600, t, 0.08);
          v.supercharger.filter.frequency.setTargetAtTime(1100 + rpmPct * 2400, t, 0.08);
        }
      }

      this._updateAmbience(rpmPct, throttle, braking, speedPct, slip, state);
    }

    _updateAmbience(rpmPct, throttle, braking, speedPct, slip, state) {
      const graph = this.graph;
      const g = graph && graph.ambience;
      if (!g) return;
      const tyre = graph.tyre;
      const t = this.ctx.currentTime;
      const env = this.env;

      /* Tyre squeal: slip (0..1) + a little under hard braking. */
      const squeal = clamp(slip,0,1)*Math.min(1,speedPct*16);
      this.squealLevel = squeal;
      if (tyre) {
        tyre.gain.gain.setTargetAtTime(Math.max(0.0001, squeal * 0.16), t, 0.06);
        tyre.oscGain.gain.setTargetAtTime(Math.max(0.0001, squeal * 0.03), t, 0.06);
        tyre.filter.frequency.setTargetAtTime(1500 + squeal * 1100, t, 0.08);
        tyre.osc.frequency.setTargetAtTime(900 + squeal * 520, t, 0.08);
      }

      const surface = state.surface || env.surface || 'asphalt';
      const wet = (surface === 'wet' || env.wetness > 0.5);
      const rough = (surface === 'curb' || surface === 'gravel' || surface === 'grass' || surface === 'snow');

      const mix=roadMix(speedPct,wet?Math.max(.55,env.wetness||0):env.wetness||0,rough,slip,braking,this.interior);
      g.roadGain.gain.setTargetAtTime(Math.max(.0001,mix.road),t,.1);
      g.roadFilter.frequency.setTargetAtTime(mix.cutoff,t,.12);
      g.windGain.gain.setTargetAtTime(Math.max(.0001,mix.wind),t,.12);
      g.windFilter.frequency.setTargetAtTime(mix.gust,t,.15);
      g.surfaceGain.gain.setTargetAtTime(Math.max(.0001,mix.surface),t,.08);
      g.surfaceFilter.frequency.setTargetAtTime(mix.frequency,t,.1);
      g.surfaceFilter.Q.setTargetAtTime(rough?.8:1.75,t,.12);

      /* Weather + crowd. */
      const rainTarget = env.rain ? (0.09 + env.rain * 0.12) : (wet ? 0.02 : 0.0001);
      g.rainGain.gain.setTargetAtTime(Math.max(0.0001, rainTarget), t, 0.3);
      const crowdTarget = (env.crowd || 0) * 0.09 + (env.pit || 0) * 0.055;
      g.crowdGain.gain.setTargetAtTime(Math.max(0.0001, crowdTarget), t, 0.4);
      g.crowdFilter.frequency.setTargetAtTime(560 + Math.sin(t * 0.6) * 140 + (env.pit || 0) * 320, t, 0.4);
    }

    setEnvironment(env) {
      this._envLocked = true;
      this.env = Object.assign({}, this.env, env || {});
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(function () {});
    }

    setInterior(interior) {
      this.interior = !!interior;
    }

    _pop(strength, overrun) {
      if (!this.ctx || !strength || this.profile.kind === 'electric') return;
      const ctx = this.ctx;
      const t = ctx.currentTime + 0.01;
      const count = overrun ? 2 + Math.floor(Math.random() * 2) : 1;
      this.popCount++;
      for (let i = 0; i < count; i++) {
        const at = t + i * (0.075 + Math.random() * 0.05);
        const src = ctx.createBufferSource();
        src.buffer = this._buildNoise;
        const f = ctx.createBiquadFilter();
        f.type = 'bandpass';
        f.frequency.setValueAtTime(240 + Math.random() * 220, at);
        f.Q.value = 1.6;
        const g = ctx.createGain();
        const vol = clamp(strength * (overrun ? 0.28 : 0.2) * (0.6 + Math.random() * 0.5), 0.01, 0.32);
        g.gain.setValueAtTime(vol, at);
        g.gain.exponentialRampToValueAtTime(0.0001, at + 0.11);
        src.connect(f); f.connect(g); g.connect(this.buses.engine);
        src.start(at); src.stop(at + 0.14);
      }
    }

    /* ---------- spatial opponents (3D simulator) ---------- */
    /**
     * list: [{ id, x, z, yaw, speed (m/s), profileId, throttle }]
     * listener: { x, z, yaw, speed, interior }
     */
    _releaseOpponent(voice) {
      const t=this.ctx.currentTime;
      voice.gain.gain.setTargetAtTime(.0001,t,.018);
      voice.osc.onended=()=>{voice.gain.disconnect();voice.pan?.disconnect();};
      voice.osc.stop(t+.1);
      voice.osc2.stop(t+.1);
    }

    updateOpponents(list, listener) {
      if (!this.ctx || !this.buses || !listener) return;
      const ctx = this.ctx;
      const t = ctx.currentTime;
      const seen = new Set();
      const c = 343; /* speed of sound, m/s */

      (list || []).slice(0, 5).forEach((op) => {
        if (!op || op.id == null) return;
        const dx = (op.x || 0) - (listener.x || 0);
        const dz = (op.z || 0) - (listener.z || 0);
        const dy=(op.y||0)-(listener.y||0);
        const dist = Math.hypot(dx,dy,dz);
        if (dist > (this.opponents.has(op.id)?135:120)) return;
        seen.add(op.id);
        let voice = this.opponents.get(op.id);
        const pid = op.profileId && PROFILES[op.profileId] ? op.profileId : 'v8-naturally-aspirated';
        if (voice && voice.pid!==pid) {
          this._releaseOpponent(voice);
          voice=null;
        }
        if (!voice) {
          const prof = PROFILES[pid];
          const osc = this._osc(prof.kind==='electric'?'sine':'sawtooth',70);
          const osc2 = this._osc(prof.kind==='electric'?'triangle':'square',35);
          const filter = ctx.createBiquadFilter();
          filter.type = 'lowpass';
          filter.frequency.value = prof.filterLo * 1.4;
          const gain = ctx.createGain();
          gain.gain.value = 0.0001;
          const pan = ctx.createPanner ? ctx.createPanner() : ctx.createStereoPanner?.();
          if(pan?.positionX){
            pan.panningModel='HRTF';
            pan.rolloffFactor=0; // explicit attenuation below
          }
          osc.connect(filter); osc2.connect(filter); filter.connect(gain);
          if (pan) { gain.connect(pan); pan.connect(this.buses.engine); } else { gain.connect(this.buses.engine); }
          osc.start(); osc2.start();
          voice = { osc, osc2, filter, gain, pan, pid, profile: prof, prevDist: dist, created: t };
          this.opponents.set(op.id, voice);
        }
        /* Doppler: radial velocity (positive = moving away). */
        const radial=((op.velocity?.x||0)-(listener.velocity?.x||0))*dx/Math.max(1,dist)
          +((op.velocity?.z||0)-(listener.velocity?.z||0))*dz/Math.max(1,dist);
        const doppler = clamp(c / (c + radial), 0.72, 1.38);

        /* Bearing relative to listener heading. */
        const rel = Math.atan2(dx, dz) - (listener.yaw || 0);
        const pan = clamp(Math.sin(rel) * -1, -1, 1);
        if (voice.pan?.positionX) {
          voice.pan.positionX.setTargetAtTime(pan*Math.hypot(dx,dz),t,.04);
          voice.pan.positionY.setTargetAtTime(dy,t,.04);
          voice.pan.positionZ.setTargetAtTime(-Math.cos(rel)*Math.hypot(dx,dz),t,.04);
        } else voice.pan?.pan.setTargetAtTime(pan,t,.04);

        const prof = voice.profile;
        const speedPct = clamp((op.speed || 0) / 95, 0, 1.1);
        const rpm=op.rpm??prof.idleRpm;
        const base=prof.kind==='electric'?110+rpm*.15:rpm*prof.firing/60;
        const f = clamp(base * doppler, 22, 2200);
        voice.osc.frequency.setTargetAtTime(f, t, 0.06);
        voice.osc2.frequency.setTargetAtTime(f * 0.5, t, 0.06);
        const atten = 1 / (1 + Math.pow(dist / 13, 1.7));
        const interiorCut = listener.interior ? 0.55 : 1;
        voice.gain.gain.setTargetAtTime(Math.max(0.0001, (.017+.048*(op.throttle??.5)) * atten * interiorCut), t, 0.07);
        voice.filter.frequency.setTargetAtTime(clamp((prof.filterLo + speedPct * prof.filterHi) * (listener.interior ? 0.55 : 1), 120, 6000), t, 0.1);
      });

      /* Release voices that left the field. */
      this.opponents.forEach((voice, id) => {
        if (!seen.has(id)) {
          this._releaseOpponent(voice);
          this.opponents.delete(id);
        }
      });
    }

    /* ---------- simple sound effects ---------- */
    beep(freq, dur, type, vol) {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      osc.type = type || 'square';
      osc.frequency.value = freq || 440;
      const g = this.ctx.createGain();
      const v = vol == null ? 0.14 : vol;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v), t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + (dur || 0.14));
      osc.connect(g);
      g.connect(this.buses.sfx || this.master);
      osc.start(t);
      osc.stop(t + (dur || 0.14) + 0.05);
    }

    crash() { this.triggerCollision(1); }

    /** intensity 0..1 */
    triggerCollision(intensity) {
      if (!this.ctx) return;
      const ctx = this.ctx;
      const t = ctx.currentTime;
      const amt = clamp(Number(intensity) || 1, 0.1, 1);
      const src = ctx.createBufferSource();
      src.buffer = this._buildNoise;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1300 + amt * 900, t);
      filter.frequency.exponentialRampToValueAtTime(140, t + 0.28);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.34 * amt, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
      const thump = ctx.createOscillator();
      thump.type = 'sine';
      thump.frequency.setValueAtTime(90, t);
      thump.frequency.exponentialRampToValueAtTime(38, t + 0.22);
      const tg = ctx.createGain();
      tg.gain.setValueAtTime(0.22 * amt, t);
      tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
      src.connect(filter); filter.connect(g); g.connect(this.buses.sfx || this.master);
      thump.connect(tg); tg.connect(this.buses.sfx || this.master);
      src.start(t);
      thump.start(t); thump.stop(t + 0.3);
    }

    boost() {
      if (!this.ctx) return;
      const ctx = this.ctx;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(160, t);
      osc.frequency.exponentialRampToValueAtTime(760, t + 0.45);
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(400, t);
      filter.frequency.exponentialRampToValueAtTime(1800, t + 0.45);
      filter.Q.value = 1.2;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.16, t + 0.06);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      osc.connect(filter); filter.connect(g); g.connect(this.buses.sfx || this.master);
      osc.start(t); osc.stop(t + 0.55);
    }

    jingle() {
      if (!this.ctx) return;
      const notes = [523, 659, 784, 1047, 1319];
      notes.forEach((f, i) => {
        setTimeout(() => this.beep(f, 0.22, 'triangle', 0.16), i * 110);
      });
    }

    /** Short synthetic crowd cheer used for overtakes and lap milestones. */
    cheer(amount) {
      if (!this.ctx || !this._noiseBuffer) return;
      const ctx = this.ctx;
      const t = ctx.currentTime;
      const amt = clamp(safeNum(amount, 1), 0, 1.5);
      const src = ctx.createBufferSource();
      src.buffer = this._noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(480 + Math.random() * 320, t);
      filter.frequency.exponentialRampToValueAtTime(1700 + Math.random() * 500, t + 0.45);
      filter.Q.value = 0.75;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.2 * amt, t + 0.08);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.95);
      src.connect(filter);
      filter.connect(g);
      g.connect(this.buses.environment || this.master);
      src.start(t);
      src.stop(t + 1.05);
    }

    /* ---------- music (optional generated pad loop) ---------- */
    _startMusic() {
      if (!this.ctx || this._musicTimer) return;
      const chords = [
        [220, 277.18, 329.63], [196, 246.94, 293.66],
        [174.61, 220, 261.63], [164.81, 207.65, 246.94]
      ];
      const step = () => {
        if (!this.ctx || !this.buses || !this.settings.musicEnabled) return;
        const ctx = this.ctx;
        const t = ctx.currentTime;
        const chord = chords[this._musicStep % chords.length];
        this._musicStep++;
        chord.forEach((f, i) => {
          const osc = ctx.createOscillator();
          osc.type = i === 0 ? 'triangle' : 'sine';
          osc.frequency.value = f;
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(0.05 / (i + 1), t + 0.4);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
          osc.connect(g);
          g.connect(this.buses.music);
          osc.start(t);
          osc.stop(t + 2.5);
        });
      };
      step();
      this._musicTimer = setInterval(step, 2400);
    }

    _stopMusic() {
      if (this._musicTimer) {
        clearInterval(this._musicTimer);
        this._musicTimer = null;
      }
    }

    /* ---------- compatibility with the classic 2D game ---------- */
    setEngine(rpmPct, throttle, offroad, boosting) {
      if (!this.ctx) return;
      if (this._richMode) return; /* 3D bridge drives the richer updateDrive() path */
      if (!this.running) this.startRace();
      this.updateDrive({
        rpmPct: typeof rpmPct === 'number' ? rpmPct : 0,
        throttle: throttle ? 1 : 0,
        boosting: !!boosting,
        speedPct: typeof rpmPct === 'number' ? rpmPct : 0,
        slip: rpmPct > 0.72 && throttle ? Math.max(0, (rpmPct - 0.72) * 0.8) : 0
      });
      if (this._envLocked) this.env.surface = offroad ? 'grass' : 'asphalt';
      else this.setEnvironment({ surface: offroad ? 'grass' : 'asphalt', wetness: 0, rain: 0, crowd: 0.3, pit: 0 });
    }

    startRace() {
      this.unlock();
      if (!this.ctx) return;
      if (this.running) return;
      this._startAmbience();
    }

    silenceEngine() {
      if (!this.ctx || this.silenced) return;
      this.silenced=true;
      for(const voice of this.opponents.values())
        voice.gain.gain.setTargetAtTime(.0001,this.ctx.currentTime,.025);
      for(const name of ['turbo','supercharger'])
        this.graph?.engine?.[name]?.gain.gain.setTargetAtTime(.0001,this.ctx.currentTime,.025);
      const t = this.ctx.currentTime;
      if (this.graph && this.graph.engine) {
        this.graph.engine.layers.forEach((l) => l.gain.gain.setTargetAtTime(0.0001, t, 0.05));
        if (this.graph.engine.noise) this.graph.engine.noise.gain.gain.setTargetAtTime(0.0001, t, 0.05);
        if (this.graph.engine.electric) this.graph.engine.electric.gain.gain.setTargetAtTime(0.0001, t, 0.05);
      }
      if (this.graph && this.graph.tyre) {
        this.graph.tyre.gain.gain.setTargetAtTime(0.0001, t, 0.04);
        this.graph.tyre.oscGain.gain.setTargetAtTime(0.0001, t, 0.04);
      }
      if (this.graph && this.graph.ambience) {
        const a = this.graph.ambience;
        a.roadGain.gain.setTargetAtTime(0.0001, t, 0.05);
        a.windGain.gain.setTargetAtTime(0.0001, t, 0.05);
        a.surfaceGain.gain.setTargetAtTime(0.0001, t, 0.05);
        a.rainGain.gain.setTargetAtTime(0.0001, t, 0.05);
        a.crowdGain.gain.setTargetAtTime(0.0001, t, 0.05);
      }
    }

    /* Stop and release every race audio source (leaving the race). */
    stopRace() {
      this._richMode = false;
      this._envLocked = false;
      if (!this.ctx || !this.graph) return;
      this._playShutdown();
      this.running = false;
      this.silenceEngine();
      const t = this.ctx.currentTime;
      const g = this.graph;
      this.graph=null;
      this.shiftCount=0;
      this.lastGear=null;
      this.opponents.forEach(voice=>this._releaseOpponent(voice));
      this.opponents.clear();
      const stopAll = () => {
        try {
          g.sources.forEach((s) => { if (s.stop) s.stop(); if (s.disconnect) s.disconnect(); });
          if (g.engine) g.engine.oscillators.forEach((o) => { if (o.stop) o.stop(); if (o.disconnect) o.disconnect(); });
        } catch (e) { /* ignore */ }

      };
      /* Let the short shutdown tail play, then release nodes. */
      setTimeout(stopAll, 520);
    }

    dispose() {
      this._stopMusic();
      this.stopRace();
      const ctx = this.ctx;
      this.ctx = null;
      this.master = null;
      this.buses = {};
      if (ctx && ctx.close) { try { ctx.close(); } catch (e) { /* ignore */ } }
    }

    /* ---------- diagnostics for tests / settings UI ---------- */
    describe() {
      const p = this.profile;
      return {
        profileId: this.profileId,
        label: p.label,
        approximation: true,
        kind: p.kind,
        vehicleId: this.vehicleId,
        layers: ['idle/low', 'mid', 'high/redline'],
        supports: {
          startup: true, idle: true, low: true, mid: true, high: true, redline: true,
          acceleration: true, deceleration: true, gearShifts: true, engineBraking: true,
          exhaustEvents: p.pops > 0, shutdown: true,
          electricOnly: p.kind === 'electric'
        }
      };
    }

    getDebugState() {
      return {
        unlocked: !!this.ctx,
        ctxState: this.ctx ? this.ctx.state : 'none',
        running: this.running,
        hasGraph: !!this.graph,
        profileId: this.profileId,
        vehicleId: this.vehicleId,
        interior: this.interior,
        shiftCount: this.shiftCount,
        popCount: this.popCount,
        opponents: this.opponents.size,
        env: Object.assign({}, this.env),
        settings: this.getSettings(),
        drive: Object.assign({}, this._drive),
        squeal: this.squealLevel || 0
      };
    }
  }

  const Stream = {
    roadMix,
    PROFILES: PROFILES,
    AudioDirector: AudioDirector,
    DEFAULT_SETTINGS: DEFAULT_SETTINGS
  };
  AudioDirector.PROFILES = PROFILES;
  AudioDirector.DEFAULT_SETTINGS = DEFAULT_SETTINGS;
  LD.AudioStream = Stream;
  LD.AudioDirector = AudioDirector;

  /* Single shared director used by both the classic 2D game and 3D simulator. */
  let singleton = null;
  LD.getAudio = function () {
    if (!singleton) singleton = new AudioDirector();
    return singleton;
  };
})();
