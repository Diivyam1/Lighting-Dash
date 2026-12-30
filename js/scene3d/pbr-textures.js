/* Lighting Dash — procedural PBR texture sets.
 *
 * Builds albedo / roughness / normal maps at runtime from deterministic noise.
 * No external image assets are required; every set is cached per track and
 * tuned for the ribbon and box geometries used by the 3D environment.
 */
(function () {
  'use strict';

  window.LD = window.LD || {};
  LD.Scene3D = LD.Scene3D || {};

  const CACHE = new Map();
  const FALLBACK = { map: null, roughnessMap: null, normalMap: null };

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hash2(x, y, seed) {
    let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  function vnoise(x, y, seed) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf);
    const v = yf * yf * (3 - 2 * yf);
    const a = hash2(xi, yi, seed);
    const b = hash2(xi + 1, yi, seed);
    const c = hash2(xi, yi + 1, seed);
    const d = hash2(xi + 1, yi + 1, seed);
    return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
  }

  function fbm(x, y, seed, octaves, lacunarity, gain) {
    let sum = 0, norm = 0, amp = 1, freq = 1;
    for (let i = 0; i < octaves; i++) {
      sum += amp * vnoise(x * freq, y * freq, seed + i * 1013);
      norm += amp;
      amp *= gain;
      freq *= lacunarity;
    }
    return sum / norm;
  }

  function hexRgb(hex) {
    if (Array.isArray(hex)) return hex;
    if (typeof hex === 'number') return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
    const n = parseInt(String(hex).replace('#', ''), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function makeCanvas(w, h) {
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    return cv;
  }

  function toTexture(THREE, cv, srgb, anisotropy) {
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = Math.max(1, Math.min(8, anisotropy || 4));
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  function heightToNormal(height, w, h, strength) {
    const cv = makeCanvas(w, h);
    const ctx = cv.getContext('2d');
    const img = ctx.createImageData(w, h);
    const data = img.data;
    const at = (x, y) => height[((y + h) % h) * w + ((x + w) % w)];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
        const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
        let nx = -dx, ny = -dy, nz = 1;
        const len = Math.hypot(nx, ny, nz) || 1;
        nx /= len; ny /= len; nz /= len;
        const k = (y * w + x) * 4;
        data[k] = (nx * 0.5 + 0.5) * 255;
        data[k + 1] = (ny * 0.5 + 0.5) * 255;
        data[k + 2] = (nz * 0.5 + 0.5) * 255;
        data[k + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return cv;
  }

  function generateSet(kind, options) {
    options = options || {};
    const w = kind === 'asphalt' ? 512 : 256;
    const h = w;
    const seed = (options.seed || 1) >>> 0;
    const tint = hexRgb(options.tint || 0xffffff);
    const height = new Float32Array(w * h);
    const albedo = new Uint8Array(w * h * 4);
    const roughness = new Uint8Array(w * h * 4);
    const ao = new Uint8Array(w * h * 4);
    const metalness = new Uint8Array(w * h * 4);
    const rand = mulberry32(seed ^ 0x9e3779b9);

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const u = x / w, v = y / h;
        let grain = 0, patch = 0, wear = 0, detail = 0, hgt = 0;
        let base = 0.5, rough = 0.8;

        if (kind === 'asphalt') {
          grain = vnoise(x * 0.22, y * 0.22, seed + 3)
            + vnoise(x * 1.4, y * 1.4, seed + 17) * 0.55
            + vnoise(x * 6.5, y * 6.5, seed + 41) * 0.28;
          grain = Math.max(0, Math.min(1.4, grain));
          patch = fbm(u * 3.5, v * 3.5, seed + 71, 4, 2.03, 0.5);
          // Two polished wheel paths on each half of the carriageway.
          const lane=Math.abs(u-.5)-.235-.007*Math.sin(v*2*Math.PI);
          const path=Math.abs(lane)-.044;
          wear=Math.exp(-path*path*1800)*(.58+.42*patch);
          const seam=Math.exp(-Math.pow(280*(u-.496-.004*Math.sin(v*12.566)),2));
          detail = vnoise(x * 23.0, y * 23.0, seed + 131);
          hgt = 0.42 * grain + 0.34 * patch + 0.11 * wear + 0.09 * detail - .12*seam;
          const value = 89 + (grain - 0.7) * 40 - wear * 15 + (patch - 0.5) * 21 - seam*22;
          base = Math.max(0.18, Math.min(1, value / 255));
          rough = 0.83 - wear * 0.24 - seam*.18 + (grain - 0.7) * 0.055;
        } else if (kind === 'grass') {
          grain = vnoise(x * 0.16, y * 0.16, seed + 5)
            + vnoise(x * 1.1, y * 1.1, seed + 29) * 0.6
            + vnoise(x * 7.0, y * 7.0, seed + 53) * 0.35;
          patch = fbm(u * 5.0, v * 5.0, seed + 83, 4, 2.0, 0.52);
          detail = vnoise(x * 31.0, y * 31.0, seed + 107);
          hgt = 0.35 * grain + 0.45 * patch + 0.2 * detail;
          const green = 0.24 + patch * 0.22 + detail * 0.08;
          base = Math.max(0.08, Math.min(1, green));
          rough = 0.92 + (grain - 0.7) * 0.05;
        } else if (kind === 'concrete') {
          grain = vnoise(x * 0.35, y * 0.35, seed + 11)
            + vnoise(x * 2.2, y * 2.2, seed + 37) * 0.6
            + vnoise(x * 13.0, y * 13.0, seed + 67) * 0.3;
          patch = fbm(u * 4.0, v * 4.0, seed + 131, 4, 2.07, 0.5);
          const joint = Math.min(
            Math.abs(u - Math.floor(u * 8 + 0.5) / 8),
            Math.abs(v - Math.floor(v * 8 + 0.5) / 8)
          );
          const jointLine = Math.max(0, 1 - joint * 42) * (patch > 0.35 ? 1 : 0.55);
          hgt = 0.45 * grain + 0.35 * patch + 0.2 * jointLine;
          const value = 122 + (grain - 0.7) * 30 + (patch - 0.5) * 22 - jointLine * 20;
          base = Math.max(0.16, Math.min(1, value / 255));
          rough = 0.82 - jointLine * 0.08 + (grain - 0.7) * 0.04;
        } else if (kind === 'gravel') {
          grain = vnoise(x * 0.65, y * 0.65, seed + 19)
            + vnoise(x * 4.5, y * 4.5, seed + 43) * 0.7
            + vnoise(x * 18.0, y * 18.0, seed + 79) * 0.45;
          patch = fbm(u * 8.0, v * 8.0, seed + 149, 3, 2.2, 0.5);
          detail = vnoise(x * 47.0, y * 47.0, seed + 173);
          hgt = 0.3 * grain + 0.4 * patch + 0.3 * detail;
          base = Math.max(0.1, Math.min(1, (0.34 + grain * 0.32 + patch * 0.22 + detail * 0.12)));
          rough = 0.95;
        } else {
          grain = vnoise(x * 0.9, y * 0.9, seed + 23)
            + vnoise(x * 5.0, y * 5.0, seed + 61) * 0.7;
          patch = fbm(u * 2.5, v * 2.5, seed + 181, 3, 2.1, 0.5);
          detail = vnoise(x * 27.0, y * 27.0, seed + 197);
          hgt = 0.5 * grain + 0.3 * patch + 0.2 * detail;
          base = Math.max(0.15, Math.min(1, 0.42 + (grain - 0.7) * 0.18 + (patch - 0.5) * 0.12));
          rough = 0.42;
        }

        const k = (y * w + x) * 4;
        const r = Math.max(0, Math.min(255, base * 255 * (tint[0] / 255)));
        const g = Math.max(0, Math.min(255, base * 255 * (tint[1] / 255)));
        const b = Math.max(0, Math.min(255, base * 255 * (tint[2] / 255)));
        albedo[k] = r; albedo[k + 1] = g; albedo[k + 2] = b; albedo[k + 3] = 255;
        const rv = Math.max(0, Math.min(255, Math.round(rough * 255)));
        roughness[k] = rv; roughness[k + 1] = rv; roughness[k + 2] = rv; roughness[k + 3] = 255;
        const aoValue = Math.max(0.18, Math.min(1, 0.66 + (hgt - 0.35) * 0.62 - (kind === 'gravel' ? detail * 0.18 : 0)));
        const metalValue = kind === 'metal' ? 0.9 : 0.0;
        const aov = Math.round(aoValue * 255);
        ao[k] = aov; ao[k + 1] = aov; ao[k + 2] = aov; ao[k + 3] = 255;
        const mv = Math.round(metalValue * 255);
        metalness[k] = mv; metalness[k + 1] = mv; metalness[k + 2] = mv; metalness[k + 3] = 255;
        height[y * w + x] = hgt;
      }
    }

    const aCv = makeCanvas(w, h);
    const aCtx = aCv.getContext('2d');
    const aClamped = new Uint8ClampedArray(albedo);
    aCtx.putImageData(new ImageData(aClamped, w, h), 0, 0);

    const rClamped = new Uint8ClampedArray(roughness);
    const rCv = makeCanvas(w, h);
    const rCtx = rCv.getContext('2d');
    rCtx.putImageData(new ImageData(rClamped, w, h), 0, 0);

    const aoClamped = new Uint8ClampedArray(ao);
    const aoCv = makeCanvas(w, h);
    const aoCtx = aoCv.getContext('2d');
    aoCtx.putImageData(new ImageData(aoClamped, w, h), 0, 0);

    const metalClamped = new Uint8ClampedArray(metalness);
    const metalCv = makeCanvas(w, h);
    const metalCtx = metalCv.getContext('2d');
    metalCtx.putImageData(new ImageData(metalClamped, w, h), 0, 0);

    const disp = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      const v = Math.max(0, Math.min(255, Math.round(height[i] * 255)));
      const k = i * 4;
      disp[k] = v; disp[k + 1] = v; disp[k + 2] = v; disp[k + 3] = 255;
    }
    const dispCv = makeCanvas(w, h);
    dispCv.getContext('2d').putImageData(new ImageData(disp, w, h), 0, 0);

    const normalStrength = kind === 'asphalt' ? 2.4 : kind === 'grass' ? 3.4 : kind === 'gravel' ? 4.2 : 2.0;
    const nCv = heightToNormal(height, w, h, normalStrength);

    return {
      map: toTexture(window.LD.Scene3D.PBR.THREE, aCv, true, options.anisotropy || 4),
      roughnessMap: toTexture(window.LD.Scene3D.PBR.THREE, rCv, false, options.anisotropy || 4),
      normalMap: toTexture(window.LD.Scene3D.PBR.THREE, nCv, false, options.anisotropy || 4),
      aoMap: toTexture(window.LD.Scene3D.PBR.THREE, aoCv, false, options.anisotropy || 4),
      metalnessMap: toTexture(window.LD.Scene3D.PBR.THREE, metalCv, false, options.anisotropy || 4),
      displacementMap: toTexture(window.LD.Scene3D.PBR.THREE, dispCv, false, options.anisotropy || 4),
      width: w,
      height: h
    };
  }

  function makeTextureSet(THREE, renderer, kind, options) {
    const anisotropy = renderer && renderer.capabilities ? renderer.capabilities.getMaxAnisotropy() : 4;
    const key = kind + '|' + (options.tint || 0xffffff) + '|' + (options.seed || 1) + '|' + Math.min(8, anisotropy) + '|' + (options.repeatY || 1);
    const cached = CACHE.get(key);
    if (cached) return cached;
    const set = generateSet(kind, Object.assign({}, options, { anisotropy: anisotropy }));
    CACHE.set(key, set);
    return set;
  }

  const PBR = {
    enabled: true,
    THREE: null,
    white: null,

    init: function (THREE) {
      this.THREE = THREE;
      if (!this.white) {
        const cv = makeCanvas(1, 1);
        const ctx = cv.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, 1, 1);
        this.white = toTexture(THREE, cv, true, 1);
      }
      return this;
    },

    getAsphalt: function (THREE, renderer, options) {
      this.init(THREE);
      return makeTextureSet(THREE, renderer, 'asphalt', options || {});
    },
    getGrass: function (THREE, renderer, options) {
      this.init(THREE);
      return makeTextureSet(THREE, renderer, 'grass', options || {});
    },
    getConcrete: function (THREE, renderer, options) {
      this.init(THREE);
      return makeTextureSet(THREE, renderer, 'concrete', options || {});
    },
    getGravel: function (THREE, renderer, options) {
      this.init(THREE);
      return makeTextureSet(THREE, renderer, 'gravel', options || {});
    },
    getMetal: function (THREE, renderer, options) {
      this.init(THREE);
      return makeTextureSet(THREE, renderer, 'metal', options || {});
    },

    apply: function (mesh, set, opts) {
      opts = opts || {};
      if (!mesh || !mesh.material || !set) return mesh;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const maps = opts.maps !== false;
      for (const mat of mats) {
        if (!mat || !mat.isMeshStandardMaterial) continue;
        if (maps) {
          mat.map = set.map;
          mat.roughnessMap = set.roughnessMap;
          mat.normalMap = set.normalMap;
          mat.aoMap = set.aoMap || null;
          mat.metalnessMap = set.metalnessMap || null;
          mat.displacementMap = set.displacementMap || null;
          mat.normalScale.set(opts.normalScaleX == null ? 1 : opts.normalScaleX, opts.normalScaleY == null ? 1 : opts.normalScaleY);
          mat.aoMapIntensity = opts.aoMapIntensity != null ? opts.aoMapIntensity : (mat.aoMap ? 1 : 0);
          mat.displacementScale = opts.displacementScale != null ? opts.displacementScale : 0;
          if (opts.repeatX != null || opts.repeatY != null) {
            const rx = opts.repeatX == null ? 1 : opts.repeatX;
            const ry = opts.repeatY == null ? 1 : opts.repeatY;
            if (mat.map) mat.map.repeat.set(rx, ry);
            if (mat.roughnessMap) mat.roughnessMap.repeat.set(rx, ry);
            if (mat.normalMap) mat.normalMap.repeat.set(rx, ry);
            if (mat.aoMap) mat.aoMap.repeat.set(rx, ry);
            if (mat.metalnessMap) mat.metalnessMap.repeat.set(rx, ry);
            if (mat.displacementMap) mat.displacementMap.repeat.set(rx, ry);
          }
        } else {
          mat.map = null;
          mat.roughnessMap = null;
          mat.normalMap = null;
          mat.aoMap = null;
          mat.metalnessMap = null;
          mat.displacementMap = null;
        }
        if (opts.roughness != null) mat.roughness = opts.roughness;
        if (opts.metalness != null) mat.metalness = opts.metalness;
        if (opts.aoMapIntensity != null) mat.aoMapIntensity = opts.aoMapIntensity;
        if (opts.displacementScale != null) mat.displacementScale = opts.displacementScale;
        mat.needsUpdate = true;
      }
      return mesh;
    },

    /* A flat white fallback so the wet-road overlay can always sample a map. */
    whiteTexture: function (THREE) {
      this.init(THREE);
      return this.white;
    }
  };

  LD.Scene3D.PBR = PBR;
})();