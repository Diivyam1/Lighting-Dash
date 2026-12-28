const DEFAULTS = Object.freeze({
  quality: 'medium',
  shadows: true,
  camera: 'chase',
  sound: true
});

const QUALITIES = new Set(['low', 'medium', 'high']);
const CAMERAS = new Set(['chase', 'cockpit', 'hood', 'side', 'top', 'front']);

export class Settings3D {
  constructor(storageKey = 'lighting-dash.3d.settings') {
    this.storageKey = storageKey;
    this.values = { ...DEFAULTS };
    this.load();
  }

  load() {
    try {
      const raw = window.localStorage.getItem(this.storageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return;
      if (QUALITIES.has(parsed.quality)) this.values.quality = parsed.quality;
      if (typeof parsed.shadows === 'boolean') this.values.shadows = parsed.shadows;
      if (CAMERAS.has(parsed.camera)) this.values.camera = parsed.camera;
      if (typeof parsed.sound === 'boolean') this.values.sound = parsed.sound;
    } catch (error) {
      console.warn('Could not read saved 3D settings; using defaults.', error);
    }
  }

  save() {
    try {
      window.localStorage.setItem(this.storageKey, JSON.stringify(this.values));
    } catch (error) {
      console.warn('Could not save 3D settings.', error);
    }
  }

  get(key) {
    return this.values[key];
  }

  set(key, value) {
    if (key === 'quality' && !QUALITIES.has(value)) return false;
    if (key === 'camera' && !CAMERAS.has(value)) return false;
    if (key !== 'quality' && key !== 'camera' && key !== 'shadows' && key !== 'sound') return false;
    if (key === 'shadows' && typeof value !== 'boolean') return false;
    if (key === 'sound' && typeof value !== 'boolean') return false;
    this.values[key] = value;
    this.save();
    return true;
  }

  apply(renderer, cameraController) {
    renderer.applySettings({ quality: this.values.quality, shadows: this.values.shadows });
    cameraController.setMode(this.values.camera);
    return this.values;
  }

  toggleSound() {
    this.values.sound = !this.values.sound;
    this.save();
    return this.values.sound;
  }
}