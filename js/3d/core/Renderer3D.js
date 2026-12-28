import { PostProcessing3D } from './PostProcessing3D.js';

const QUALITY = {
  low: { pixelRatio: 1, shadowMapSize: 0, shadows: false },
  medium: { pixelRatio: 1.5, shadowMapSize: 1024, shadows: true },
  high: { pixelRatio: 2, shadowMapSize: 2048, shadows: true }
};

export class Renderer3D {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x05030f);
    this.scene.fog = new THREE.FogExp2(0x0a0a1a, 0.0011);

    this.camera = new THREE.PerspectiveCamera(68, 1, 0.1, 2600);
    this.camera.position.set(0, 4, 12);

    this.settings = {
      quality: 'medium',
      shadows: true,
      camera: 'chase',
      pixelRatio: 1.5,
      shadowMapSize: 1024
    };
    this._resize = this.resize.bind(this);
    window.addEventListener('resize', this._resize);
    this.resize();
    this.postProcessing = new PostProcessing3D(this);
    this.postProcessing.setQuality(this.settings.quality || 'medium');

  resize() {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.settings.pixelRatio));
    this.renderer.setSize(w, h, false);
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
    if (this.postProcessing) this.postProcessing.resize();

  applySettings(settings) {
    const next = { ...this.settings, ...settings };
    const q = QUALITY[next.quality] || QUALITY.medium;
    this.settings = {
      ...next,
      pixelRatio: q.pixelRatio,
      shadowMapSize: q.shadowMapSize,
      shadows: next.shadows !== false && q.shadows
    };
    this.renderer.shadowMap.enabled = this.settings.shadows;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.settings.pixelRatio));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    if (this.settings.shadows) this.enableShadows();
    if (this.postProcessing) this.postProcessing.setQuality(this.settings.quality);
    return this.settings;
  }

  enableShadows() {
    const sun = this.scene.userData.sun;
    if (!sun) return;
    const size = this.settings.shadowMapSize;
    if (sun.shadow.map && sun.shadow.map.size && sun.shadow.map.size.x !== size) {
      sun.shadow.map.dispose();
      sun.shadow.map = null;
      sun.shadow.mapSize.set(size, size);
    } else if (!sun.shadow.map) {
      sun.shadow.mapSize.set(size, size);
    }
    sun.shadow.camera.near = 0.5;
    sun.shadow.camera.far = 320;
    sun.shadow.camera.left = -90;
    sun.shadow.camera.right = 90;
    sun.shadow.camera.top = 90;
    sun.shadow.camera.bottom = -90;
    sun.shadow.bias = -0.0008;
    sun.shadow.normalBias = 0.04;
  }

  setSun(sun) {
    this.scene.userData.sun = sun;
    if (this.settings.shadows) this.enableShadows();
  }

  render() {
    if (this.postProcessing) this.postProcessing.render();
    else this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    window.removeEventListener('resize', this._resize);
    this.renderer.dispose();
  }
}