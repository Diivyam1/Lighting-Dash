/* Lighting Dash — procedural volumetric fog and light shafts.
 *
 * Three low camera-following haze layers give the track depth in rain/dust/
 * snow, while a few additive cones simulate scattering around floodlights.
 * Everything is procedural and disabled on Low settings.
 */
(function () {
  'use strict';

  window.LD = window.LD || {};
  LD.Scene3D = LD.Scene3D || {};

  const VERTEX = `
    varying vec3 vWorld;
    varying vec3 vNormal;
    void main() {
      vec4 world = modelMatrix * vec4(position, 1.0);
      vWorld = world.xyz;
      vNormal = normalize(mat3(modelMatrix) * normal);
      gl_Position = projectionMatrix * viewMatrix * world;
    }
  `;

  const FOG_FRAG = `
    uniform float uTime;
    uniform float uDensity;
    uniform float uOpacity;
    uniform vec3 uCamera;
    uniform vec3 uColor;
    uniform float uGroundY;
    uniform float uHeightFalloff;
    uniform float uFogHeight;
    uniform float uFogNear;
    uniform float uFogFar;
    uniform float uDensityMul;
    uniform float uDaylight;
    varying vec3 vWorld;
    float hash21(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x),
                 mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y);
    }
    float fbm(vec2 p) {
      float v = 0.0, a = 0.5;
      for (int i = 0; i < 4; i++) {
        v += a * noise(p);
        p = mat2(1.62, 1.24, -1.24, 1.62) * p + 5.4;
        a *= 0.5;
      }
      return v;
    }
    void main() {
      vec2 p = vWorld.xz * 0.011 + vec2(uTime * 0.045, uTime * 0.021);
      float n = fbm(p);
      float dist = length(vWorld.xz - uCamera.xz);
      float nearFade = smoothstep(0.0, 28.0, dist);
      float farFade = 1.0 - smoothstep(120.0, 300.0, dist);
      float heightFactor = clamp(1.0 - (vWorld.y - uGroundY) / max(uFogHeight, 0.1), 0.0, 1.0);
      heightFactor = pow(heightFactor, uHeightFalloff);
      float distanceFactor = 1.0 - smoothstep(uFogNear, uFogFar, dist);
      float weather = uDensityMul;
      float a = uDensity * (0.35 + 1.05 * n) * nearFade * farFade * uOpacity *
                heightFactor * distanceFactor * weather * (0.65 + 0.35 * (1.0 - uDaylight));
      gl_FragColor = vec4(uColor, clamp(a, 0.0, 0.72));
    }
  `;

  const SHAFT_FRAG = `
    uniform float uTime;
    uniform float uIntensity;
    uniform vec3 uCamera;
    uniform vec3 uColor;
    varying vec3 vWorld;
    varying vec3 vNormal;
    float hash21(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x),
                 mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y);
    }
    float fbm(vec2 p) {
      float v = 0.0, a = 0.5;
      for (int i = 0; i < 4; i++) {
        v += a * noise(p);
        p = mat2(1.62, 1.24, -1.24, 1.62) * p + 5.4;
        a *= 0.5;
      }
      return v;
    }
    void main() {
      vec3 viewDir = normalize(cameraPosition - vWorld);
      float fres = pow(1.0 - abs(dot(normalize(vNormal), viewDir)), 1.5);
      float dist = length(vWorld - uCamera);
      float fade = smoothstep(0.0, 14.0, dist) * (1.0 - smoothstep(55.0, 240.0, dist));
      float n = fbm(vWorld.xz * 0.035 + vWorld.y * 0.018 + uTime * 0.045);
      float a = uIntensity * fres * (0.35 + 1.0 * n) * fade;
      gl_FragColor = vec4(uColor, clamp(a, 0.0, 0.65));
    }
  `;

  class VolumetricFog {
    constructor(sceneMgr, group, identity, quality) {
      this.sceneMgr = sceneMgr;
      this.group = group;
      this.identity = identity || {};
      this.quality = quality || {};
      this.T = sceneMgr.THREE;
      this.time = 0;
      this.enabled = false;
      this.root = null;
      this.patches = [];
      this.shafts = [];
      this.headlightShafts = [];
      this.fogMaterial = null;
      this.shaftMaterial = null;
      this._build();
      this.setQuality(this.quality);
    }

    _build() {
      const T = this.T;
      if (!T) return;
      this.root = new T.Group();
      this.group.add(this.root);
      const fogColor = new T.Color(this.identity.fogColor || '#2a0f4a');
      const shaftColor = new T.Color(this.identity.rimColor || '#22e3ff').lerp(fogColor, 0.35);
      const density = this.identity.rain ? 0.42 : this.identity.weather === 'dust' ? 0.36 : this.identity.weather === 'snow' ? 0.3 : 0.14;

      this.fogMaterial = new T.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uDensity: { value: density },
          uOpacity: { value: 0.5 },
          uCamera: { value: new T.Vector3() },
          uColor: { value: fogColor },
          uGroundY: { value: 0 },
          uHeightFalloff: { value: 1.2 },
          uFogHeight: { value: 8 },
          uFogNear: { value: 0 },
          uFogFar: { value: 260 },
          uDensityMul: { value: 1 },
          uDaylight: { value: 1 }
        },
        vertexShader: VERTEX,
        fragmentShader: FOG_FRAG,
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        blending: T.NormalBlending
      });

      const patchGeo = new T.PlaneGeometry(260, 260);
      for (let i = 0; i < 3; i++) {
        const patch = new T.Mesh(patchGeo, this.fogMaterial);
        patch.rotation.x = -Math.PI / 2;
        patch.renderOrder = 4;
        patch.frustumCulled = false;
        patch.visible = false;
        this.root.add(patch);
        this.patches.push(patch);
      }

      this.shaftMaterial = new T.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uIntensity: { value: 0.22 },
          uCamera: { value: new T.Vector3() },
          uColor: { value: shaftColor }
        },
        vertexShader: VERTEX,
        fragmentShader: SHAFT_FRAG,
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        blending: T.AdditiveBlending
      });

      const samples = this.sceneMgr.trackData ? this.sceneMgr.trackData.samples : [];
      const count = samples.length;
      if (count > 4) {
        const shaftGeo = new T.CylinderGeometry(0.5, 7.5, 52, 14, 1, true);
        const up = new T.Vector3(0, 1, 0);
        for (let i = 0; i < 5; i++) {
          const idx = Math.floor((i + 0.5) * count / 5);
          const sp = samples[idx];
          const dir = new T.Vector3(-sp.nx * 0.55, -1, -sp.nz * 0.55).normalize();
          const mesh = new T.Mesh(shaftGeo, this.shaftMaterial);
          mesh.position.set(sp.x + sp.nx * 9, sp.y + 11, sp.z + sp.nz * 9);
          mesh.quaternion.setFromUnitVectors(up, dir);
          mesh.frustumCulled = false;
          mesh.visible = false;
          this.root.add(mesh);
          this.shafts.push(mesh);
        }
      }

      const headlightGeo = new T.CylinderGeometry(.15,1.4,18,16,1,true);
      // lookAt orients +Z. Bake the cone axis so the narrow end starts at the lamp.
      headlightGeo.rotateX(-Math.PI/2);
      const headlightMat = new T.ShaderMaterial({
        vertexShader:'varying float along; void main(){along=uv.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader:'varying float along; void main(){float a=.052*pow(along,1.7)*(1.-smoothstep(.94,1.,along));gl_FragColor=vec4(1.,.94,.8,a);}',
        transparent:true, blending:T.AdditiveBlending, depthWrite:false, side:T.FrontSide
      });
      for (let i = 0; i < 2; i++) {
        const mesh = new T.Mesh(headlightGeo, headlightMat);

        mesh.frustumCulled = false;
        mesh.visible = false;
        this.root.add(mesh);
        this.headlightShafts.push(mesh);
      }
    }

    update(dt, cameraPos, motion) {
      this.time += Math.min(0.05, dt || 0.016);
      if (this.fogMaterial) {
        this.fogMaterial.uniforms.uTime.value = this.time;
        this.fogMaterial.uniforms.uCamera.value.copy(cameraPos || { x: 0, y: 0, z: 0 });
        const day = (this.sceneMgr.environment && this.sceneMgr.environment.daylight != null) ? this.sceneMgr.environment.daylight : 1;
        this.fogMaterial.uniforms.uDaylight.value = day;
        const groundY = (this.sceneMgr.trackData && this.sceneMgr.trackData.findNearest && cameraPos)
          ? this.sceneMgr.trackData.findNearest(cameraPos.x, cameraPos.z).y : 0;
        this.fogMaterial.uniforms.uGroundY.value = groundY + 0.7;
        const densityMul = this.identity.rain ? 1.2 : this.identity.weather === 'dust' ? 1.1 : this.identity.weather === 'snow' ? 1.0 : 0.85;
        this.fogMaterial.uniforms.uDensityMul.value = densityMul;
      }
      if (this.shaftMaterial) {
        this.shaftMaterial.uniforms.uTime.value = this.time;
        this.shaftMaterial.uniforms.uCamera.value.copy(cameraPos || { x: 0, y: 0, z: 0 });
      }
      const track = this.sceneMgr.trackData;
      if (!track || !track.findNearest || !track.samples || !track.samples.length) return;
      const nearest = track.findNearest(cameraPos ? cameraPos.x : 0, cameraPos ? cameraPos.z : 0);
      const samples = track.samples;
      const count = samples.length;
      const offsets = [-17, 0, 17];
      for (let i = 0; i < this.patches.length; i++) {
        const idx = ((nearest.index + offsets[i] % count) + count) % count;
        const sp = samples[idx];
        this.patches[i].position.set(sp.x, sp.y + 0.7, sp.z);
        this.patches[i].visible = this.enabled;
      }

      const player = motion && motion.player;
      const day = (this.sceneMgr.environment && this.sceneMgr.environment.daylight != null) ? this.sceneMgr.environment.daylight : 1;
      const showHeadlights = this.enabled && !!player && (day < 0.55 || (this.identity.rain || 0) > 0.5);
      for (const shaft of this.headlightShafts) shaft.visible = showHeadlights;
      if (showHeadlights) {
        const body = player.body;
        const yaw = body.yaw || 0;
        const fx = Math.sin(yaw), fz = Math.cos(yaw);
        const sx = Math.cos(yaw), sz = -Math.sin(yaw);
        for (let i = 0; i < this.headlightShafts.length; i++) {
          const side = i === 0 ? -0.75 : 0.75;
          const baseX = body.position.x + fx * 2.2 + sx * side;
          const baseZ = body.position.z + fz * 2.2 + sz * side;
          const baseY = body.position.y + 0.45;
          const tipX = baseX + fx * 18;
          const tipZ = baseZ + fz * 18;
          const tipY = baseY - 0.35;
          const shaft = this.headlightShafts[i];
          shaft.position.set((baseX + tipX) * 0.5, (baseY + tipY) * 0.5, (baseZ + tipZ) * 0.5);
          shaft.lookAt(tipX, tipY, tipZ);
        }
      }
    }

    setQuality(q) {
      const quality = q || this.quality;
      this.enabled = !!(quality && quality.effects > 0 && quality.id !== 'low' && quality.volumetric !== false);
      if (this.root) this.root.visible = this.enabled;
      if (this.fogMaterial) {
        const density = this.identity.rain ? 0.5 : this.identity.weather === 'dust' ? 0.42 : this.identity.weather === 'snow' ? 0.36 : 0.16;
        this.fogMaterial.uniforms.uDensity.value = density * (quality.effects || 1);
        this.fogMaterial.uniforms.uOpacity.value = 0.38 + 0.22 * (quality.effects || 1);
        this.fogMaterial.uniforms.uHeightFalloff.value = quality.id === 'low' ? 0.8 : quality.id === 'medium' ? 1.0 : 1.2;
        this.fogMaterial.uniforms.uFogHeight.value = quality.id === 'low' ? 5 : quality.id === 'medium' ? 7 : 10;
        this.fogMaterial.uniforms.uFogNear.value = 0;
        this.fogMaterial.uniforms.uFogFar.value = quality.id === 'low' ? 180 : quality.id === 'medium' ? 240 : 320;
        const densityMul = this.identity.rain ? 1.2 : this.identity.weather === 'dust' ? 1.1 : this.identity.weather === 'snow' ? 1.0 : 0.85;
        this.fogMaterial.uniforms.uDensityMul.value = densityMul * (quality.effects || 1);
      }
      if (this.shaftMaterial) {
        this.shaftMaterial.uniforms.uIntensity.value = (this.identity.weather === 'rain' || this.identity.weather === 'dust' ? 0.34 : 0.16) * (quality.effects || 1);
      }
      for (const patch of this.patches) patch.visible = this.enabled;
      for (const shaft of this.shafts) shaft.visible = this.enabled;
    }

    dispose() {
      if (this.fogMaterial) this.fogMaterial.dispose();
      if (this.shaftMaterial) this.shaftMaterial.dispose();
      for (const mesh of this.patches) if (mesh.parent) mesh.parent.remove(mesh);
      for (const mesh of this.shafts) if (mesh.parent) mesh.parent.remove(mesh);
      for (const mesh of this.headlightShafts) if (mesh.parent) mesh.parent.remove(mesh);
      this.headlightShafts = [];
      if (this.root && this.root.parent) this.root.parent.remove(this.root);
      this.root = null;
    }
  }

  LD.Scene3D.VolumetricFog = VolumetricFog;
})();