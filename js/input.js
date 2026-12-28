/* Lighting Dash — keyboard and touch input. */
(function () {
  'use strict';

  const KEYMAP = {
    accelerate: ['ArrowUp', 'KeyW'],
    brake: ['ArrowDown', 'KeyS'],
    left: ['ArrowLeft', 'KeyA'],
    right: ['ArrowRight', 'KeyD'],
    boost: ['ShiftLeft', 'ShiftRight', 'Space']
  };

  const BLOCK = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);

  LD.Input = class {
    constructor() {
      this.down = new Set();
      this.touch = { accelerate: false, brake: false, left: false, right: false, boost: false };
      this.handlers = { pause: null, mute: null, enter: null, any: null };
      this.isTouch = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || ('ontouchstart' in window);

      window.addEventListener('keydown', (e) => this.onKeyDown(e));
      window.addEventListener('keyup', (e) => this.onKeyUp(e));
      window.addEventListener('blur', () => this.clear());
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) { this.clear(); if (this.handlers.pause) this.handlers.pause(); }
      });

      this.bindTouch();
    }

    onKeyDown(e) {
      if (LD.simApp?.active || e.target?.matches?.('input,select,textarea') || (e.target?.matches?.('button') && ['Space','Enter'].includes(e.code)) || e.code === 'Tab') return;
      if (BLOCK.has(e.code)) e.preventDefault();
      if (!e.repeat) {
        if (this.handlers.any) this.handlers.any();
        if (e.code === 'KeyP' || e.code === 'Escape') {
          if (this.handlers.pause) this.handlers.pause();
        } else if (e.code === 'KeyM') {
          if (this.handlers.mute) this.handlers.mute();
        } else if (e.code === 'Enter' || e.code === 'NumpadEnter') {
          if (this.handlers.enter) this.handlers.enter();
        }
      }
      this.down.add(e.code);
    }

    onKeyUp(e) {
      this.down.delete(e.code);
    }

    clear() {
      this.down.clear();
      for (const k in this.touch) this.touch[k] = false;
      document.querySelectorAll('.tbtn.active').forEach((b) => b.classList.remove('active'));
    }

    bindTouch() {
      document.querySelectorAll('[data-key]').forEach((btn) => {
        const key = btn.getAttribute('data-key');
        if (!(key in this.touch)) return;
        const press = (on) => (ev) => {
          ev.preventDefault();
          this.touch[key] = on;
          btn.classList.toggle('active', on);
          if (on && this.handlers.any) this.handlers.any();
        };
        btn.addEventListener('pointerdown', press(true));
        btn.addEventListener('pointerup', press(false));
        btn.addEventListener('pointercancel', press(false));
        btn.addEventListener('pointerleave', press(false));
        btn.addEventListener('contextmenu', (e) => e.preventDefault());
      });
    }

    anyDown(codes) {
      for (let i = 0; i < codes.length; i++) if (this.down.has(codes[i])) return true;
      return false;
    }

    getState() {
      return {
        accelerate: this.anyDown(KEYMAP.accelerate) || this.touch.accelerate,
        brake: this.anyDown(KEYMAP.brake) || this.touch.brake,
        left: this.anyDown(KEYMAP.left) || this.touch.left,
        right: this.anyDown(KEYMAP.right) || this.touch.right,
        boost: this.anyDown(KEYMAP.boost) || this.touch.boost
      };
    }
  };
})();
