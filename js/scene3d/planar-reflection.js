/* Lighting Dash — planar reflections for wet surfaces.
 *
 * Renders the scene into a small render target from a camera mirrored across
 * the road plane, then feeds that texture to the wet-road overlay shader. The
 * pass is skipped on low settings and hidden whenever the surface is dry.
 */
(function () {
  'use strict';

  window.LD = window.LD || {};
  LD.Scene3D = LD.Scene3D || {};

  class PlanarReflection {
    constructor(sceneMgr) {
      this.sceneMgr = sceneMgr;
      this.renderer = sceneMgr.renderer;
      this.scene = sceneMgr.scene;
      this.camera = sceneMgr.camera;
      this.T = sceneMgr.THREE;
      this.target = null;
      this.virtualCamera = this.camera ? this.camera.clone() : null;
      this.overlay = null;
      this.road = null;
      this.apron = null;
      this.enabled = false;
      this.wetness = 0;
      this.resolutionScale = 0.6;
      this.updateInterval = 1;
      this.frame = 0;
      this._forceUpdate = true;
      this.tint = new this.T.Color(0xffffff);
      this.hidden = [];
      this._vp = new this.T.Matrix4();
      this._dir = new this.T.Vector3();
      this._mirrored = new this.T.Vector3();
      this._planeY = 0;
      this._allocate();
    }

    _allocate() {
      if (!this.T || !this.renderer) return;
      const w = Math.max(256, Math.min(1024, Math.floor(window.innerWidth * this.resolutionScale)));
      const h = Math.max(144, Math.min(576, Math.floor(window.innerHeight * this.resolutionScale)));
      const options = {
        minFilter: this.T.LinearFilter,
        magFilter: this.T.LinearFilter,
        format: this.T.RGBAFormat,
        type: this.T.HalfFloatType,
        depthBuffer: true,
        stencilBuffer: false
      };
      try {
        this.target = new this.T.WebGLRenderTarget(w, h, options);
      } catch (e) {
        this.target = new this.T.WebGLRenderTarget(w, h, Object.assign({}, options, { type: this.T.UnsignedByteType }));
      }
      this.target.texture.wrapS = this.target.texture.wrapT = this.T.ClampToEdgeWrapping;
      this.target.texture.minFilter = this.T.LinearFilter;
      this.target.texture.magFilter = this.T.LinearFilter;
      this.target.texture.needsUpdate = true;
    }

    resize() {
      if (!this.target) return;
      const w = Math.max(256, Math.min(1024, Math.floor(window.innerWidth * this.resolutionScale)));
      const h = Math.max(144, Math.min(576, Math.floor(window.innerHeight * this.resolutionScale)));
      this.target.setSize(w, h);
    }

    setResolutionScale(value) {
      const v = Number(value);
      this.resolutionScale = Math.max(0.25, Math.min(1, Number.isFinite(v) && v > 0 ? v : 0.6));
      if (this.target) this.resize();
    }

    setUpdateInterval(value) {
      const v = Math.floor(Number(value));
      this.updateInterval = Number.isFinite(v) && v > 0 ? v : 1;
    }

    setOverlay(trackGroup) {
      const find = (name) => trackGroup && trackGroup.getObjectByName ? trackGroup.getObjectByName(name) : null;
      this.overlay = find('WetSheen');
      this.road = find('Asphalt');
      this.apron = find('Apron');
      if (this.overlay && this.overlay.material && this.overlay.material.uniforms) {
        this.overlay.material.uniforms.tReflection.value = this.target ? this.target.texture : null;
        this.overlay.material.uniforms.uReflectionVP.value.copy(this._vp);
      }
    }

    setWetness(value) {
      if(this.wetness<=.02 && value>.02)this._forceUpdate=true;
      this.wetness = Math.max(0, Math.min(1, Number(value) || 0));
      this._syncOverlay();
    }

    setEnabled(value) {
      this.enabled = !!value;
      if (this.enabled) this._forceUpdate = true;
      this._syncOverlay();
    }

    _syncOverlay() {
      if (!this.overlay) return;
      this.overlay.visible = this.enabled && this.wetness > 0.02;
      const u=this.overlay.material.uniforms;
      u.uWetness.value=this.wetness;
      u.uRain.value=this.sceneMgr.identity?.rain||0;
      u.uTime.value=performance.now()*.001;
    }

    _applyObliqueClip() {
      const T = this.T;
      if (!T || !this.virtualCamera || !this.virtualCamera.projectionMatrix) return;
      const plane = new T.Plane(new T.Vector3(0, 1, 0), -this._planeY);
      plane.applyMatrix4(this.virtualCamera.matrixWorldInverse);
      const clipPlane = new T.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      const p = this.virtualCamera.projectionMatrix;
      const q = new T.Vector4(
        (Math.sign(clipPlane.x) + p.elements[8]) / p.elements[0],
        (Math.sign(clipPlane.y) + p.elements[9]) / p.elements[5],
        -1,
        (1 + p.elements[10]) / p.elements[14]
      );
      clipPlane.multiplyScalar(2 / clipPlane.dot(q));
      p.elements[2] = clipPlane.x;
      p.elements[6] = clipPlane.y;
      p.elements[10] = clipPlane.z + 1 - 0.003;
      p.elements[14] = clipPlane.w;
    }

    _updateCamera() {
      const cam = this.camera;
      const track = this.sceneMgr.trackData;
      let roadY = 0;
      if (track && track.findNearest) {
        const nearest = track.findNearest(cam.position.x, cam.position.z);
        roadY = nearest.y;
      }
      this._planeY = roadY + 0.06;
      this._mirrored.copy(cam.position);
      this._mirrored.y = 2 * this._planeY - cam.position.y;
      this.camera.getWorldDirection(this._dir);
      this._dir.y = -this._dir.y;
      const target = this._mirrored.clone().addScaledVector(this._dir, 10);
      this.virtualCamera.position.copy(this._mirrored);
      this.virtualCamera.up.set(0, -1, 0);
      this.virtualCamera.lookAt(target);
      this.virtualCamera.fov = cam.fov;
      this.virtualCamera.near = cam.near;
      this.virtualCamera.far = cam.far;
      this.virtualCamera.aspect = cam.aspect;
      this.virtualCamera.updateProjectionMatrix();
      this.virtualCamera.updateMatrixWorld();
      this._applyObliqueClip();
      this._vp.multiplyMatrices(this.virtualCamera.projectionMatrix, this.virtualCamera.matrixWorldInverse);
      if (this.overlay && this.overlay.material && this.overlay.material.uniforms) {
        this.overlay.material.uniforms.uReflectionVP.value.copy(this._vp);
      }
    }

    render() {
      if (!this.overlay?.visible || !this.enabled || !this.target || !this.sceneMgr.ready) return;
      const q = this.sceneMgr.quality;
      if (!q || q.id === 'low' || q.reflections === false || (q.effects || 0) <= 0) return;
      this.frame++;
      if (!this._forceUpdate && this.updateInterval > 1 && this.frame % this.updateInterval !== 0) return;
      this._forceUpdate = false;
      this._updateCamera();
      const hidden = [];
      const hide = (obj) => {
        if (obj && obj.visible) {
          hidden.push([obj, true]);
          obj.visible = false;
        }
      };
      hide(this.overlay);
      hide(this.road);
      hide(this.apron);
      hide(this.sceneMgr.ground);
      const shadows=this.renderer.shadowMap;
      const previous=shadows.autoUpdate;
      if(this.sceneMgr.sun?.shadow.map)shadows.autoUpdate=false;
      try {
        this.renderer.setRenderTarget(this.target);
        this.renderer.clear();
        this.renderer.render(this.scene, this.virtualCamera);
      } catch (e) {
        this.setEnabled(false);
      } finally {
        shadows.autoUpdate=previous;
        for (const pair of hidden) pair[0].visible = pair[1];
        this.renderer.setRenderTarget(null);
      }
    }

    dispose() {
      if (this.target) {
        this.target.dispose();
        this.target = null;
      }
    }
  }

  LD.Scene3D.PlanarReflection = PlanarReflection;
})();