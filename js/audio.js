/* Lighting Dash — sound made with the Web Audio API. No audio files needed. */
(function () {
  'use strict';

  LD.Audio = class {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.engine = null;
      this.noise = null;
      this.muted = false;
    }

    /* Must be called from a user gesture (click or key press). */
    unlock() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume();
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        const ctx = new AC();
        this.ctx = ctx;

        this.master = ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.8;
        this.master.connect(ctx.destination);

        /* Engine: two oscillators through a low-pass filter. */
        const o1 = ctx.createOscillator();
        o1.type = 'sawtooth';
        o1.frequency.value = 55;
        const o2 = ctx.createOscillator();
        o2.type = 'square';
        o2.frequency.value = 27;
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 600;
        filter.Q.value = 2;
        const gain = ctx.createGain();
        gain.gain.value = 0;
        o1.connect(filter);
        o2.connect(filter);
        filter.connect(gain);
        gain.connect(this.master);
        o1.start();
        o2.start();
        this.engine = { o1, o2, filter, gain };

        /* Loop of white noise for off-road rumble and crashes. */
        const len = ctx.sampleRate * 1.5;
        const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.loop = true;
        const noiseFilter = ctx.createBiquadFilter();
        noiseFilter.type = 'bandpass';
        noiseFilter.frequency.value = 500;
        noiseFilter.Q.value = 0.8;
        const noiseGain = ctx.createGain();
        noiseGain.gain.value = 0;
        src.connect(noiseFilter);
        noiseFilter.connect(noiseGain);
        noiseGain.connect(this.master);
        src.start();
        this.noise = { src, filter: noiseFilter, gain: noiseGain };
      } catch (err) {
        this.ctx = null;
      }
    }

    setMuted(muted) {
      this.muted = !!muted;
      if (this.master) this.master.gain.value = this.muted ? 0 : 0.8;
    }

    /* Called every frame while driving. */
    setEngine(speedPct, throttle, offroad, boosting) {
      if (!this.ctx || !this.engine) return;
      const p = Math.max(0, Math.min(1, speedPct || 0));
      const t = this.ctx.currentTime;
      const base = 48 + p * 150 + (boosting ? 26 : 0);
      this.engine.o1.frequency.setTargetAtTime(base, t, 0.05);
      this.engine.o2.frequency.setTargetAtTime(base * 0.5, t, 0.05);
      this.engine.filter.frequency.setTargetAtTime(480 + p * 1900 + (throttle ? 300 : 0), t, 0.08);
      this.engine.gain.gain.setTargetAtTime(0.022 + p * 0.055 + (throttle ? 0.012 : 0), t, 0.08);
      if (this.noise) {
        const target = offroad ? 0.03 + p * 0.07 : 0.0001;
        this.noise.gain.gain.setTargetAtTime(target, t, 0.06);
        this.noise.filter.frequency.setTargetAtTime(offroad ? 340 + p * 500 : 500, t, 0.08);
      }
    }

    silenceEngine() {
      if (!this.ctx || !this.engine) return;
      const t = this.ctx.currentTime;
      this.engine.gain.gain.setTargetAtTime(0.0001, t, 0.05);
      if (this.noise) this.noise.gain.gain.setTargetAtTime(0.0001, t, 0.05);
    }

    beep(freq, dur, type, vol) {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      osc.type = type || 'square';
      osc.frequency.value = freq || 440;
      const g = this.ctx.createGain();
      const v = vol == null ? 0.14 : vol;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(v, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + (dur || 0.14));
      osc.connect(g);
      g.connect(this.master);
      osc.start(t);
      osc.stop(t + (dur || 0.14) + 0.05);
    }

    crash() {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      const len = Math.floor(this.ctx.sampleRate * 0.25);
      const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1400, t);
      filter.frequency.exponentialRampToValueAtTime(180, t + 0.22);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.32, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
      src.connect(filter);
      filter.connect(g);
      g.connect(this.master);
      src.start(t);
    }

    boost() {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(160, t);
      osc.frequency.exponentialRampToValueAtTime(760, t + 0.45);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(400, t);
      filter.frequency.exponentialRampToValueAtTime(1800, t + 0.45);
      filter.Q.value = 1.2;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.16, t + 0.06);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.master);
      osc.start(t);
      osc.stop(t + 0.55);
    }

    jingle() {
      if (!this.ctx) return;
      const notes = [523, 659, 784, 1047, 1319];
      notes.forEach((f, i) => {
        setTimeout(() => this.beep(f, 0.22, 'triangle', 0.16), i * 110);
      });
    }
  };
})();
