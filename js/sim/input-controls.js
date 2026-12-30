/* Lighting Dash 3D — progressive analog input, Gamepad API, assists and control remapping. */
(function () {
  'use strict';

  window.LD = window.LD || {};
  LD.Sim = LD.Sim || {};

  const C = LD.Sim.CONSTANTS;
  const STORAGE_KEY = 'lightingdash.controls.v1';

  const DEFAULT_BINDINGS = {
    throttle: ['KeyW', 'ArrowUp'],
    brake: ['KeyS', 'ArrowDown'],
    steerLeft: ['KeyA', 'ArrowLeft'],
    steerRight: ['KeyD', 'ArrowRight'],
    handbrake: ['Space'],
    shiftUp: ['KeyE', 'BracketRight'],
    shiftDown: ['KeyQ', 'BracketLeft'],
    clutch: ['KeyC'],
    nitro: ['ShiftLeft', 'ShiftRight'],
    drs: ['KeyR'],
    ersMode: ['KeyF'],
    camera: ['KeyV'],
    repair: ['KeyH'],
    pause: ['KeyP', 'Escape'],
    line: ['KeyL'],
    mute: ['KeyM']
  };

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function applyDeadzone(value, dz, gamma) {
    const abs = Math.abs(value);
    if (abs <= dz) return 0;
    const norm = (abs - dz) / Math.max(0.01, 1 - dz);
    return Math.sign(value) * Math.pow(norm, gamma);
  }

  class InputControls {
    constructor() {
      this.down = new Set();
      this.justPressed = new Set();
      this.touch = { throttle: 0, brake: 0, steerLeft: 0, steerRight: 0, handbrake: 0, nitro: 0 };
      this._touchPulse = { shiftUp: false, shiftDown: false };
      this.isTouchDevice = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || ('ontouchstart' in window);

      /* Smoothed progressive analog states for keyboard drivers */
      this.throttleVal = 0;
      this.brakeVal = 0;
      this.steerVal = 0;

      /* User-configurable settings persisted in localStorage */
      this.settings = {
        bindings: JSON.parse(JSON.stringify(DEFAULT_BINDINGS)),
        steerSensitivity: 1.0,
        stability: 0.75,
        steerDeadzone: 0.06,
        steerGamma: 1.25,
        throttleRamp: 6.0,
        brakeRamp: 7.5,
        manualTransmission: false,
        absEnabled: true,
        tcEnabled: true,
        ruleset: C.RULESET.SIMULATOR,
        lineMode: 'full',
        hudScale: 1.0,
        unit: 'kmh',
        cameraMode: C.CAMERA_MODE.CHASE,
        ersMode: C.ERS_MODE.BALANCED
      };
      this.listeningAction = null;
      this.onRebind = null;
      this.onAction = null;

      this.loadSettings();
      this._bindEvents();
      this._bindTouchPad();
    }

    /* On-screen buttons used by the 3D simulator touch pad (data-sim-key). */
    _bindTouchPad() {
      const buttons = document.querySelectorAll('[data-sim-key]');
      buttons.forEach((btn) => {
        const key = btn.getAttribute('data-sim-key');
        const press = (on) => (ev) => {
          ev.preventDefault();
          btn.classList.toggle('active', on);
          if (key === 'shiftUp' || key === 'shiftDown') {
            if (on) this._touchPulse[key] = true;
          } else if (key in this.touch) {
            this.touch[key] = on ? 1 : 0;
          }
          const touchRoot = document.getElementById('sim-touch');
          if (on && touchRoot) {
            const ak = btn.getAttribute('data-sim-key');
            if (ak === 'throttle' || ak === 'brake' || ak === 'nitro') {
              /* first touch unlocks audio on mobile browsers */
              if (this.onTouch) this.onTouch();
            }
          }
        };
        btn.addEventListener('pointerdown', press(true));
        btn.addEventListener('pointerup', press(false));
        btn.addEventListener('pointercancel', press(false));
        btn.addEventListener('pointerleave', press(false));
        btn.addEventListener('contextmenu', (e) => e.preventDefault());
      });
    }

    release() {
      this.down.clear();
      this.justPressed.clear();
      this.clearTouch();
      this.throttleVal = this.brakeVal = this.steerVal = 0;
      this.padUp = this.padDown = false;
      this.padArmed = false;
    }

    clearTouch() {
      Object.keys(this.touch).forEach((k) => { this.touch[k] = 0; });
      this._touchPulse.shiftUp = false;
      this._touchPulse.shiftDown = false;
      document.querySelectorAll('[data-sim-key].active').forEach((b) => b.classList.remove('active'));
    }

    loadSettings() {
      try {
        const raw = (LD.PlayerStorage || localStorage).getItem(STORAGE_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          Object.assign(this.settings, parsed);
          if (parsed.bindings) {
            this.settings.bindings = Object.assign(JSON.parse(JSON.stringify(DEFAULT_BINDINGS)), parsed.bindings);
          }
        }
      } catch (e) { /* ignore storage errors */ }
    }

    saveSettings() {
      try {
        (LD.PlayerStorage || localStorage).setItem(STORAGE_KEY, JSON.stringify(this.settings));
      } catch (e) { /* ignore storage errors */ }
    }

    resetBindings() {
      this.settings.bindings = JSON.parse(JSON.stringify(DEFAULT_BINDINGS));
      this.saveSettings();
    }

    startRebind(action, callback) {
      this.listeningAction = action;
      this.onRebind = callback || null;
    }

    _bindEvents() {
      window.addEventListener('keydown', (e) => {
        if (this.listeningAction) {
          e.preventDefault();
          const act = this.listeningAction;
          this.listeningAction = null;
          if (e.code !== 'Escape') {
            this.settings.bindings[act] = [e.code];
            this.saveSettings();
          }
          if (this.onRebind) this.onRebind(act, this.settings.bindings[act]);
          return;
        }
        if (!LD.simApp?.active || LD.simApp.tuning || e.target?.matches?.('input,select,textarea')) return;
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        if (this.settings.bindings.pause.includes(e.code)) {
          if (!e.repeat) this._dispatchEdgeActions(e.code);
          return;
        }
        if (LD.simApp.paused || (e.repeat && !this.down.has(e.code))) return;
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
          e.preventDefault();
        }
        if (!e.repeat) {
          this.justPressed.add(e.code);
          this._dispatchEdgeActions(e.code);
        }
        this.down.add(e.code);
      });

      window.addEventListener('keyup', (e) => {
        this.down.delete(e.code);
      });

      window.addEventListener('blur', () => {
        this.release();
        const app=LD.simApp;
        if(app?.active && !app.paused && !app.tuning && ['countdown','racing'].includes(app.phase)) this.onAction?.('pause');
      });
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) return;
        this.release();
        const app = LD.simApp;
        if (app?.active && !app.paused && !app.tuning && ['countdown','racing'].includes(app.phase)) {
          this.onAction?.('pause');
        }
      });
    }

    _dispatchEdgeActions(code) {
      if (!this.onAction) return;
      const b = this.settings.bindings;
      if (b.line.includes(code)) this.onAction('line');
      else if (b.camera.includes(code)) this.onAction('camera');
      else if (b.ersMode.includes(code)) this.onAction('ersMode');
      else if (b.pause.includes(code)) this.onAction('pause');
      else if (b.mute.includes(code)) this.onAction('mute');
      else if (b.repair.includes(code)) this.onAction('repair');
    }

    _isDown(action) {
      const codes = this.settings.bindings[action] || [];
      for (let i = 0; i < codes.length; i++) {
        if (this.down.has(codes[i])) return true;
      }
      return false;
    }

    _wasJustPressed(action) {
      const codes = this.settings.bindings[action] || [];
      for (let i = 0; i < codes.length; i++) {
        if (this.justPressed.has(codes[i])) return true;
      }
      return false;
    }

    _pollGamepad() {
      if (!navigator.getGamepads) return null;
      const pads = navigator.getGamepads();
      for (let i = 0; i < pads.length; i++) {
        const gp = pads[i];
        if (!gp) continue;
        return {
          steer: gp.axes[0] || 0,
          throttle: gp.buttons[7] ? gp.buttons[7].value : 0,
          brake: gp.buttons[6] ? gp.buttons[6].value : 0,
          handbrake: !!(gp.buttons[0] && gp.buttons[0].pressed),
          shiftUp: !!(gp.buttons[5] && gp.buttons[5].pressed),
          shiftDown: !!(gp.buttons[4] && gp.buttons[4].pressed),
          nitro: !!(gp.buttons[2] && gp.buttons[2].pressed)
        };
      }
      return null;
    }

    /**
     * Samples progressive analog control inputs for the current simulation tick.
     */
    sample(dt) {
      const s = this.setup || this.settings;
      let gp = this._pollGamepad();
      if (!gp) this.padArmed=false;
      if (gp && !this.padArmed) {
        this.padArmed=Math.abs(gp.steer)<=s.steerDeadzone && gp.throttle<=.04 && gp.brake<=.04 &&
          !gp.shiftUp && !gp.shiftDown && !gp.nitro && !gp.handbrake;
        gp=null;
      }

      const keyThrottle = this._isDown('throttle') || this.touch.throttle ? 1 : 0;
      const keyBrake = this._isDown('brake') || this.touch.brake ? 1 : 0;
      const keySteer = (this._isDown('steerRight') || this.touch.steerRight ? 1 : 0) -
                       (this._isDown('steerLeft') || this.touch.steerLeft ? 1 : 0);

      /* Progressive ramping for digital keys so vehicles feel smooth, not jerky. */
      const pedal=v=>clamp((v-.04)/.96,0,1);
      const digital=keyThrottle || keyBrake;
      const bTarget=digital ? keyBrake : pedal(gp?.brake||0);
      const tTarget=bTarget ? 0 : digital ? keyThrottle : pedal(gp?.throttle||0);
      if (bTarget) this.throttleVal=0;
      if (tTarget) this.brakeVal=0;
      this.throttleVal += (tTarget - this.throttleVal) * Math.min(1, dt * (tTarget > this.throttleVal ? s.throttleRamp : 12));
      this.brakeVal += (bTarget - this.brakeVal) * Math.min(1, dt * (bTarget > this.brakeVal ? this.settings.brakeRamp : 14));

      // A controller resting slightly off centre must not suppress keys or touch.
      const analog = clamp(applyDeadzone(gp?.steer || 0, s.steerDeadzone, this.settings.steerGamma), -1, 1);
      const digitalSteer=this._isDown('steerRight') || this._isDown('steerLeft') ||
        this.touch.steerRight || this.touch.steerLeft;
      const target = digitalSteer ? keySteer : analog;
      // Sensitivity changes time to lock. A key always retains full authority.
      const recenter = !target || target * this.steerVal < 0;
      const rate = recenter ? (digitalSteer ? 32 : 19) : (keySteer ? 11 : 15) * s.steerSensitivity;
      this.steerVal += (target - this.steerVal) * -Math.expm1(-dt * rate);
      if (!target && Math.abs(this.steerVal) < .001) this.steerVal = 0;

      const shiftUp = (gp?.shiftUp && !this.padUp) || this._wasJustPressed('shiftUp') || this._touchPulse.shiftUp;
      const shiftDown = (gp?.shiftDown && !this.padDown) || this._wasJustPressed('shiftDown') || this._touchPulse.shiftDown;
      this._touchPulse.shiftUp = false;
      this._touchPulse.shiftDown = false;
      this.justPressed.clear();
      this.padUp = gp?.shiftUp; this.padDown = gp?.shiftDown;

      return {
        throttle: clamp(this.throttleVal, 0, 1),
        brake: clamp(this.brakeVal, 0, 1),
        player: true, stability: s.stability, digitalSteer: !!digitalSteer,
        steer: clamp(this.steerVal, -1, 1),
        handbrake: this._isDown('handbrake') || !!this.touch.handbrake || !!(gp && gp.handbrake),
        clutch: this._isDown('clutch'),
        shiftUp: !!shiftUp && !shiftDown,
        shiftDown: !!shiftDown && !shiftUp,
        drs: this._isDown('drs'),
        nitro: this._isDown('nitro') || !!this.touch.nitro || !!(gp && gp.nitro),
        manualTransmission: s.manualTransmission,
        absEnabled: s.absEnabled,
        tcEnabled: s.tcEnabled,
        ruleset: this.settings.ruleset,
        ersMode: this.settings.ersMode
      };
    }

    formatBinding(action) {
      const codes = this.settings.bindings[action] || [];
      return codes.map((c) => c.replace(/^Key/, '').replace(/^Arrow/, '')).join(' / ');
    }
  }

  LD.Sim.InputControls = InputControls;
  LD.Sim.DEFAULT_BINDINGS = DEFAULT_BINDINGS;
})();
