(function () {
  'use strict';

  window.LD = window.LD || {};
  LD.Scene3D = LD.Scene3D || {};

  const PROFILES = {
    daylight: { contrast: 1.035, saturation: 1.05, temperature: -0.015, shadows: 0.01, highlights: 0.03, vignette: 0.2, grain: 0.007, shadowTint: [0.01, 0.03, 0.08], highlightTint: [0.06, 0.03, -0.01], sharpen: 0.08 },
    goldenHour: { contrast: 1.05, saturation: 1.1, temperature: 0.12, shadows: 0.02, highlights: 0.06, vignette: 0.26, grain: 0.01, shadowTint: [0.05, 0.02, -0.02], highlightTint: [0.12, 0.05, -0.04], sharpen: 0.1 },
    cinematic: { contrast: 1.045, saturation: 1.08, temperature: 0, shadows: 0.02, highlights: 0.04, vignette: 0.32, grain: 0.012, shadowTint: [0.02, 0.05, 0.12], highlightTint: [0.1, 0.05, -0.02], sharpen: 0.12 },
    night: { contrast: 1.08, saturation: 0.96, temperature: -0.06, shadows: 0.04, highlights: 0.02, vignette: 0.38, grain: 0.014, shadowTint: [0.0, 0.02, 0.14], highlightTint: [0.04, 0.06, 0.12], sharpen: 0.14 },
    rain: { contrast: 1.02, saturation: 0.92, temperature: -0.03, shadows: 0.03, highlights: 0.02, vignette: 0.24, grain: 0.01, shadowTint: [0.02, 0.04, 0.1], highlightTint: [0.05, 0.05, 0.08], sharpen: 0.09 },
    motorsport: { contrast: 1.1, saturation: 1.14, temperature: 0.04, shadows: 0, highlights: 0.08, vignette: 0.28, grain: 0.01, shadowTint: [0.0, 0.0, 0.08], highlightTint: [0.14, 0.06, 0.0], sharpen: 0.16 }
  };

  let shader = null;

  function buildShader(T) {
    return {
      uniforms: {
        tDiffuse: { value: null },
        uStrength: { value: 1 },
        uContrast: { value: 1.045 },
        uSaturation: { value: 1.08 },
        uVignette: { value: 0.32 },
        uGrain: { value: 0.012 },
        uShadowTint: { value: new T.Color(0x0b1a2a) },
        uHighlightTint: { value: new T.Color(0xffc58a) },
        uTemperature: { value: 0 },
        uShadows: { value: 0.02 },
        uHighlights: { value: 0.04 },
        uSharpen: { value: 0.12 },
        uTexelSize: { value: new T.Vector2(1 / 1920, 1 / 1080) },
        uTime: { value: 0 }
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform float uStrength;
        uniform float uContrast;
        uniform float uSaturation;
        uniform float uVignette;
        uniform float uGrain;
        uniform float uTemperature;
        uniform float uShadows;
        uniform float uHighlights;
        uniform float uSharpen;
        uniform vec2 uTexelSize;
        uniform float uTime;
        uniform vec3 uShadowTint;
        uniform vec3 uHighlightTint;
        varying vec2 vUv;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        void main() {
          vec4 base = texture2D(tDiffuse, vUv);
          vec3 c = base.rgb;
          vec3 original = c;
          c = (c - 0.18) * uContrast + 0.18;
          float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
          c = mix(vec3(l), c, uSaturation);
          c.r += uTemperature * 0.06;
          c.b -= uTemperature * 0.06;
          vec3 tint = mix(uShadowTint, uHighlightTint, smoothstep(0.12, 0.86, l));
          c += tint * (1.0 - abs(c * 2.0 - 1.0)) * 0.075;
          c = mix(c, c + uShadows * 0.15, (1.0-smoothstep(0.0, 0.45, l)));
          c = mix(c, c + uHighlights * 0.15, smoothstep(0.55, 1.0, l));
          vec2 q = vUv - 0.5;
          float v = 1.0-smoothstep(0.32, 0.86, length(q * vec2(1.0, 1.14)));
          c *= mix(1.0, 0.62 + 0.38 * v, uVignette * 0.9);
          if (uSharpen > 0.0) {
            vec3 n0 = texture2D(tDiffuse, vUv + vec2(uTexelSize.x, 0.0)).rgb;
            vec3 n1 = texture2D(tDiffuse, vUv - vec2(uTexelSize.x, 0.0)).rgb;
            vec3 n2 = texture2D(tDiffuse, vUv + vec2(0.0, uTexelSize.y)).rgb;
            vec3 n3 = texture2D(tDiffuse, vUv - vec2(0.0, uTexelSize.y)).rgb;
            vec3 blur = (n0 + n1 + n2 + n3) * 0.25;
            c = mix(c, c + (c - blur) * uSharpen, 1.0);
          }
          float n = hash21(vUv * vec2(1280.0, 720.0) + fract(uTime) * 17.13);
          c += (n - 0.5) * uGrain;
          vec3 graded = max(c, 0.0);
          gl_FragColor = vec4(mix(original, graded, clamp(uStrength, 0.0, 1.5)), 1.0);
        }
      `
    };
  }

  function createPass(ShaderPassClass) {
    if (!shader) throw new Error('ColorGrading.init() was not called');
    const pass = new ShaderPassClass(shader);
    pass.strength = 1;
    pass.profile = 'cinematic';
    pass.enabled = true;

    pass.setProfile = function (name) {
      const p = PROFILES[name] || PROFILES.cinematic;
      this.profile = name in PROFILES ? name : 'cinematic';
      this.uniforms.uContrast.value = p.contrast;
      this.uniforms.uSaturation.value = p.saturation;
      this.uniforms.uTemperature.value = p.temperature;
      this.uniforms.uShadows.value = p.shadows;
      this.uniforms.uHighlights.value = p.highlights;
      this.uniforms.uVignette.value = p.vignette;
      this.uniforms.uGrain.value = p.grain;
      this.uniforms.uSharpen.value = p.sharpen;
      this.uniforms.uShadowTint.value.setRGB(p.shadowTint[0], p.shadowTint[1], p.shadowTint[2]);
      this.uniforms.uHighlightTint.value.setRGB(p.highlightTint[0], p.highlightTint[1], p.highlightTint[2]);
      return this;
    };

    pass.setStrength = function (value) {
      this.strength = Math.max(0, Math.min(1.5, Number(value) || 0));
      this.uniforms.uStrength.value = this.strength;
      return this;
    };

    pass.setTemperature = function (value) {
      const p = this.uniforms.uTemperature.value;
      this.uniforms.uTemperature.value = Math.max(-0.5, Math.min(0.5, Number(value) || 0));
      return this;
    };

    pass.setShadows = function (value) {
      this.uniforms.uShadows.value = Math.max(-0.5, Math.min(0.5, Number(value) || 0));
      return this;
    };

    pass.setHighlights = function (value) {
      this.uniforms.uHighlights.value = Math.max(-0.5, Math.min(0.5, Number(value) || 0));
      return this;
    };

    pass.setSharpen = function (value) {
      this.uniforms.uSharpen.value = Math.max(0, Math.min(0.5, Number(value) || 0));
      return this;
    };

    pass.setQuality = function (q) {
      const grade = q && q.grade != null ? q.grade : 1;
      this.setStrength(grade);
      if (q && q.gradeProfile) this.setProfile(q.gradeProfile);
      if (q && q.gradeTemperature != null) this.setTemperature(q.gradeTemperature);
      if (q && q.gradeShadows != null) this.setShadows(q.gradeShadows);
      if (q && q.gradeHighlights != null) this.setHighlights(q.gradeHighlights);
      if (q && q.gradeSharpen != null) this.setSharpen(q.gradeSharpen);
      if (q) {
        if (q.id === 'low') {
          this.uniforms.uVignette.value *= 0.7;
          this.uniforms.uGrain.value *= 0.5;
          this.uniforms.uSharpen.value *= 0.5;
        }
        if (q.id === 'ultra') this.uniforms.uSharpen.value += 0.06;
      }
      return this;
    };

    return pass;
  }

  const ColorGrading = {
    init: function (T) {
      shader = buildShader(T);
      return ColorGrading;
    },

    createPass: function (ShaderPassClass) {
      return createPass(ShaderPassClass);
    },

    apply: function (pass, q) {
      if (!pass) return pass;
      pass.enabled = !(q && q.id === 'low');
      pass.setQuality(q);
      if (pass.uniforms && pass.uniforms.uTexelSize && window) {
        pass.uniforms.uTexelSize.value.set(1 / Math.max(1, window.innerWidth), 1 / Math.max(1, window.innerHeight));
      }
      return pass;
    },

    get: function () {
      if (!shader) return null;
      return {
        strength: shader.uniforms.uStrength.value,
        profile: 'cinematic',
        contrast: shader.uniforms.uContrast.value,
        saturation: shader.uniforms.uSaturation.value,
        temperature: shader.uniforms.uTemperature.value,
        shadows: shader.uniforms.uShadows.value,
        highlights: shader.uniforms.uHighlights.value,
        vignette: shader.uniforms.uVignette.value,
        sharpen: shader.uniforms.uSharpen.value
      };
    },

    profiles: Object.keys(PROFILES)
  };

  LD.Scene3D.ColorGrading = ColorGrading;
})();
