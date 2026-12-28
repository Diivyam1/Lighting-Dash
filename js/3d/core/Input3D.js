const KEY_CODES = {
  accelerate: ['KeyW', 'ArrowUp'],
  brake: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  camera: ['KeyC'],
  cycleCamera: ['KeyV'],
  pause: ['KeyP', 'Escape'],
  restart: ['KeyR'],
  toggleSound: ['KeyM']
};

const KEY_ACTIONS = {
  accelerate: 'throttle',
  brake: 'brake',
  left: 'left',
  right: 'right',
  camera: 'camera',
  cycleCamera: 'cycleCamera',
  pause: 'pause',
  restart: 'restart',
  toggleSound: 'sound'
};

export class Input3D {
  constructor(target = window) {
    this.target = target;
    this.keys = new Set();
    this.touch = { left: false, right: false, accelerate: false, brake: false };
    this.events = { camera: false, cycleCamera: false, pause: false, restart: false, sound: false };
    this._bindings = [];
    this._bind(target);
  }

  _add(target, type, handler) {
    target.addEventListener(type, handler, { passive: false });
    this._bindings.push([target, type, handler]);
  }

  _bind(target) {
    for (const [action, codes] of Object.entries(KEY_CODES)) {
      for (const code of codes) {
        this._add(target, 'keydown', (event) => {
          if (event.code !== code) return;
          if (event.repeat) return;
          if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
          if (action === 'camera' || action === 'cycleCamera' || action === 'pause' || action === 'restart' || action === 'toggleSound') {
            this.events[action] = true;
          }
          if (action === 'accelerate' || action === 'brake' || action === 'left' || action === 'right') {
            this.keys.add(code);
          }
        });
        this._add(target, 'keyup', (event) => {
          if (event.code !== code) return;
          this.keys.delete(code);
        });
      }
    }

    this._add(target, 'blur', () => {
      this.keys.clear();
      this.touch.left = this.touch.right = this.touch.accelerate = this.touch.brake = false;
    });

    for (const button of document.querySelectorAll('[data-key]')) {
      const action = button.dataset.key;
      const down = (event) => {
        event.preventDefault();
        this.touch[action] = true;
        button.classList.add('active');
      };
      const up = () => {
        this.touch[action] = false;
        button.classList.remove('active');
      };
      this._add(button, 'pointerdown', down);
      this._add(button, 'pointerup', up);
      this._add(button, 'pointercancel', up);
      this._add(button, 'pointerleave', up);
    }

    this._add(target, 'pointerdown', (event) => {
      if (event.target.closest('[data-key]')) return;
      this._resumeAudio();
    });
  }

  _resumeAudio() {
    if (typeof window !== 'undefined' && window.LightingDashAudio) {
      window.LightingDashAudio?.unlock?.();
    }
  }

  dispose() {
    for (const [target, type, handler] of this._bindings) target.removeEventListener(type, handler);
    this._bindings.length = 0;
  }

  consume(event) {
    const value = this.events[event];
    this.events[event] = false;
    return value;
  }

  getInput() {
    const keys = this.keys;
    const touch = this.touch;
    const throttle = keys.has('KeyW') || keys.has('ArrowUp') || touch.accelerate;
    const brake = keys.has('KeyS') || keys.has('ArrowDown') || touch.brake;
    const left = keys.has('KeyA') || keys.has('ArrowLeft') || touch.left;
    const right = keys.has('KeyD') || keys.has('ArrowRight') || touch.right;
    const steer = (right ? 1 : 0) - (left ? 1 : 0);
    return {
      throttle,
      brake,
      steer,
      cameraPressed: this.consume('camera'),
      cycleCameraPressed: this.consume('cycleCamera'),
      pausePressed: this.consume('pause'),
      restartPressed: this.consume('restart'),
      toggleSound: this.consume('sound')
    };
  }
}