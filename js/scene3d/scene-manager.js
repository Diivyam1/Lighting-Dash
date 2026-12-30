/* Lighting Dash 3D — Three.js scene, lighting, sky, cameras (chase / cockpit / hood).
 * Phase 7 upgrade: quality presets, PBR tone mapping, HDR-style environment map,
 * dynamic shadows, reflections, per-track atmosphere and live performance stats.
 */
(function () {
  'use strict';

  window.LD = window.LD || {};
  LD.Scene3D = LD.Scene3D || {};

  const CAM = LD.Sim.CONSTANTS.CAMERA_MODE;

  class SceneManager {
    constructor(canvas) {
      this.canvas = canvas;
      this.THREE = null;
      this.renderer = null;
      this.scene = null;
      this.camera = null;
      this.trackGroup = null;
      this.environment = null;
      this.envRT = null;
      this.ready = false;
      this.boomYaw = null;
      this.cameraMode = CAM.CHASE;
      this.identity = null;
      this.baseExposure = 1.12;
      this.quality = (LD.Scene3D.GraphicsSettings ? LD.Scene3D.GraphicsSettings.resolve() : {
        id: 'high', antialias: true, pixelRatioCap: 1.5, resolutionScale: 1, shadows: true, shadowMapSize: 2048,
        reflections: true, effects: 1, particles: 1, propDensity: 1, fogDensityMul: 1, environmentMap: true
      });
      this._perf = { last: 0, smoothedMs: 16.7, frames: 0, fps: 60 };
      this._resizeHandler = () => this.resize();
    }

    async init(customThreeUrl) {
      if (this.ready) return true;
      try {
        const GS = LD.Scene3D.GraphicsSettings;
        if (GS) GS.init();
        const prefs = GS ? GS.get() : {};
        const quality = GS ? GS.resolve() : this.quality;
        this.quality = quality;

        const url = customThreeUrl || LD.Sim.CONSTANTS.THREE_CDN_URL;
        const THREE = await import(url);
        this.THREE = THREE;

        this.renderer = new THREE.WebGLRenderer({
          canvas: this.canvas,
          antialias: quality.antialias !== false,
          powerPreference: 'high-performance'
        });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality.pixelRatioCap || 1.5) * (quality.resolutionScale || 1));
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.12;
        if ('outputColorSpace' in this.renderer) this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        if (quality.shadows) {
          this.renderer.shadowMap.enabled = true;
          this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        }

        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color('#09041c');
        this.scene.fog = new THREE.FogExp2('#190c33', 0.0022);

        this.camera = new THREE.PerspectiveCamera(68, Math.max(1, window.innerWidth) / Math.max(1, window.innerHeight), 0.12, 1600);

        /* Base atmospheric lighting (PBR-friendly). */
        this.hemi = new THREE.HemisphereLight('#a5b4fc', '#1e1b4b', 0.95);
        this.sun = new THREE.DirectionalLight('#fff1e6', 1.75);
        this.sun.position.set(120, 180, 90);
        this.sun.castShadow = !!quality.shadows;
        this.sun.shadow.mapSize.set(quality.shadowMapSize || 1024, quality.shadowMapSize || 1024);
        this.sun.shadow.camera.near = 1;
        this.sun.shadow.camera.far = 420;
        this.sun.shadow.camera.left = -70;
        this.sun.shadow.camera.right = 70;
        this.sun.shadow.camera.top = 70;
        this.sun.shadow.camera.bottom = -70;
        this.sun.shadow.bias = -0.00035;
        this.sun.shadow.normalBias=.026;
        this.rim = new THREE.DirectionalLight('#22e3ff', 0.55);
        this.rim.position.set(-90, 60, -110);
        this.scene.add(this.sun.target);
        this.scene.add(this.hemi, this.sun, this.rim);

        /* Distant horizon ground plane — PBR asphalt-like base. */
        this.ground = new THREE.Mesh(
          new THREE.PlaneGeometry(3200, 3200),
          new THREE.MeshStandardMaterial({ color: '#0b0820', roughness: 0.85, metalness: 0.05 })
        );
        this.ground.rotation.x = -Math.PI / 2;
        this.ground.position.y = -0.35;
        this.ground.receiveShadow = true;
        this.scene.add(this.ground);

        this.resize();
        window.addEventListener('resize', this._resizeHandler);

        /* Post-processing pipeline: bloom, SSAO, SMAA, HDR output. */
        try {
          const T = this.THREE;
          const base = '../../vendor/addons';
          const [EC, RP, SP, UBP, SSAOP, SMAAP, OP] = await Promise.all([
            import(base + '/postprocessing/EffectComposer.js'),
            import(base + '/postprocessing/RenderPass.js'),
            import(base + '/postprocessing/ShaderPass.js'),
            import(base + '/postprocessing/UnrealBloomPass.js'),
            import(base + '/postprocessing/SSAOPass.js'),
            import(base + '/postprocessing/SMAAPass.js'),
            import(base + '/postprocessing/OutputPass.js'),
          ]);
this.composer = new EC.EffectComposer(this.renderer, new T.WebGLRenderTarget(window.innerWidth, window.innerHeight, { type: T.HalfFloatType, format: T.RGBAFormat }));
this.composer.addPass(new RP.RenderPass(this.scene, this.camera));
          this.OcclusionPass = SSAOP.SSAOPass;
          this._syncOcclusion();
          const bloom = new UBP.UnrealBloomPass(
            new T.Vector2(window.innerWidth, window.innerHeight), 0.5, 0.4, 0.85
          );
          this.composer.addPass(bloom);
          this.bloom = bloom;
          if (LD.Scene3D.ColorGrading) {
            LD.Scene3D.ColorGrading.init(T);
            this.colorGrade = LD.Scene3D.ColorGrading.createPass(SP.ShaderPass);
            this.composer.addPass(this.colorGrade);
          }
          const smaa = new SMAAP.SMAAPass(window.innerWidth, window.innerHeight);
          this.composer.addPass(smaa);
          this.smaa=smaa;
          this.composer.addPass(new OP.OutputPass());
          this._hasComposer = true;
        } catch (e) {
          this._hasComposer = false;
          this._postError = e && e.message ? e.message : String(e);
        }

        this.reflection = LD.Scene3D.PlanarReflection ? new LD.Scene3D.PlanarReflection(this) : null;
        if (this.reflection) this.reflection.setEnabled(false);
        this.detail = null;
        this.bloomUser = this.quality.bloom;

        this.ready = true;
        this.resize();
        this._slowSeconds=0;
        this._prefs = prefs;
        return true;
      } catch (err) {
        this.ready = false;
        this.initError = err && err.message ? err.message : String(err);
        return false;
      }
    }

    _syncOcclusion() {
      if (!this.composer || !this.OcclusionPass) return;
      const q=this.quality;
      const enabled=q.id==='ultra' && q.shadows && q.effects>0;
      if(enabled && !this.ssao) {
        const pass=new this.OcclusionPass(this.scene,this.camera,window.innerWidth,window.innerHeight);
        pass.kernelRadius=8;
        pass.minDistance=.005;
        pass.maxDistance=.1;
        this.composer.insertPass(pass,1);
        this.ssao=pass;
      } else if (!enabled && this.ssao) {
        this.composer.removePass(this.ssao);
        this.ssao.dispose();
        this.ssao=null;
      }
    }

    /* Applies a graphics preset + overrides at runtime. Returns resolved values. */
    applyGraphics(settingsPatch) {
      const GS = LD.Scene3D.GraphicsSettings;
      if (!GS) return this.quality;
      if (settingsPatch) GS.set(settingsPatch);
      const q = GS.resolve();
      this.quality = q;
      this._slowSeconds=0;
      if (!this.ready) return q;
      const T = this.THREE;
      try {
        this._syncOcclusion();
        if (this.renderer.shadowMap) {
          this.renderer.shadowMap.enabled = !!q.shadows;
          this.renderer.shadowMap.needsUpdate = true;
        }
        if (this.sun) {
          this.sun.castShadow = !!q.shadows;
          if (this.sun.shadow.mapSize.x !== q.shadowMapSize) {
            this.sun.shadow.mapSize.set(q.shadowMapSize, q.shadowMapSize);
            if (this.sun.shadow.map) {
              this.sun.shadow.map.dispose();
              this.sun.shadow.map = null;
            }
          }
        }
        if (this.scene) {
          this.scene.traverse(function (o) {
            if (o.isMesh) {
              if (o.material && o.material.isMeshStandardMaterial) {
                o.material.envMapIntensity = q.reflections ? 1.0 : 0.15;
                o.material.needsUpdate = true;
              }
            }
          });
          if (q.shadows) {
            this.scene.traverse(function (o) {
              if (o.isMesh && o.receiveShadow !== undefined) o.receiveShadow = true;
            });
          }
        }
        /* Refresh environment-dependent assets (puddles, props density, env map). */
        if (this.trackData && LD.Scene3D.Environment) {
          this.environment = LD.Scene3D.Environment.apply(this, this.trackData);
        } else if (!q.environmentMap && this.scene) {
          this.scene.environment = null;
          this.identity = this.identity || null;
        }
        if (this.colorGrade) LD.Scene3D.ColorGrading.apply(this.colorGrade, q);
        if (this.bloom) this.bloomUser = q.bloom;
        if (this.reflection) this._syncReflection();
        if (LD.Scene3D.DetailKit && this.trackData) {
          const key = q.id + ':' + q.propDensity + ':' + (q.reflections ? 1 : 0);
          if (this._detailKey !== key) {
            if (this.detail) this.detail.dispose();
            this.detail = LD.Scene3D.DetailKit.build(this, this.trackData, q);
            this._detailKey = key;
          }
        }
        this.resize();
      } catch (err) { /* keep running with current settings */ }
      return q;
    }

    _syncReflection() {
      if (!this.reflection) return;
      const q = this.quality || {};
      this.reflection.setResolutionScale(q.reflectionScale != null ? q.reflectionScale : 0.6);
      this.reflection.setUpdateInterval(q.id === 'low' ? 999 : q.id === 'medium' ? 3 : q.id === 'high' ? 2 : 1);
      this.reflection.setEnabled(q.reflections !== false && (q.effects || 0) > 0 && q.id !== 'low');
      this.reflection.setWetness(this.identity ? this.identity.wetness : 0);
    }

    resize() {
      if (!this.renderer || !this.camera) return;
      const w = Math.max(320, window.innerWidth);
      const h = Math.max(240, window.innerHeight);
      const q = this.quality || {};
      const pr = Math.max(0.5, Math.min(window.devicePixelRatio || 1, q.pixelRatioCap || 1.5) * (q.resolutionScale || 1));
      this.renderer.setPixelRatio(pr);
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      if (this.composer) {
        if (pr!==this.effectivePixelRatio) this.composer.setPixelRatio(pr);
        this.composer.setSize(w,h);
        // Downsample only the wide blur and occlusion buffers. Keep geometry
        // and the final graded image at the selected render resolution.
        const scale=q.id==='ultra'?.8:.65;
        this.bloom?.setSize(Math.ceil(w*pr*scale),Math.ceil(h*pr*scale));
        this.ssao?.setSize(Math.ceil(w*pr*.55),Math.ceil(h*pr*.55));
        if(this.smaa)this.smaa.enabled=q.id!=='medium';
      }
      this.effectivePixelRatio = pr;
      if (this.reflection) this.reflection.resize();
    }

    /* Builds a PMREM environment map from a procedural sky gradient (no external HDR file). */
    _buildEnvMap(identity) {
      const T = this.THREE;
      if (!T || !this.renderer) return null;
      if (this.envRT) {
        this.envRT.dispose();
        this.envRT = null;
      }
      if (!(this.quality && this.quality.environmentMap)) {
        this.scene.environment = null;
        return null;
      }
      try {
        let tex = null;
        if (LD.Scene3D.Environment && LD.Scene3D.Environment.makeSkyTexture) {
          tex = LD.Scene3D.Environment.makeSkyTexture(T, identity);
        }
        if (!tex) {
          const cv = document.createElement('canvas');
          cv.width = 64; cv.height = 32;
          const g = cv.getContext('2d');
          const grd = g.createLinearGradient(0, 0, 0, 32);
          grd.addColorStop(0, identity.skyTop);
          grd.addColorStop(0.55, identity.skyMid);
          grd.addColorStop(1, identity.skyBottom);
          g.fillStyle = grd;
          g.fillRect(0, 0, 64, 32);
          tex = new T.CanvasTexture(cv);
          tex.mapping = T.EquirectangularReflectionMapping;
          tex.colorSpace = T.SRGBColorSpace;
        }
        const pmrem = new T.PMREMGenerator(this.renderer);
        const rt = pmrem.fromEquirectangular(tex);
        this.envRT = rt;
        this.scene.environment = rt.texture;
        if ('environmentIntensity' in this.scene) this.scene.environmentIntensity = 0.85;
        tex.dispose();
        pmrem.dispose();
        return rt.texture;
      } catch (err) {
        this.scene.environment = null;
        return null;
      }
    }

    /* Applies per-circuit atmosphere/identity (called by Environment.apply). */
    applyAtmosphere(identity, quality) {
      if (!this.ready || !identity) return;
      const T = this.THREE;
      this.identity = identity;
      this.quality = quality || this.quality;
      try {
        this.baseExposure = identity.exposure || 1.1;
        this.renderer.toneMappingExposure = this.baseExposure;
        this.scene.background = new T.Color(identity.skyMid || '#1b0940');
        this.scene.fog = new T.FogExp2(identity.fogColor || '#2a0f4a', 0.0020 * (identity.fogDensityMul || 1));
        this.scene.fog.density = 0.0020 * (identity.fogDensityMul || 1) * (this.quality.fogDensityMul || 1);
        this.ground.material.color = new T.Color(identity.hemiGround || '#0e1530');
        this.hemi.color = new T.Color(identity.hemiSky || '#ff86c8');
        this.hemi.groundColor = new T.Color(identity.hemiGround || '#141033');
        this.hemi.intensity = identity.hemiIntensity == null ? 0.95 : identity.hemiIntensity;
        this.sun.color = new T.Color(identity.sunColor || '#fff1e6');
        this.sun.intensity = identity.sunIntensity == null ? 1.8 : identity.sunIntensity;
        this.rim.color = new T.Color(identity.rimColor || '#22e3ff');
        this.rim.intensity = identity.rimIntensity == null ? 0.55 : identity.rimIntensity;
        if (identity.sunPos) {
          this._sunOffset = { x: identity.sunPos[0], y: identity.sunPos[1], z: identity.sunPos[2] };
        }
        this._buildEnvMap(identity);
      } catch (err) { /* atmosphere is best-effort */ }
    }

    setTrack(trackData) {
      if (!this.ready) return;
      const THREE = this.THREE;
      this.trackData = trackData;
      if (this.trackGroup) {
        this.scene.remove(this.trackGroup);
        const owned = new Set();
        this.trackGroup.traverse(o => {
          if(o.isInstancedMesh) owned.add(o);
          if(o.geometry) owned.add(o.geometry);
          if(o.material) owned.add(o.material);
          if(o.material?.map) owned.add(o.material.map);
        });
        for (const resource of owned) resource.dispose();
        this.trackGroup = null;
      }
      if (LD.Scene3D.Environment) LD.Scene3D.Environment.clear(this.scene);
      this.environment = null;

      const pal = trackData && trackData.palette;
      if (pal) {
        this.scene.background = new THREE.Color(pal.skyMid || '#1b0940');
        this.scene.fog = new THREE.FogExp2(pal.fog || '#2a0f4a', 0.0020);
        this.ground.material.color = new THREE.Color(pal.dark.grass || '#0e1530');
        this.hemi.color = new THREE.Color(pal.skyBottom || '#ff2e88');
        this.sun.color = new THREE.Color(pal.sunTop || '#fff1e6');
      }
      this.trackGroup = LD.Scene3D.Track3D.buildMeshes(THREE, trackData, this.renderer);
      this.scene.add(this.trackGroup);

      if (LD.Scene3D.Environment) {
        try {
          this.environment = LD.Scene3D.Environment.apply(this, trackData);
        } catch (err) {
          this.environment = null;
        }
      }

      if (this.reflection) {
        this.reflection.setOverlay(this.trackGroup);
        this._syncReflection();
      }

      if (LD.Scene3D.DetailKit) {
        if (this.detail) this.detail.dispose();
        this.detail = LD.Scene3D.DetailKit.build(this, this.trackData, this.quality);
      }
    }

    setCameraMode(mode) {
      this.cameraMode = mode;
      this.boomYaw = null;
      if (this.camera) {
        const fovBase = this.identity && this.identity.cameraFov ? this.identity.cameraFov : 0;
        this.camera.fov = mode === CAM.COCKPIT ? 74 : (mode === CAM.HOOD ? 76 : (mode === CAM.CINEMATIC ? 58 : (66 + fovBase)));
        this.camera.updateProjectionMatrix();
      }
    }

    // Constrain the whole boom, including the inside of curved barriers.
    // Shift inward along local normals instead of moving through the vehicle.
    _clearBoom(entity,pose,baseY,height,distance,cinematic) {
      const track=this.trackData;
      if(!track?.findNearest || !track.barrierHalfWidth)return 0;
      const eye=this.camera.position;
      const hint=Math.round((entity.progress?.s||0)*track.count/track.length)%track.count;
      let correction=0;
      const probes=cinematic?4:1;
      for(let i=1;i<=probes;i++){
        const t=i/probes;
        const x=pose.x+(eye.x-pose.x)*t,z=pose.z+(eye.z-pose.z)*t;
        const {lat,sample,y}=track.findNearest(x,z,hint);
        const shift=Math.max(0,Math.abs(lat)-track.barrierHalfWidth+.45+.9*t)/t;
        eye.x-=Math.sign(lat)*sample.nx*shift;
        eye.z-=Math.sign(lat)*sample.nz*shift;
        correction+=shift;
        if(i===probes)eye.y=Math.max(eye.y,y+1.55);
      }
      const gap=Math.hypot(eye.x-pose.x,eye.z-pose.z);
      eye.y=Math.max(eye.y,baseY+height+Math.max(0,distance-gap)*.55-1);
      return Math.min(1,correction/2);
    }

    /**
     * Positions camera smoothly for CHASE, COCKPIT or HOOD views, applying impact shake offset.
     */
    updateCamera(entity, pose, shakeOffset, dt) {
      if (!this.ready || !entity || !pose) return;
      const p = entity.profile;
      const sinY = Math.sin(pose.yaw);
      const cosY = Math.cos(pose.yaw);
      const rightX = cosY, rightZ = -sinY;
      const baseGroundY = pose.y - (entity.rideOffset ?? p.height * 0.5);
      const sx = (shakeOffset && shakeOffset.x) || 0;
      const sy = (shakeOffset && shakeOffset.y) || 0;
      const sz = (shakeOffset && shakeOffset.z) || 0;

      if (this.cameraMode === CAM.COCKPIT) {
        const eo = p.camera.eyeOffset || [0, 0.95, 0.1];
        const leanOff = entity.isBike ? Math.sin(pose.roll) * 0.28 : 0;
        const ex = pose.x + rightX * (eo[0] + leanOff) + sinY * eo[2];
        const ey = baseGroundY + eo[1] - (entity.isBike ? (1 - Math.cos(pose.roll)) * 0.22 : 0);
        const ez = pose.z + rightZ * (eo[0] + leanOff) + cosY * eo[2];
        this.camera.position.set(ex + sx * 0.4, ey + sy * 0.4, ez + sz * 0.4);
        this.camera.lookAt(ex + sinY * 32, ey + Math.sin(-pose.pitch) * 6, ez + cosY * 32);
        this.camera.rotation.z += entity.isBike ? -pose.roll * 0.48 : -pose.roll * 0.18;
      } else if (this.cameraMode === CAM.HOOD) {
        const ho = p.camera.hoodOffset || [0, 1.0, 1.2];
        const hx = pose.x + sinY * ho[2];
        const hy = baseGroundY + ho[1];
        const hz = pose.z + cosY * ho[2];
        this.camera.position.set(hx + sx * 0.5, hy + sy * 0.5, hz + sz * 0.5);
        this.camera.lookAt(hx + sinY * 45, hy - 0.5, hz + cosY * 45);
      } else if (this.cameraMode === CAM.CINEMATIC) {
        const dist = (p.camera.chaseDist || 6.0) * 1.6;
        const h = (p.camera.chaseHeight || 2.3) * 1.4;
        const cx = pose.x - sinY * dist + sx * 0.3;
        const cy = baseGroundY + h + sy * 0.3;
        const cz = pose.z - cosY * dist + sz * 0.3;
        this.camera.position.set(cx, cy, cz);
        const blocked=this._clearBoom(entity,pose,baseGroundY,h,dist,true);
        const behind=dist*.3*(1-blocked);
        this.camera.lookAt(pose.x-sinY*behind,baseGroundY+.6,pose.z-cosY*behind);
      } else {
        // Smooth the boom direction, never the vehicle's translation. Otherwise
        // the car recedes by an extra 10 m at speed and clips the lens in reverse.
        const pace=Math.min(1,(entity.dyn?.speedMs||0)/86);
        const dist=(p.camera.chaseDist||6) + pace*.85;
        const h=(p.camera.chaseHeight||2.3) + pace*.28;
        const damp=-Math.expm1(-dt*9);
        if(this.boomYaw==null)this.boomYaw=pose.yaw;
        const delta=pose.yaw-this.boomYaw;
        this.boomYaw=pose.yaw-Math.atan2(Math.sin(delta),Math.cos(delta))*(1-damp);
        const grade=-(entity.roadPitch||0);
        const speedBlend=pace*pace*(3-2*pace);
        const desiredFov=(p.camera.chaseFov||66)+speedBlend*5;
        if(Math.abs(this.camera.fov-desiredFov)>.02) {
          this.camera.fov+=(desiredFov-this.camera.fov)*damp;
          this.camera.updateProjectionMatrix();
        }
        this.camera.position.set(pose.x-Math.sin(this.boomYaw)*dist+sx,
          baseGroundY+h-dist*grade+sy,pose.z-Math.cos(this.boomYaw)*dist+sz);
        const look=(7+pace*4)*(1-this._clearBoom(entity,pose,baseGroundY,h,dist,false));
        this.camera.lookAt(pose.x+sinY*look,baseGroundY+(entity.isBike?1:.9)+grade*look,pose.z+cosY*look);
      }

      /* Keep the shadow-casting sun frustum centred on the player for crisp shadows. */
      if (this.sun) {
        const off = this._sunOffset || { x: 120, y: 180, z: 90 };
        this.sun.position.set(this.camera.position.x + off.x, off.y, this.camera.position.z + off.z);
        this.sun.target.position.set(this.camera.position.x, 0, this.camera.position.z);
        this.sun.target.updateMatrixWorld();
      }
    }

    resetSamples() {
      this._perf = {last:0,smoothedMs:16.7,frames:0,fps:0,total:0,worst:0};
      this._slowSeconds=0;
    }

    // Sample camera visibility only when the developer panel is open.
    visibleObjects() {
      const T=this.THREE;
      const frustum=new T.Frustum().setFromProjectionMatrix(
        new T.Matrix4().multiplyMatrices(this.camera.projectionMatrix,this.camera.matrixWorldInverse));
      let count=0;
      this.scene.traverseVisible(o=>{
        if((o.isMesh||o.isPoints||o.isLine) && this.camera.layers.test(o.layers) &&
           (!o.frustumCulled||frustum.intersectsObject(o)))count++;
      });
      return count;
    }

    // Respond to persistent overload only. Loading gaps and isolated spikes
    // do not change the settings stored for the next race.
    adaptQuality(ms) {
      const q=this.quality;
      if(!q || q.autoOptimize===false || !ms || ms>180)return;
      this._slowSeconds=Math.max(0,(this._slowSeconds||0)+(ms>21?ms:-2*ms)/1000);
      if(this._slowSeconds<3)return;
      this._slowSeconds=0;
      if(q.shadows && this.sun && q.shadowMapSize>1024){
        const size=q.shadowMapSize/2;
        const shadow=this.sun.shadow;
        shadow.mapSize.set(size,size);
        shadow.map?.dispose();shadow.map=null;
        this.quality={...q,shadowMapSize:size};
      }else if(this.reflection?.enabled && this.reflection.updateInterval<3){
        this.reflection.setUpdateInterval(this.reflection.updateInterval+1);
      }else if(q.resolutionScale>.65){
        this.quality={...q,resolutionScale:Math.max(.65,q.resolutionScale-.1)};
        this.resize();
      }
    }

    render() {
      if (!this.ready) return;
      const started=performance.now();
      const info=this.renderer.info;
      info.autoReset=false;
      info.reset();
      this.adaptQuality(this._perf.current||0);
      if(this.bloom)this.bloom.enabled=this.bloomUser>0;
      if (this.reflection) {
        this.reflection.setWetness(this.identity ? this.identity.wetness : 0);
        this.reflection.render();
      }
      if (this._hasComposer && this.composer && this.quality.effects && this.quality.id !== 'low') {
        this.composer.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }
      this.renderMs=performance.now()-started;
      this.frameCalls=info.render.calls;
      this.frameTriangles=info.render.triangles;
      info.autoReset=true;
      /* Lightweight rolling frame-time statistics for the performance overlay. */
      const now = performance.now();
      if (this._perf.last) {
        const ms = Math.max(0.5, now - this._perf.last);
        this._perf.worst=Math.max(this._perf.worst||0,ms);
        this._perf.total=(this._perf.total||0)+ms;
        this._perf.current=ms;
        this._perf.smoothedMs = this._perf.smoothedMs * 0.9 + ms * 0.1;
        this._perf.fps = Math.round(1000 / this._perf.smoothedMs);
      }
      this._perf.last = now;
      this._perf.frames++;
    }

    getPerfStats() {
      const info = this.renderer && this.renderer.info ? this.renderer.info : null;
      const mem = (performance && performance.memory) ? performance.memory : null;
      return {
        fps: this._perf.fps,
        frameMs: Number(this._perf.smoothedMs.toFixed(2)),
        frames: this._perf.frames,
        drawCalls: this.frameCalls||0,
        triangles: this.frameTriangles||0,
        currentMs:this._perf.current||0,
        avgFPS:this._perf.total?1000*(this._perf.frames-1)/this._perf.total:0,
        minFPS:this._perf.worst?1000/this._perf.worst:0,
        renderMs:this.renderMs||0,
        physicsMs:this.physicsMs||0,
        geometries: info ? info.memory.geometries : 0,
        textures: info ? info.memory.textures : 0,
        jsHeapMb: mem ? Number((mem.usedJSHeapSize / 1048576).toFixed(1)) : null,
        pixelRatio: this.effectivePixelRatio || 1,
        preset: this.quality ? this.quality.id : 'high',
        resolutionScale: this.quality ? this.quality.resolutionScale : 1,
        shadows: !!(this.quality && this.quality.shadows),
        reflections: !!(this.quality && this.quality.reflections)
      };
    }

    featureReport() {
      const q = this.quality || {};
      const road = this.trackGroup && this.trackGroup.getObjectByName('Asphalt');
      const apron = this.trackGroup && this.trackGroup.getObjectByName('Apron');
      const roadMat = road && road.material;
      const apronMat = apron && apron.material;
      const overlay = this.trackGroup && this.trackGroup.getObjectByName('WetSheen');
      const volumetric = this.environment && this.environment.volumetric;
      let detailMeshes = 0, detailInstances = 0;
      if (this.detail && this.detail.meshes) {
        this.detail.meshes.forEach((mesh) => {
          detailMeshes++;
          if (mesh.isInstancedMesh) detailInstances += mesh.count;
        });
      }
      return {
        quality: q.id || 'high',
        pbr: {
          asphalt: !!(roadMat && roadMat.normalMap && roadMat.roughnessMap),
          apron: !!(apronMat && apronMat.normalMap && apronMat.roughnessMap),
          normalMap: !!(roadMat && roadMat.normalMap),
          aoMap: !!(roadMat && roadMat.aoMap),
          metalnessMap: !!(roadMat && roadMat.metalnessMap),
          displacementMap: !!(roadMat && roadMat.displacementMap)
        },
        planarReflection: {
          enabled: !!(this.reflection && this.reflection.enabled),
          texture: !!(this.reflection && this.reflection.target),
          wetness: this.reflection ? this.reflection.wetness : 0,
          overlayVisible: !!(overlay && overlay.visible),
          cameraPlaneY: this.reflection ? this.reflection._planeY : 0,
          scale: this.reflection ? this.reflection.resolutionScale : 0,
          updateInterval: this.reflection ? this.reflection.updateInterval : 0,
          resolution: this.reflection && this.reflection.target ?
            [this.reflection.target.width, this.reflection.target.height] : null,
          obliqueClipping: true
        },
        volumetric: {
          enabled: !!(volumetric && volumetric.enabled),
          meshes: volumetric && volumetric.enabled ? (volumetric.patches.length + volumetric.shafts.length + (volumetric.headlightShafts ? volumetric.headlightShafts.length : 0)) : 0
        },
        bloom: {
          strength: this.bloom ? this.bloom.strength : 0,
          user: this.bloomUser != null ? this.bloomUser : null
        },
        colorGrade: {
          enabled: !!(this.colorGrade && this.colorGrade.enabled),
          strength: this.colorGrade ? this.colorGrade.strength : 0,
          profile: this.colorGrade ? this.colorGrade.profile : null
        },
        detail: { meshes: detailMeshes, instances: detailInstances },
        drawCalls: this.getPerfStats().drawCalls
      };
    }

    dispose() {
      window.removeEventListener('resize', this._resizeHandler);
      if (LD.Scene3D.Environment) LD.Scene3D.Environment.clear(this.scene);
      if (this.envRT) this.envRT.dispose();
      if (this.composer) {
        for(const pass of this.composer.passes) pass.dispose?.();
        this.composer.dispose();
      }
      if (this.reflection) this.reflection.dispose();
      if (this.detail) this.detail.dispose();
      if (this.renderer) this.renderer.dispose();
    }
  }

  LD.Scene3D.SceneManager = SceneManager;
})();
