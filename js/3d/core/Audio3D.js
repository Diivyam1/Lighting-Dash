export class Audio3D {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.engine = null;
    this.engineGain = null;
    this.filter = null;
    this.oscillator = null;
    this.ready = false;
    this.enabled = true;
  }

  async unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') await this.ctx.resume().catch(() => {});
      return this.ctx.state === 'running';
    }
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return false;
    try {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0;
      this.master.connect(this.ctx.destination);

      this.oscillator = this.ctx.createOscillator();
      this.oscillator.type = 'sawtooth';
      this.oscillator.frequency.value = 55;

      this.filter = this.ctx.createBiquadFilter();
      this.filter.type = 'lowpass';
      this.filter.frequency.value = 420;
      this.filter.Q.value = 4;

      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;

      this.oscillator.connect(this.filter);
      this.filter.connect(this.engineGain);
      this.engineGain.connect(this.master);
      this.oscillator.start();
      this.ready = true;
      this.master.gain.setTargetAtTime(this.enabled ? 0.35 : 0, this.ctx.currentTime, 0.05);
      return true;
    } catch (error) {
      console.warn('Web Audio unavailable.', error);
      this.ready = false;
      return false;
    }
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    if (!this.ready || !this.master) return;
    this.master.gain.setTargetAtTime(this.enabled ? 0.35 : 0, this.ctx.currentTime, 0.05);
  }

  update(speedKmh, active) {
    if (!this.ready || !this.engineGain) return;
    const now = this.ctx.currentTime;
    const amount = Math.min(1, Math.max(0, speedKmh / 140));
    const targetGain = this.enabled && active ? 0.035 + amount * 0.12 : 0;
    this.engineGain.gain.setTargetAtTime(targetGain, now, 0.08);
    this.oscillator.frequency.setTargetAtTime(45 + amount * 95, now, 0.12);
    this.filter.frequency.setTargetAtTime(320 + amount * 1900, now, 0.12);
  }

  click() {
    if (!this.ready || !this.enabled) return;
    const now = this.ctx.currentTime;
    const oscillator = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    oscillator.type = 'square';
    oscillator.frequency.setValueAtTime(620, now);
    oscillator.frequency.exponentialRampToValueAtTime(240, now + 0.08);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    oscillator.connect(gain);
    gain.connect(this.master);
    oscillator.start(now);
    oscillator.stop(now + 0.1);
  }

  async dispose() {
    if (this.oscillator) {
      try { this.oscillator.stop(); } catch (error) { /* already stopped */ }
    }
    if (this.ctx && this.ctx.state !== 'closed') await this.ctx.close().catch(() => {});
    this.ctx = null;
    this.ready = false;
  }
}