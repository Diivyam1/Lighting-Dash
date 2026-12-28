/* Lighting Dash 3D — Three.js scene, lighting, sky, cameras (chase / cockpit / hood). */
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
      this.ready = false;
      this.camPos = { x: 0, y: 4, z: -8 };
      this.camLook = { x: 0, y: 1, z: 0 };
      this.cameraMode = CAM.CHASE;
      this._resizeHandler = () => this.resize();
    }

    async init(customThreeUrl) {
      if (this.ready) return true;
      try {
        const url = customThreeUrl || LD.Sim.CONSTANTS.THREE_CDN_URL;
        const THREE = await import(url);
        this.THREE = THREE;

        this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.12;

        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color('#09041c');
        this.scene.fog = new THREE.FogExp2('#190c33', 0.0022);

        this.camera = new THREE.PerspectiveCamera(68, Math.max(1, window.innerWidth) / Math.max(1, window.innerHeight), 0.12, 1600);

        /* Base atmospheric lighting */
        this.hemi = new THREE.HemisphereLight('#a5b4fc', '#1e1b4b', 0.95);
        this.sun = new THREE.DirectionalLight('#fff1e6', 1.75);
        this.sun.position.set(120, 180, 90);
        this.rim = new THREE.DirectionalLight('#22e3ff', 0.55);
        this.rim.position.set(-90, 60, -110);
        this.scene.add(this.hemi, this.sun, this.rim);

        /* Distant horizon ground plane */
        this.ground = new THREE.Mesh(
          new THREE.PlaneGeometry(3200, 3200),
          new THREE.MeshStandardMaterial({ color: '#0b0820', roughness: 1.0, metalness: 0.0 })
        );
        this.ground.rotation.x = -Math.PI / 2;
        this.ground.position.y = -0.35;
        this.scene.add(this.ground);

        this.resize();
        window.addEventListener('resize', this._resizeHandler);
        this.ready = true;
        return true;
      } catch (err) {
        this.ready = false;
        this.initError = err && err.message ? err.message : String(err);
        return false;
      }
    }

    resize() {
      if (!this.renderer || !this.camera) return;
      const w = Math.max(320, window.innerWidth);
      const h = Math.max(240, window.innerHeight);
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }

    setTrack(trackData) {
      if (!this.ready) return;
      const THREE = this.THREE;
      if (this.trackGroup) {
        this.scene.remove(this.trackGroup);
      }
      const pal = trackData.palette;
      if (pal) {
        this.scene.background = new THREE.Color(pal.skyMid || '#1b0940');
        this.scene.fog = new THREE.FogExp2(pal.fog || '#2a0f4a', 0.0020);
        this.ground.material.color = new THREE.Color(pal.dark.grass || '#0e1530');
        this.hemi.color = new THREE.Color(pal.skyBottom || '#ff2e88');
        this.sun.color = new THREE.Color(pal.sunTop || '#fff1e6');
      }
      this.trackGroup = LD.Scene3D.Track3D.buildMeshes(THREE, trackData);
      this.scene.add(this.trackGroup);
    }

    setCameraMode(mode) {
      this.cameraMode = mode;
      if (this.camera) {
        this.camera.fov = mode === CAM.COCKPIT ? 74 : (mode === CAM.HOOD ? 76 : 66);
        this.camera.updateProjectionMatrix();
      }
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
      const baseGroundY = pose.y - p.height * 0.5;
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
      } else {
        const dist = p.camera.chaseDist || 6.0;
        const h = p.camera.chaseHeight || 2.3;
        const targetX = pose.x - sinY * dist;
        const targetY = baseGroundY + h;
        const targetZ = pose.z - cosY * dist;
        const blend = Math.min(1, dt * 8.5);
        this.camPos.x += (targetX - this.camPos.x) * blend;
        this.camPos.y += (targetY - this.camPos.y) * blend;
        this.camPos.z += (targetZ - this.camPos.z) * blend;

        const lookX = pose.x + sinY * 8;
        const lookY = baseGroundY + (entity.isBike ? 1.0 : 0.9);
        const lookZ = pose.z + cosY * 8;
        this.camLook.x += (lookX - this.camLook.x) * Math.min(1, dt * 14);
        this.camLook.y += (lookY - this.camLook.y) * Math.min(1, dt * 14);
        this.camLook.z += (lookZ - this.camLook.z) * Math.min(1, dt * 14);

        this.camera.position.set(this.camPos.x + sx, this.camPos.y + sy, this.camPos.z + sz);
        this.camera.lookAt(this.camLook.x, this.camLook.y, this.camLook.z);
      }
    }

    render() {
      if (!this.ready) return;
      this.renderer.render(this.scene, this.camera);
    }

    dispose() {
      window.removeEventListener('resize', this._resizeHandler);
      if (this.renderer) this.renderer.dispose();
    }
  }

  LD.Scene3D.SceneManager = SceneManager;
})();
