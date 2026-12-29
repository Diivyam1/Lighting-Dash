/* Lighting Dash — cinematic color grading post pass.
 *
 * A lightweight ShaderPass inserted after bloom and before SMAA/Output. It
 * provides contrast, saturation, split toning, vignette and film grain while
 * preserving the existing HDR/ACES pipeline.
 */
(function () {
  'use strict';

  window.LD = window.LD || {};
  LD.Scene3D = LD.Scene3D || {};

  let shader = null;

  function buildShader(T) {
    const shadowTint = new T.Color(0x0b1a2a);
    const highlightTint = new T.Color(0xffc58a);
    return {
      uniforms: {
        tDiffuse: { value: null },
        uStrength: { value: 1 },
        uContrast: { value: 1.045 },
        uSaturation: { value: 1.08 },
        uVignette: { value: 0.32 },
        uGrain: { value: 0.012 },
        uShadowTint: { value: shadowTint },
        uHighlightTint: { value: highlightTint },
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
          c = (c - 0.5) * uContrast + 0.5;
          float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
          c = mix(vec3(l), c, uSaturation);
          vec3 tint = mix(uShadowTint, uHighlightTint, smoothstep(0.12, 0.86, l));
          c += tint * (1.0 - abs(c * 2.0 - 1.0)) * 0.075;
          vec2 q = vUv - 0.5;
          float v = smoothstep(0.86, 0.32, length(q * vec2(1.0, 1.14)));
          c *= mix(1.0, 0.62 + 0.38 * v, uVignette * 0.9);
          float n = hash21(vUv * vec2(1280.0, 720.0) + fract(uTime) * 17.13);
          c += (n - 0.5) * uGrain;
          vec3 graded = clamp(c, 0.0, 1.0);
          gl_FragColor = vec4(mix(base.rgb, graded, clamp(uStrength, 0.0, 1.5)), 1.0);
        }
      `
    };
  }

  function createPass(ShaderPassClass) {
    if (!shader) throw new Error('ColorGrading.init() was not called');
    const pass = new ShaderPassClass(shader);
    pass.strength = 1;
    pass.enabled = true;

    pass.setStrength = function (value) {
      this.strength = Math.max(0, Math.min(1.5, Number(value) || 0));
      this.uniforms.uStrength.value = this.strength;
      return this;
    };

    pass.setQuality = function (q) {
      const grade = q && q.grade != null ? q.grade : 1;
      this.setStrength(grade);
      if (q) {
        this.uniforms.uContrast.value = 1.015 + (q.id === 'ultra' ? 0.05 : 0);
        this.uniforms.uSaturation.value = q.id === 'low' ? 0.96 : 1.07;
        this.uniforms.uVignette.value = q.id === 'low' ? 0.18 : 0.34;
        this.uniforms.uGrain.value = q.id === 'low' ? 0.004 : 0.012;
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
      return pass;
    },

    get: function () {
      return {
        strength: shader ? shader.uniforms.uStrength.value : 1,
        contrast: shader ? shader.uniforms.uContrast.value : 1.045,
        saturation: shader ? shader.uniforms.uSaturation.value : 1.08,
        vignette: shader ? shader.uniforms.uVignette.value : 0.34
      };
    }
  };

  LD.Scene3D.ColorGrading = ColorGrading;
})();