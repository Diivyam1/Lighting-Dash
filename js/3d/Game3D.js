import * as THREE from 'three';
import { Renderer3D } from './core/Renderer3D.js';
import { Physics3D } from './core/Physics3D.js';
import { TestCircuit } from './TestCircuit.js';
import { Vehicle3D } from './core/Vehicle3D.js';
import { CameraController } from './core/CameraController.js';
import { Input3D } from './core/Input3D.js';
import { Settings3D } from './core/Settings3D.js';
import { Audio3D } from './core/Audio3D.js';
import { UI3D } from './ui/UI3D.js';
import { vehicleLoader } from './vehicles/VehicleAssetLoader.js';
import { getVehicle, VEHICLE_REGISTRY } from './vehicles/VehicleRegistry.js';

const TOTAL_LAPS = 3;
const FIXED_DT = 1 / 120;
const START = { x: 0, y: 1.08, z: -110, yaw: -Math.PI / 2 };
const START_LINE_Z = -110;
const PROTOTYPE_GLB = 'assets/prototype/prototype-test-vehicle.glb';

export class Game3D {
  constructor({ canvas, settings, audio } = {}) {
    this.canvas = canvas || document.getElementById('game');
    this.settings = settings || new Settings3D();
    this.audio = audio || new Audio3D();
    this.ui = new UI3D();
    this.el = this.ui.el;
    this.renderer = null;
    this.physics = null;
    this.scene = null;
    this.circuit = null;
    this.vehicle = null;
    this.cameraController = null;
    this.input = null;
    this.state = 'loading';
    this.booting = false;
    this.running = false;
    this.raf = 0;
    this.lastTimestamp = 0;
    this.accumulator = 0;
    this.fixedDt = FIXED_DT;
    this.lap = 0;
    this.lapTimes = [];
    this.bestLap = Infinity;
    this.lastLap = null;
    this.lapStart = 0;
    this.raceTime = 0;
    this.prevPosition = null;
    this.countdownStart = 0;
    this.settingsReturn = 'home';
    this.errors = [];
    this.testResult = null;
    this.selectedVehicleId = null; // null => temporary prototype test vehicle
    this.vehicleCatalogEntry = null;
    this._bound = false;
    this._collectErrors();
    this._bindUI();
  }

  setSelectedVehicle(vehicleId) {
    this.selectedVehicleId = vehicleId ? String(vehicleId) : null;
    this.vehicleCatalogEntry = this.selectedVehicleId ? getVehicle(this.selectedVehicleId) : null;
    return this.vehicleCatalogEntry;
  }

  getSelectedVehicle() {
    return { id: this.selectedVehicleId, entry: this.vehicleCatalogEntry };
  }

  async boot() {
    if (this.booting) return;
    this.booting = true;
    try {
      if (this.renderer || this.physics || this.vehicle) await this.dispose();
      this.ui.setLoading(2, 'Loading Three.js and Rapier3D…', 'ENGINE');
      await this._nextFrame();

      this.physics = new Physics3D();
      await this.physics.init();
      this.ui.setLoading(22, 'Creating the 3D renderer…', 'WEBGL');

      this.renderer = new Renderer3D(this.canvas);
      this.scene = this.renderer.scene;
      this.scene.userData.physics = this.physics;

      this.ui.setLoading(42, 'Building the Neon Bay test circuit…', 'CIRCUIT');
      this.circuit = new TestCircuit(this.scene);
      this.circuit.build();
      this.renderer.setSun(this.scene.getObjectByName('test-sun'));

      const catalogueVehicle = this.vehicleCatalogEntry;
      if (catalogueVehicle) {
        this.ui.setLoading(68, `Loading verified asset: ${catalogueVehicle.make} ${catalogueVehicle.model}…`, 'VEHICLE GLB');
        const loaded = await vehicleLoader.load(catalogueVehicle.id);
        if (loaded.error) throw loaded.error;
        const { scene: model } = loaded;
        this.vehicle = new Vehicle3D({
          scene: this.scene,
          physics: this.physics,
          circuit: this.circuit,
          glbUrl: null,
          start: START,
          model,
          isCatalogueVehicle: true
        });
        await this.vehicle.load();
      } else {
        this.ui.setLoading(68, 'Loading the temporary GLB prototype vehicle…', 'VEHICLE GLB');
        this.vehicle = new Vehicle3D({
          scene: this.scene,
          physics: this.physics,
          circuit: this.circuit,
          glbUrl: PROTOTYPE_GLB,
          start: START
        });
        await this.vehicle.load();
      }

      this.ui.setLoading(92, 'Calibrating chase and cockpit cameras…', 'CAMERAS');
      this.cameraController = new CameraController(this.renderer.camera, this.vehicle);
      this.input = new Input3D();
      this.settings.apply(this.renderer, this.cameraController);
      this._syncSettingsUI();

      this.ui.setLoading(100, 'Ready', 'TEST BUILD');
      this._resetRace();
      this.ui.setSound(this.settings.values.sound);
      this.ui.setTouch(this._isTouchDevice());
      this.ui.showHUD(false);
      this.ui.showScreen('home');
      await this._nextFrame();
      this.ui.hideLoading();
      this.state = 'ready';
      this.running = true;
      this.lastTimestamp = performance.now();
      this.accumulator = 0;
      this.raf = requestAnimationFrame(this._loop);
      this.booting = false;
    } catch (error) {
      this.booting = false;
      this._fail(error, false);
    }
  }

  async dispose() {
    this.running = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    if (this.input) {
      this.input.dispose();
      this.input = null;
    }
    if (this.vehicle) {
      try { await this.vehicle.dispose(); } catch (error) { console.warn('Vehicle dispose failed.', error); }
      this.vehicle = null;
    }
    if (this.circuit) {
      try { this.circuit.dispose(); } catch (error) { console.warn('Circuit dispose failed.', error); }
      this.circuit = null;
    }
    if (this.physics) {
      this.physics.free();
      this.physics = null;
    }
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer = null;
    }
    this.scene = null;
    this.cameraController = null;
  }

  _collectErrors() {
    window.addEventListener('error', (event) => {
      this.errors.push(String(event.message || event.error || 'window error'));
    });
    window.addEventListener('unhandledrejection', (event) => {
      this.errors.push(String(event.reason?.message || event.reason || 'unhandled rejection'));
    });
  }

  _bindUI() {
    if (this._bound) return;
    this._bound = true;
    const on = (id, event, handler) => {
      const element = document.getElementById(id);
      if (element) element.addEventListener(event, handler);
    };

    on('start-drive-btn', 'click', () => this.startDrive());
    on('garage-btn', 'click', () => this.openCatalog());
    on('catalog-back', 'click', () => this.closeCatalog());
    on('settings-btn', 'click', () => this.openSettings('home'));
    on('settings-back', 'click', () => this.closeSettings());
    on('settings-sound', 'click', () => this.toggleSound());
    on('sound-toggle', 'click', () => this.toggleSound());
    on('resume-btn', 'click', () => this.resume());
    on('restart-btn', 'click', () => this.restart());
    on('pause-settings-btn', 'click', () => this.openSettings('pause'));
    on('pause-home-btn', 'click', () => this.goHome());
    on('again-btn', 'click', () => this.restart());
    on('results-menu-btn', 'click', () => this.goHome());
    on('error-retry', 'click', () => this.boot());
    on('error-home', 'click', () => {
      if (this.renderer) this.goHome();
      else window.location.reload();
    });
    on('loading-retry', 'click', () => this.boot());

    for (const button of this.el.qualityButtons) {
      button.addEventListener('click', () => {
        this.settings.set('quality', button.dataset.quality);
        if (this.renderer && this.cameraController) this.settings.apply(this.renderer, this.cameraController);
        this.ui.setQuality(this.settings.values.quality);
        this.audio.click();
      });
    }
    for (const button of this.el.shadowButtons) {
      button.addEventListener('click', () => {
        this.settings.set('shadows', button.dataset.shadow === 'on');
        if (this.renderer && this.cameraController) this.settings.apply(this.renderer, this.cameraController);
        this.ui.setShadows(this.settings.values.shadows);
        this.audio.click();
      });
    }
    for (const button of this.el.cameraButtons) {
      button.addEventListener('click', () => {
        this.settings.set('camera', button.dataset.camera);
        if (this.renderer && this.cameraController) this.settings.apply(this.renderer, this.cameraController);
        this.ui.setCamera(this.settings.values.camera);
        this.audio.click();
      });
    }

    window.addEventListener('resize', () => {
      if (this.renderer) this.renderer.resize();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && (this.state === 'running' || this.state === 'countdown')) this.pause();
    });
    this.canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      this._fail(new Error('WebGL context lost. Retry to restore the 3D view.'), true);
    });
  }

  _nextFrame() {
    return new Promise((resolve) => requestAnimationFrame(resolve));
  }

  _syncSettingsUI() {
    this.ui.setQuality(this.settings.values.quality);
    this.ui.setShadows(this.settings.values.shadows);
    this.ui.setCamera(this.settings.values.camera);
    this.ui.setSound(this.settings.values.sound);
  }

  _isTouchDevice() {
    return window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
  }

  startDrive() {
    if (!this.vehicle || this.state === 'running' || this.state === 'countdown') return;
    if (this.state === 'error') return;
    this.audio.unlock()
      .then(() => this.audio.setEnabled(this.settings.values.sound))
      .catch(() => {});
    this._resetRace();
    this.state = 'countdown';
    this.countdownStart = performance.now();
    this.lastTimestamp = performance.now();
    this.accumulator = 0;
    this.ui.hideScreens();
    this.ui.showHUD(true);
    this.ui.setTouch(this._isTouchDevice());
    this.ui.showCountdown('3');
    this.ui.hideLoading();
  }

  _resetRace() {
    if (!this.vehicle) return;
    this.vehicle.reset(START);
    this.lap = 0;
    this.lapTimes = [];
    this.bestLap = Infinity;
    this.lastLap = null;
    this.lapStart = 0;
    this.raceTime = 0;
    this.prevPosition = this.vehicle.getPose().position.clone();
    this.ui.updateHUD({
      lap: 0,
      totalLaps: TOTAL_LAPS,
      time: 0,
      bestLap: Infinity,
      lastLap: null,
      speedKmh: 0,
      camera: this.settings.values.camera,
      cameraLabel: this.cameraController ? this.cameraController.getModeLabel() : (this.settings.values.camera === 'cockpit' ? 'COCKPIT' : 'CHASE'),
      flags: 'READY'
    });
  }

  pause() {
    if (this.state !== 'running' && this.state !== 'countdown') return;
    this.state = 'paused';
    this.ui.hideCountdown();
    this.ui.showHUD(true);
    this.ui.showScreen('pause');
  }

  resume() {
    if (this.state !== 'paused') return;
    this.state = 'running';
    this.lastTimestamp = performance.now();
    this.accumulator = 0;
    this.ui.hideScreens();
    this.ui.showHUD(true);
  }

  restart() {
    if (!this.vehicle) return;
    this.audio.unlock()
      .then(() => this.audio.setEnabled(this.settings.values.sound))
      .catch(() => {});
    this._resetRace();
    this.state = 'countdown';
    this.countdownStart = performance.now();
    this.lastTimestamp = performance.now();
    this.accumulator = 0;
    this.ui.hideScreens();
    this.ui.showHUD(true);
    this.ui.setTouch(this._isTouchDevice());
    this.ui.showCountdown('3');
  }

  goHome() {
    if (!this.renderer) {
      window.location.reload();
      return;
    }
    this.state = 'ready';
    this.closeCatalog();
    this.ui.hideScreens();
    this.ui.showScreen('home');
    this.ui.showHUD(false);
    this.ui.setTouch(false);
    this.ui.hideCountdown();
  }

  openCatalog() {
    const entries = [...VEHICLE_REGISTRY].sort((a, b) => {
      const ca = a.category.localeCompare(b.category);
      if (ca !== 0) return ca;
      return a.make.localeCompare(b.make) || a.model.localeCompare(b.model);
    });
    this.ui.renderCatalog(entries, {
      onSelect: (entry) => {
        this.setSelectedVehicle(entry.id);
        this.ui.showMessage(`Selected ${entry.make} ${entry.model}`, 1500);
      },
      onDetail: (entry) => {
        this.setSelectedVehicle(entry.id);
        this.ui.showMessage(`Selected ${entry.make} ${entry.model}`, 1500);
      }
    });
    this.ui.openCatalog();
  }

  closeCatalog() {
    this.ui.closeCatalog();
  }

  openSettings(returnTo = 'home') {
    this.settingsReturn = returnTo;
    this.ui.showScreen('settings');
    this._syncSettingsUI();
  }

  closeSettings() {
    if (this.settingsReturn === 'pause' && this.state === 'paused') {
      this.ui.showScreen('pause');
    } else {
      this.ui.showScreen('home');
    }
  }

  toggleSound() {
    const enabled = this.settings.toggleSound();
    this.audio.setEnabled(enabled);
    this.ui.setSound(enabled);
    if (enabled) {
      this.audio.unlock()
        .then(() => this.audio.setEnabled(enabled))
        .catch(() => {});
    }
    this.audio.click();
  }

  _handleInputEvents(input) {
    if (input.cameraPressed) {
      const next = this.settings.values.camera === 'chase' ? 'cockpit' : 'chase';
      this.settings.set('camera', next);
      if (this.renderer && this.cameraController) this.settings.apply(this.renderer, this.cameraController);
      this.ui.setCamera(this.settings.values.camera);
      this.audio.click();
    }
    if (input.cycleCameraPressed) {
      const modes = ['chase', 'cockpit', 'hood', 'side', 'top', 'front'];
      const current = this.settings.values.camera;
      const next = modes[(modes.indexOf(current) + 1) % modes.length];
      this.settings.set('camera', next);
      if (this.renderer && this.cameraController) this.settings.apply(this.renderer, this.cameraController);
      this.ui.setCamera(this.settings.values.camera);
      this.audio.click();
    }
    if (input.pausePressed) {
      if (this.state === 'paused') this.resume();
      else if (this.state === 'running' || this.state === 'countdown') this.pause();
    }
    if (input.restartPressed) {
      if (this.state === 'running' || this.state === 'paused' || this.state === 'countdown') this.restart();
    }
    if (input.toggleSound) this.toggleSound();
  }

  _updateCountdown(timestamp) {
    if (this.state !== 'countdown') return;
    const elapsed = (timestamp - this.countdownStart) / 1000;
    if (elapsed < 1) this.ui.showCountdown('3');
    else if (elapsed < 2) this.ui.showCountdown('2');
    else if (elapsed < 3) this.ui.showCountdown('1');
    else {
      this.ui.hideCountdown();
      this.state = 'running';
      this.lapStart = 0;
      this.raceTime = 0;
      this.lastTimestamp = timestamp;
    }
  }

  _step(dt) {
    if (!this.vehicle || !this.physics) return;
    const idle = { throttle: false, brake: false, steer: 0 };
    this.vehicle.applyInput(idle, dt);
    this.physics.step();
    this.vehicle.syncVisual(dt);
    this.cameraController.update(dt);
  }

  _checkLap() {
    if (this.lap >= TOTAL_LAPS) return;
    const position = this.vehicle.getPose().position;
    const previous = this.prevPosition;
    if (previous && previous.x < 0 && position.x >= 0 && Math.abs(position.z - START_LINE_Z) < 14) {
      this.lap += 1;
      const lapTime = this.raceTime - this.lapStart;
      this.lapTimes.push(lapTime);
      this.lastLap = lapTime;
      if (lapTime < this.bestLap) this.bestLap = lapTime;
      this.lapStart = this.raceTime;
      if (this.lap >= TOTAL_LAPS) this._finish();
    }
    this.prevPosition = position.clone();
  }

  _finish() {
    this.state = 'finished';
    this.ui.hideCountdown();
    const laps = this.lapTimes.map((time, index) => ({
      number: index + 1,
      time,
      gap: index === 0 ? null : time - this.bestLap
    }));
    this.ui.showResults({
      title: 'Drive complete',
      place: '1st',
      sub: 'Prototype test drive complete',
      totalTime: this.raceTime,
      bestLap: this.bestLap,
      laps,
      totalLaps: TOTAL_LAPS
    });
    this.audio.click();
  }

  _updateHUD() {
    if (!this.vehicle || !this.circuit) return;
    const position = this.vehicle.getPose().position;
    const speed = this.vehicle.getSpeedKmh();
    const onRoad = this.circuit.sampleHeight(position.x, position.z) !== null;
    let flags;
    if (this.state === 'countdown') flags = 'READY';
    else if (onRoad) flags = speed > 1 ? 'DRIVING' : 'CRUISE';
    else flags = 'OFF TRACK';
    this.ui.updateHUD({
      lap: this.lap,
      totalLaps: TOTAL_LAPS,
      time: this.raceTime,
      bestLap: this.bestLap,
      lastLap: this.lastLap,
      speedKmh: speed,
      camera: this.settings.values.camera,
      cameraLabel: this.cameraController ? this.cameraController.getModeLabel() : (this.settings.values.camera === 'cockpit' ? 'COCKPIT' : 'CHASE'),
      flags,
      warn: flags === 'OFF TRACK',
      vehicle: 'PROTOTYPE GT'
    });
  }

  _loop = (timestamp) => {
    this.raf = requestAnimationFrame(this._loop);
    if (!this.renderer || !this.vehicle || !this.physics) return;
    const rawDt = Math.min(0.1, Math.max(0, (timestamp - this.lastTimestamp) / 1000));
    this.lastTimestamp = timestamp;

    if (this.state === 'paused' || this.state === 'error') return;

    if (this.state === 'ready') {
      this._step(rawDt);
      this._updateHUD();
      this.renderer.render();
      return;
    }

    if (this.state === 'countdown') {
      this._step(rawDt);
      this._updateCountdown(timestamp);
      this._updateHUD();
      this.renderer.render();
      return;
    }

    if (this.state === 'running' || this.state === 'finished') {
      if (this.state === 'running') this.raceTime += rawDt;
      this.accumulator += rawDt;
      let steps = 0;
      while (this.accumulator >= this.fixedDt && steps < 8) {
        const input = this.input.getInput();
        this._handleInputEvents(input);
        if (this.state !== 'running' && this.state !== 'finished') break;
        this.vehicle.applyInput(input, this.fixedDt);
        this.physics.step();
        this.vehicle.syncVisual(this.fixedDt);
        this.accumulator -= this.fixedDt;
        steps += 1;
        if (this.state === 'running') this._checkLap();
      }
      if (steps >= 8) this.accumulator = 0;
      this.cameraController.update(rawDt);
      this.audio.update(this.vehicle.getSpeedKmh(), this.state === 'running');
      this._updateHUD();
      this.renderer.render();
    }
  };

  _fail(error, runtime = false) {
    const message = error?.message || String(error);
    console.error('[Lighting Dash 3D]', error);
    this.errors.push(message);
    this.state = 'error';
    if (runtime && this.el.errorText) {
      this.el.errorText.textContent = message;
      this.ui.hideCountdown();
      this.ui.showHUD(false);
      this.ui.showScreen('error');
    } else {
      this.ui.setLoading(0, 'Startup failed', 'ERROR');
      this.ui.showLoadingError(message);
    }
  }

  async runSelfTest() {
    const checks = [];
    const check = (name, fn) => {
      try {
        const pass = Boolean(fn());
        checks.push({ name, pass });
        if (!pass) console.warn(`Self-test failed: ${name}`);
      } catch (error) {
        checks.push({ name, pass: false, error: error?.message || String(error) });
        console.warn(`Self-test error: ${name}`, error);
      }
    };

    if (!this.renderer || !this.vehicle || !this.circuit || !this.cameraController || !this.input) {
      return { pass: false, checks: [{ name: 'boot-complete', pass: false }], errors: this.errors.slice() };
    }

    check('webgl-context', () => {
      const context = this.renderer.renderer.getContext();
      const WebGL1 = typeof WebGLRenderingContext !== 'undefined' ? WebGLRenderingContext : null;
      const WebGL2 = typeof WebGL2RenderingContext !== 'undefined' ? WebGL2RenderingContext : null;
      return Boolean(context) && ((WebGL1 && context instanceof WebGL1) || (WebGL2 && context instanceof WebGL2));
    });
    check('glb-vehicle-ready', () => this.vehicle.ready && Boolean(this.vehicle.model));
    check('circuit-colliders', () => this.circuit.colliders.length >= 2);

    this._resetRace();
    check('start-position', () => {
      const position = this.vehicle.getPose().position;
      return Math.abs(position.x) < 1 && Math.abs(position.z - START_LINE_Z) < 1;
    });

    const start = this.vehicle.getPose().position.clone();
    this.state = 'running';
    this.ui.hideCountdown();
    this.ui.hideScreens();
    this.ui.showHUD(true);
    this.input.keys.add('KeyW');
    for (let index = 0; index < 240; index += 1) {
      const steer = index < 120 ? 0.35 : -0.35;
      this.vehicle.applyInput({ throttle: true, brake: false, steer }, this.fixedDt);
      this.physics.step();
      this.vehicle.syncVisual(this.fixedDt);
      if (index === 90) this.input.keys.add('KeyD');
    }
    const end = this.vehicle.getPose().position;
    check('vehicle-moves', () => start.distanceTo(end) > 8);
    check('vehicle-speed', () => this.vehicle.getSpeedKmh() > 1);
    check('finite-transform', () => Number.isFinite(end.x) && Number.isFinite(end.y) && Number.isFinite(end.z));

    this.cameraController.setMode('cockpit');
    this.cameraController.update(0.05);
    const cockpitPosition = this.renderer.camera.position.clone();
    this.cameraController.setMode('chase');
    this.cameraController.update(0.05);
    check('camera-modes', () => cockpitPosition.distanceTo(this.renderer.camera.position) > 2);

    check('resize-event', () => {
      window.dispatchEvent(new Event('resize'));
      return Number.isFinite(this.renderer.camera.aspect) && this.renderer.camera.aspect > 0;
    });

    this.settings.set('quality', 'low');
    this.settings.apply(this.renderer, this.cameraController);
    check('settings-quality', () => this.settings.values.quality === 'low');
    this.settings.set('quality', 'medium');
    this.settings.apply(this.renderer, this.cameraController);

    this.state = 'paused';
    this.ui.showScreen('pause');
    check('pause-overlay', () => !this.ui.el.pause.classList.contains('hidden'));
    this.resume();

    check('no-console-errors', () => this.errors.length === 0);

    this._resetRace();
    this.state = 'ready';
    this.input.keys.clear();
    this.ui.hideScreens();
    this.ui.showScreen('home');
    this.ui.showHUD(false);

    const result = {
      pass: checks.every((entry) => entry.pass),
      checks,
      errors: this.errors.slice(),
      at: new Date().toISOString()
    };
    this.testResult = result;
    window.__LIGHTING_DASH_TEST_RESULT__ = result;
    this.ui.showMessage(result.pass ? 'SELF-TEST PASSED' : 'SELF-TEST FAILED', result.pass ? 4000 : 8000);
    return result;
  }
}