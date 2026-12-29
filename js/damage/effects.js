/* Lighting Dash 3D — Pooled Crash Sparks, Smoke, Debris, Skid Marks & Camera Shake.
 *
 * Manages pre-allocated pools of Three.js meshes/sprites with zero per-frame garbage spikes,
 * persistent fading skid-mark ribbons triggered by skidIntensity > 0.35, camera shake decay,
 * and cooldown-gated crash audio callbacks. Runs cleanly in headless mode when THREE/scene is null.
 */
(function () {
  'use strict';

  window.LD = window.LD || {};
  LD.Damage = LD.Damage || {};

  const GRAVITY = 9.81;

  function clamp(v, lo, hi) {
    if (!Number.isFinite(v)) return 0;
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function safeNum(v, fb) {
    return Number.isFinite(v) ? v : (fb || 0);
  }

  class EffectsSystem {
    /**
     * @param {object} [options]
     * @param {object|null} [options.THREE] - Optional Three.js module.
     * @param {object|null} [options.scene] - Optional Three.js Scene.
     * @param {Function} [options.onCrashAudio] - Callback `(severity, closingSpeed)`.
     * @param {number} [options.audioCooldown=0.14] - Minimum seconds between crash audio triggers.
     */
    constructor(options) {
      options = options || {};
      this.THREE = options.THREE || (typeof window !== 'undefined' ? window.THREE : null);
      this.scene = options.scene || null;
      this.headless = !(this.THREE && this.scene);
      this.onCrashAudio = typeof options.onCrashAudio === 'function' ? options.onCrashAudio : null;
      this.audioCooldown = Math.max(0.05, safeNum(options.audioCooldown, 0.14));
      this._audioTimer = 0;

      /* Camera shake accumulator */
      this.shakeIntensity = 0;
      this._shakeTime = 0;

      /* Pool capacities */
      this.maxSparks = options.maxSparks || 96;
      this.maxSmoke = options.maxSmoke || 64;
      this.maxDebris = options.maxDebris || 40;
      this.maxSkids = options.maxSkids || 180;

      this.sparks = [];
      this.smoke = [];
      this.debris = [];
      this.skids = [];
      this._skidCursor = 0;
      this._lastSkidPos = new Map();

      this._initPools();
    }

    _initPools() {
      const T = this.THREE;
      const canRender = !this.headless;

      let sparkGeo = null, smokeGeo = null, debrisGeo = null, skidGeo = null;
      if (canRender) {
        sparkGeo = new T.BoxGeometry(0.04, 0.04, 0.55);
        smokeGeo = new T.PlaneGeometry(1.0, 1.0);
        debrisGeo = new T.BoxGeometry(0.16, 0.07, 0.22);
        skidGeo = new T.PlaneGeometry(0.26, 1);
        skidGeo.rotateX(-Math.PI * 0.5);
      }

      for (let i = 0; i < this.maxSparks; i++) {
        let mesh = null;
        if (canRender) {
          const mat = new T.MeshBasicMaterial({
            color: i % 2 === 0 ? 0xffd166 : 0xff7b00,
            transparent: true,
            opacity: 0,
            blending: T.AdditiveBlending,
            depthWrite: false
          });
          mesh = new T.Mesh(sparkGeo, mat);
          mesh.visible = false;
          this.scene.add(mesh);
        }
        this.sparks.push({ active: false, life: 0, maxLife: 0.35, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, mesh: mesh });
      }

      let haze;
      if (canRender) {
        // A shared, feathered density mask avoids sharp billboard edges.
        const pixels = new Uint8Array(64*64*4).fill(255);
        for(let i=0;i<4096;i++){
          const x=((i%64)-31.5)/31, y=((i>>6)-31.5)/31;
          const noise=.84+.09*Math.cos(x*13+y*7)+.07*Math.sin(y*16-x*12);
          const density=Math.max(0,1-x*x-y*y);
          pixels[4*i+3]=Math.round(255*density*density*noise);
        }
        haze=new T.DataTexture(pixels,64,64);
        haze.magFilter=haze.minFilter=T.LinearFilter;
        haze.needsUpdate=true;
      }
      for (let i = 0; i < this.maxSmoke; i++) {
        let mesh = null;
        if (canRender) {
          const mat = new T.MeshBasicMaterial({
            color: 0xd1d5db, map: haze,
            transparent: true,
            opacity: 0,
            depthWrite: false,
            side: T.DoubleSide
          });
          mesh = new T.Mesh(smokeGeo, mat);
          mesh.visible = false;
          this.scene.add(mesh);
        }
        this.smoke.push({ active: false, life: 0, maxLife: 1.2, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 0.6, growth: 1.6, baseOpacity: 0.45, mesh: mesh });
      }

      for (let i = 0; i < this.maxDebris; i++) {
        let mesh = null;
        if (canRender) {
          const mat = new T.MeshBasicMaterial({ color: 0x334155 });
          mesh = new T.Mesh(debrisGeo, mat);
          mesh.visible = false;
          this.scene.add(mesh);
        }
        this.debris.push({
          active: false, life: 0, maxLife: 2.0,
          x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
          rx: 0, ry: 0, rz: 0, vrX: 0, vrY: 0, vrZ: 0,
          groundY: 0, mesh: mesh
        });
      }

      let rubber;
      if (canRender) {
        const pixels=new Uint8Array(64*4).fill(255);
        for(let i=0;i<64;i++) {
          const edge=Math.min(1,i/7,(63-i)/7);
          pixels[4*i+3]=Math.round(225*edge*(i%13<2?.52:1));
        }
        rubber=new T.DataTexture(pixels,64,1);
        rubber.magFilter=rubber.minFilter=T.LinearFilter;
        rubber.needsUpdate=true;
      }
      for (let i = 0; i < this.maxSkids; i++) {
        let mesh = null;
        if (canRender) {
          const mat = new T.MeshBasicMaterial({
            color: 0x111111, map: rubber,
            transparent: true,
            opacity: 0,
            depthWrite: false
          });
          mesh = new T.Mesh(skidGeo, mat);
          mesh.visible = false;
          this.scene.add(mesh);
        }
        this.skids.push({ active: false, life: 0, maxLife: 14.0, opacity: 0.55, mesh: mesh });
      }
    }

    _acquire(pool) {
      let oldest = pool[0];
      for (let i = 0; i < pool.length; i++) {
        if (!pool[i].active) return pool[i];
        if (pool[i].life < oldest.life) oldest = pool[i];
      }
      return oldest;
    }

    /**
     * Triggers full impact visuals (sparks, dust/debris, shake, and cooldown-gated crash audio).
     * @param {object} impact - Event from CollisionSystem.resolveAll.
     */
    emitImpact(impact) {
      if (!impact) return;
      const pt = impact.point || { x: 0, y: 0.5, z: 0 };
      const n = impact.normal || { x: 0, y: 1, z: 0 };
      const cs = Math.max(0, safeNum(impact.closingSpeed, 0));
      const sev = impact.severity || 'low';

      let sparkCount = 6;
      let debrisCount = 1;
      let shakeAdd = 0.08;
      if (sev === 'high') {
        sparkCount = 22;
        debrisCount = 8;
        shakeAdd = 0.65;
      } else if (sev === 'medium') {
        sparkCount = 13;
        debrisCount = 4;
        shakeAdd = 0.34;
      }

      this.emitSparks(pt, n, sparkCount, clamp(cs * 0.55, 4, 18));
      this.emitDebris(pt, n, debrisCount, clamp(cs * 0.38, 2.5, 11));
      this.emitSmoke(pt, sev === 'high' ? 4 : 2, { color: 0xcbd5e1, size: sev === 'high' ? 0.9 : 0.55 });
      this.addShake(shakeAdd);

      /* Cooldown-gated crash audio trigger */
      if (this.onCrashAudio && this._audioTimer <= 0) {
        this.onCrashAudio(sev, cs);
        this._audioTimer = this.audioCooldown;
      }
    }

    /**
     * Spawns velocity-oriented additive yellow-orange sparks.
     */
    emitSparks(point, normal, count, speed) {
      const n = count || 8;
      const spd = Math.max(2, safeNum(speed, 8));
      const nx = safeNum(normal && normal.x, 0);
      const ny = safeNum(normal && normal.y, 0.3);
      const nz = safeNum(normal && normal.z, 0);

      for (let i = 0; i < n; i++) {
        const p = this._acquire(this.sparks);
        p.active = true;
        p.maxLife = 0.18 + Math.random() * 0.28;
        p.life = p.maxLife;
        p.x = safeNum(point.x, 0);
        p.y = safeNum(point.y, 0.4);
        p.z = safeNum(point.z, 0);
        const rx = (Math.random() - 0.5) * 1.4;
        const ry = Math.random() * 0.9 + 0.25;
        const rz = (Math.random() - 0.5) * 1.4;
        const vMul = spd * (0.55 + Math.random() * 0.75);
        p.vx = (nx * 0.65 + rx) * vMul;
        p.vy = (ny * 0.4 + ry) * vMul * 0.7;
        p.vz = (nz * 0.65 + rz) * vMul;
        if (p.mesh) {
          p.mesh.visible = true;
          p.mesh.position.set(p.x, p.y, p.z);
          p.mesh.material.opacity = 1;
        }
      }
    }

    /**
     * Spawns dust or engine-smoke billboard plumes that rise, expand, and fade smoothly.
     */
    emitSmoke(point, count, opts) {
      opts = opts || {};
      const n = count || 2;
      const color = opts.color != null ? opts.color : 0xd1d5db;
      const size = safeNum(opts.size, 0.65);
      const baseOpacity = clamp(safeNum(opts.opacity, 0.42), 0.05, 0.9);

      for (let i = 0; i < n; i++) {
        const p = this._acquire(this.smoke);
        p.active = true;
        p.maxLife = 0.75 + Math.random() * 0.85;
        p.life = p.maxLife;
        p.x = safeNum(point.x, 0) + (Math.random() - 0.5) * 0.4;
        p.y = safeNum(point.y, 0.35) + Math.random() * 0.2;
        p.z = safeNum(point.z, 0) + (Math.random() - 0.5) * 0.4;
        p.vx = (Math.random() - 0.5) * 1.4;
        p.vy = 0.9 + Math.random() * 1.5;
        p.vz = (Math.random() - 0.5) * 1.4;
        p.size = size * (0.85 + Math.random() * 0.35);
        p.growth = 1.4 + Math.random() * 0.8;
        p.baseOpacity = baseOpacity;
        if (p.mesh) {
          p.mesh.visible = true;
          p.mesh.material.color.setHex(color);
          p.mesh.material.opacity = baseOpacity;
          p.mesh.position.set(p.x, p.y, p.z);
          p.mesh.scale.set(p.size, p.size, 1);
        }
      }
    }

    /**
     * Ground-hugging tyre smoke: multiple dark, expanding puffs that roll outward
     * behind the driving wheels while the car is slipping hard.
     */
    emitTyreSmoke(x, y, z, yaw, intensity) {
      const amt = clamp(safeNum(intensity, 0), 0, 1);
      if (amt <= 0.12) return;
      const n = 3 + Math.floor(amt * 4);
      for (let i = 0; i < n; i++) {
        const spread = 0.5 + Math.random() * 1.4;
        const lateral = (Math.random() - 0.5) * spread;
        const along = (Math.random() - 0.5) * spread * 1.4;
        const px = safeNum(x, 0) + Math.cos(yaw || 0) * along - Math.sin(yaw || 0) * lateral;
        const pz = safeNum(z, 0) + Math.sin(yaw || 0) * along + Math.cos(yaw || 0) * lateral;
        this.emitSmoke(px, safeNum(y, 0) + 0.18 + Math.random() * 0.45, pz, 2, {
          color: 0x2e333b,
          size: 0.55 + Math.random() * 0.55,
          opacity: 0.16 + amt * 0.28
        });
      }
    }

    /**
     * Dark brake-cloud plume fired from the rear deck under hard deceleration.
     */
    emitBrakeSmoke(x, y, z, intensity) {
      const amt = clamp(safeNum(intensity, 0), 0, 1);
      if (amt <= 0.2) return;
      const n = 2 + Math.floor(amt * 3);
      for (let i = 0; i < n; i++) {
        this.emitSmoke(
          safeNum(x, 0) + (Math.random() - 0.5) * 1.1,
          safeNum(y, 0.5) + Math.random() * 0.9,
          safeNum(z, 0) + (Math.random() - 0.5) * 1.1,
          2,
          { color: 0x3b4048, size: 0.8 + Math.random() * 0.7, opacity: 0.2 + amt * 0.3 }
        );
      }
    }

    /**
     * Spawns spinning debris fragments subject to gravity and ground bounce.
     */
    emitDebris(point, normal, count, speed, groundY) {
      const n = count || 3;
      const spd = Math.max(1.5, safeNum(speed, 6));
      const nx = safeNum(normal && normal.x, 0);
      const nz = safeNum(normal && normal.z, 0);
      const gY = safeNum(groundY, 0);

      for (let i = 0; i < n; i++) {
        const p = this._acquire(this.debris);
        p.active = true;
        p.maxLife = 1.4 + Math.random() * 1.1;
        p.life = p.maxLife;
        p.x = safeNum(point.x, 0);
        p.y = Math.max(gY + 0.15, safeNum(point.y, 0.45));
        p.z = safeNum(point.z, 0);
        p.vx = (nx * 0.5 + (Math.random() - 0.5) * 1.5) * spd;
        p.vy = (0.45 + Math.random() * 0.85) * spd * 0.75;
        p.vz = (nz * 0.5 + (Math.random() - 0.5) * 1.5) * spd;
        p.rx = Math.random() * Math.PI;
        p.ry = Math.random() * Math.PI;
        p.rz = Math.random() * Math.PI;
        p.vrX = (Math.random() - 0.5) * 14;
        p.vrY = (Math.random() - 0.5) * 14;
        p.vrZ = (Math.random() - 0.5) * 14;
        p.groundY = gY + 0.04;
        if (p.mesh) {
          p.mesh.visible = true;
          p.mesh.position.set(p.x, p.y, p.z);
        }
      }
    }

    /**
     * Emits a persistent fading skid-mark quad ribbon when `skidIntensity > 0.35`.
     */
    emitSkidMark(key, x, y, z, yaw, skidIntensity) {
      const intensity = clamp(safeNum(skidIntensity, 0), 0, 1);
      if (intensity <= 0.35) {
        this._lastSkidPos.delete(key);
        return false;
      }

      const prev = this._lastSkidPos.get(key);
      const dist = prev ? Math.hypot(x-prev.x,z-prev.z) : 0;
      if (prev && dist<.54) return false;
      this._lastSkidPos.set(key,{x,y,z});
      if (!prev || dist>2.6) return false;

      const s = this.skids[this._skidCursor];
      this._skidCursor = (this._skidCursor + 1) % this.maxSkids;
      s.active = true;
      s.maxLife = 14.0;
      s.life = s.maxLife;
      s.opacity = 0.14 + intensity * 0.34;

      if (s.mesh) {
        s.mesh.visible = true;
        s.mesh.position.set((x+prev.x)/2,(y+prev.y)/2+.012,(z+prev.z)/2);
        s.mesh.rotation.set(-Math.atan2(y-prev.y,dist),Math.atan2(x-prev.x,z-prev.z),0,'YXZ');
        s.mesh.scale.z=Math.hypot(dist,y-prev.y)+.01;
        s.mesh.material.opacity = s.opacity;
      }
      return true;
    }

    /**
     * Adds impulse or off-road rumble to the camera shake accumulator.
     * @param {number} amount - Shake magnitude (0..1+).
     */
    addShake(amount) {
      const a = Math.max(0, safeNum(amount, 0));
      this.shakeIntensity = clamp(this.shakeIntensity + a, 0, 1.5);
    }

    /**
     * Computes damped camera shake offset and decays the accumulator.
     * @param {number} dt
     * @returns {{ x: number, y: number, z: number, intensity: number }}
     */
    getOffset(dt) {
      const step = clamp(safeNum(dt, 0.016), 0, 0.1);
      this._shakeTime += step * 48;
      if (this.shakeIntensity <= 0.001) {
        this.shakeIntensity = 0;
        return { x: 0, y: 0, z: 0, intensity: 0 };
      }

      const mag = this.shakeIntensity * 0.35;
      const ox = Math.sin(this._shakeTime * 1.13) * mag;
      const oy = Math.cos(this._shakeTime * 1.67) * mag * 0.8;
      const oz = Math.sin(this._shakeTime * 0.79) * mag * 0.45;

      this.shakeIntensity = Math.max(0, this.shakeIntensity - step * (1.8 + this.shakeIntensity * 1.4));
      return { x: ox, y: oy, z: oz, intensity: this.shakeIntensity };
    }

    /**
     * Steps all particle pools, debris bounces, skid fades, and audio cooldown timer.
     * @param {number} dt
     * @param {object} [camera] - Optional Three.js camera for billboard smoke facing.
     */
    update(dt, camera) {
      const step = clamp(safeNum(dt, 0.016), 0, 0.1);
      if (this._audioTimer > 0) this._audioTimer = Math.max(0, this._audioTimer - step);

      /* Sparks */
      for (let i = 0; i < this.sparks.length; i++) {
        const p = this.sparks[i];
        if (!p.active) continue;
        p.life -= step;
        if (p.life <= 0) {
          p.active = false;
          if (p.mesh) p.mesh.visible = false;
          continue;
        }
        p.vy -= GRAVITY * 0.9 * step;
        p.x += p.vx * step;
        p.y += p.vy * step;
        p.z += p.vz * step;
        if (p.y < 0.03) {
          p.y = 0.03;
          p.vy = -p.vy * 0.35;
          p.vx *= 0.75;
          p.vz *= 0.75;
        }
        if (p.mesh) {
          const frac = p.life / p.maxLife;
          p.mesh.position.set(p.x, p.y, p.z);
          p.mesh.lookAt(p.x + p.vx, p.y + p.vy, p.z + p.vz);
          p.mesh.scale.set(1, 1, 0.4 + frac * 1.4);
          p.mesh.material.opacity = frac;
        }
      }

      /* Smoke & Dust plumes */
      for (let i = 0; i < this.smoke.length; i++) {
        const p = this.smoke[i];
        if (!p.active) continue;
        p.life -= step;
        if (p.life <= 0) {
          p.active = false;
          if (p.mesh) p.mesh.visible = false;
          continue;
        }
        p.x += p.vx * step;
        p.y += p.vy * step;
        p.z += p.vz * step;
        p.vx *= Math.max(0, 1 - step * 1.6);
        p.vz *= Math.max(0, 1 - step * 1.6);
        p.size += p.growth * step;
        if (p.mesh) {
          const frac = p.life / p.maxLife;
          p.mesh.position.set(p.x, p.y, p.z);
          p.mesh.scale.set(p.size, p.size, 1);
          const visibility=camera?.position ? clamp((camera.position.distanceTo(p.mesh.position)-.6)/2,0,1) : 1;
          p.mesh.material.opacity = p.baseOpacity * frac * visibility;
          if (camera && camera.quaternion) {
            p.mesh.quaternion.copy(camera.quaternion);
          }
        }
      }

      /* Debris fragments */
      for (let i = 0; i < this.debris.length; i++) {
        const p = this.debris[i];
        if (!p.active) continue;
        p.life -= step;
        if (p.life <= 0) {
          p.active = false;
          if (p.mesh) p.mesh.visible = false;
          continue;
        }
        p.vy -= GRAVITY * step;
        p.x += p.vx * step;
        p.y += p.vy * step;
        p.z += p.vz * step;
        if (p.y < p.groundY) {
          p.y = p.groundY;
          p.vy = Math.abs(p.vy) > 0.6 ? -p.vy * 0.42 : 0;
          p.vx *= 0.72;
          p.vz *= 0.72;
          p.vrX *= 0.68;
          p.vrY *= 0.68;
          p.vrZ *= 0.68;
        }
        p.rx += p.vrX * step;
        p.ry += p.vrY * step;
        p.rz += p.vrZ * step;
        if (p.mesh) {
          p.mesh.position.set(p.x, p.y, p.z);
          p.mesh.rotation.set(p.rx, p.ry, p.rz);
        }
      }

      /* Skid marks fade */
      for (let i = 0; i < this.skids.length; i++) {
        const s = this.skids[i];
        if (!s.active) continue;
        s.life -= step;
        if (s.life <= 0) {
          s.active = false;
          if (s.mesh) s.mesh.visible = false;
          continue;
        }
        if (s.mesh) {
          s.mesh.material.opacity = s.opacity * (s.life / s.maxLife);
        }
      }
    }

    /**
     * Clears all active particles, skids, and shake state.
     */
    clear() {
      const resetPool = function (pool) {
        for (let i = 0; i < pool.length; i++) {
          pool[i].active = false;
          pool[i].life = 0;
          if (pool[i].mesh) pool[i].mesh.visible = false;
        }
      };
      resetPool(this.sparks);
      resetPool(this.smoke);
      resetPool(this.debris);
      resetPool(this.skids);
      this._lastSkidPos.clear();
      this.shakeIntensity = 0;
      this._audioTimer = 0;
    }

    /**
     * Counts currently active pooled items (useful for telemetry/tests).
     */
    getStats() {
      const countActive = function (pool) {
        let c = 0;
        for (let i = 0; i < pool.length; i++) if (pool[i].active) c++;
        return c;
      };
      return {
        headless: this.headless,
        sparks: countActive(this.sparks),
        smoke: countActive(this.smoke),
        debris: countActive(this.debris),
        skids: countActive(this.skids),
        shakeIntensity: this.shakeIntensity
      };
    }
  }

  LD.Damage.EffectsSystem = EffectsSystem;
})();
