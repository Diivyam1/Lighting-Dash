/* Lighting Dash 3D — Non-Destructive Visual Vehicle Damage System.
 *
 * Applies procedural body-panel denting (on cloned BufferGeometries with pristine backups),
 * canvas scuff/scratch textures, flickering/dimmed broken lights, cracked windshield texture
 * swap (> 0.35), cosmetic part detachment callbacks, and motorcycle fairing scuff / tip-over
 * visuals. Safely degrades to a headless descriptor return when Three.js is unavailable.
 */
(function () {
  'use strict';

  window.LD = window.LD || {};
  LD.Damage = LD.Damage || {};

  function clamp01(v) {
    if (!Number.isFinite(v)) return 0;
    return v < 0 ? 0 : (v > 1 ? 1 : v);
  }

  /**
   * Deterministic pseudo-random helper so dents stay stable for a given vertex index.
   */
  function hashFloat(seed) {
    const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
    return (x - Math.floor(x)) * 2 - 1;
  }

  function createCanvasTexture(THREE, drawFn, width, height) {
    if (!THREE || !THREE.CanvasTexture || typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = width || 256;
    canvas.height = height || 256;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    drawFn(ctx, canvas.width, canvas.height);
    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }

  function drawCrackedWindshield(ctx, w, h) {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(180, 220, 245, 0.16)';
    ctx.fillRect(0, 0, w, h);

    /* Radial spiderweb cracks */
    const cx = w * 0.42;
    const cy = h * 0.52;
    ctx.strokeStyle = 'rgba(240, 248, 255, 0.85)';
    ctx.lineWidth = 1.6;
    const spokes = 11;
    for (let i = 0; i < spokes; i++) {
      const ang = (i / spokes) * Math.PI * 2 + hashFloat(i) * 0.25;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      let r = 0;
      for (let s = 1; s <= 4; s++) {
        r += (w * 0.12) + Math.abs(hashFloat(i * 13 + s)) * (w * 0.08);
        const jitter = hashFloat(i * 7 + s * 3) * 0.14;
        ctx.lineTo(cx + Math.cos(ang + jitter) * r, cy + Math.sin(ang + jitter) * r);
      }
      ctx.stroke();
    }

    /* Concentric crack rings */
    ctx.lineWidth = 1.0;
    ctx.strokeStyle = 'rgba(225, 242, 255, 0.58)';
    [0.14, 0.28, 0.44].forEach(function (frac, ri) {
      const rad = Math.min(w, h) * frac;
      ctx.beginPath();
      for (let i = 0; i <= spokes; i++) {
        const ang = (i / spokes) * Math.PI * 2;
        const rr = rad * (0.85 + 0.3 * Math.abs(hashFloat(ri * 31 + i)));
        const px = cx + Math.cos(ang) * rr;
        const py = cy + Math.sin(ang) * rr;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    });
  }

  function drawScuffTexture(ctx, w, h) {
    ctx.clearRect(0, 0, w, h);
    /* Subtle paint-scrape streaks */
    for (let i = 0; i < 28; i++) {
      const y = (i / 28) * h + hashFloat(i * 5) * 6;
      const x0 = Math.abs(hashFloat(i * 11)) * w * 0.4;
      const x1 = x0 + (0.25 + Math.abs(hashFloat(i * 17)) * 0.65) * w;
      ctx.strokeStyle = (i % 3 === 0)
        ? 'rgba(220, 224, 232, 0.42)'
        : 'rgba(24, 28, 36, 0.48)';
      ctx.lineWidth = 1 + Math.abs(hashFloat(i * 19)) * 2.4;
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.lineTo(x1, y + hashFloat(i * 23) * 8);
      ctx.stroke();
    }
  }

  class VisualDamage {
    /**
     * @param {object} [options]
     * @param {object} [options.THREE] - Optional Three.js namespace (defaults to window.THREE).
     * @param {Function} [options.onDetach] - Callback `(descriptor)` when a cosmetic part detaches.
     */
    constructor(options) {
      options = options || {};
      this.THREE = options.THREE || (typeof window !== 'undefined' ? window.THREE : null);
      this.onDetach = typeof options.onDetach === 'function' ? options.onDetach : null;
      this.headless = !this.THREE;
      this._windshieldTex = null;
      this._scuffTex = null;
      this._clock = 0;
    }

    _getWindshieldTexture() {
      if (!this.THREE) return null;
      if (!this._windshieldTex) {
        this._windshieldTex = createCanvasTexture(this.THREE, drawCrackedWindshield, 256, 128);
      }
      return this._windshieldTex;
    }

    _getScuffTexture() {
      if (!this.THREE) return null;
      if (!this._scuffTex) {
        this._scuffTex = createCanvasTexture(this.THREE, drawScuffTexture, 256, 128);
      }
      return this._scuffTex;
    }

    /**
     * Ensures a mesh's BufferGeometry is cloned once and its pristine vertex positions saved.
     * Never mutates shared assets.
     */
    _ensureBackup(mesh, key, backupMap) {
      if (!mesh || !mesh.geometry || !mesh.geometry.attributes || !mesh.geometry.attributes.position) {
        return null;
      }
      if (!backupMap.has(key)) {
        mesh.geometry = mesh.geometry.clone();
        const pos = mesh.geometry.attributes.position;
        backupMap.set(key, new Float32Array(pos.array));
      }
      return backupMap.get(key);
    }

    _dentMesh(mesh, backupPositions, amount, seedOffset) {
      if (!mesh || !backupPositions || !mesh.geometry || !mesh.geometry.attributes.position) return;
      const posAttr = mesh.geometry.attributes.position;
      const arr = posAttr.array;
      const maxDisp = clamp01(amount) * 0.14; /* Subtle realistic dent, max 14 cm */

      for (let i = 0; i < arr.length; i += 3) {
        const bx = backupPositions[i];
        const by = backupPositions[i + 1];
        const bz = backupPositions[i + 2];
        if (maxDisp <= 0.002) {
          arr[i] = bx;
          arr[i + 1] = by;
          arr[i + 2] = bz;
        } else {
          const idx = i / 3 + seedOffset;
          const n = hashFloat(idx);
          const wave = Math.sin(bx * 3.1 + bz * 2.7 + seedOffset) * 0.5 + 0.5;
          const disp = maxDisp * wave * (0.55 + 0.45 * Math.abs(n));
          /* Pull vertices subtly inward toward vehicle center */
          arr[i] = bx - Math.sign(bx || 1) * disp * 0.45;
          arr[i + 1] = by - disp * 0.25;
          arr[i + 2] = bz - Math.sign(bz || 1) * disp * 0.65;
        }
      }
      posAttr.needsUpdate = true;
      if (typeof mesh.geometry.computeVertexNormals === 'function') {
        mesh.geometry.computeVertexNormals();
      }
    }

    _applyScuffOverlay(mesh, key, amount, handle) {
      if (!mesh || !mesh.material) return;
      const tex = this._getScuffTexture();
      if (!tex) return;

      handle._originalMaps = handle._originalMaps || new Map();
      handle._clonedMaterials = handle._clonedMaterials || new Set();
      if (!handle._originalMaps.has(key)) {
        handle._originalMaps.set(key, mesh.material.map || null);
      }

      /* Apply scuff overlay map when panel/fairing is noticeably scuffed */
      if (amount > 0.20) {
        if (!handle._clonedMaterials.has(key) && typeof mesh.material.clone === 'function') {
          mesh.material = mesh.material.clone();
          handle._clonedMaterials.add(key);
        }
        if (mesh.material.roughness != null) {
          mesh.material.roughness = Math.min(1, 0.35 + amount * 0.55);
        }
        mesh.material.userData = mesh.material.userData || {};
        if (amount > 0.35 && !mesh.material.userData._scuffApplied) {
          mesh.material.map = tex;
          mesh.material.needsUpdate = true;
          mesh.material.userData._scuffApplied = true;
        }
      }
    }

    /**
     * Applies current damage state visuals onto a vehicle's meshHandle.
     * Works safely in headless mode (returns descriptor without touching Three.js).
     * @param {object} entity
     * @param {object} meshHandle - Optional Three.js mesh handle `{ bodyPanels, lights, windshield, detachable, fairings, originalPositions, root }`.
     * @param {number} [dt=0.016]
     * @returns {object} Visual state descriptor.
     */
    apply(entity, meshHandle, dt) {
      this._clock += Number.isFinite(dt) ? dt : 0.016;
      const dmg = entity && entity.damage ? entity.damage : null;
      const zones = dmg && dmg.zones ? dmg.zones : {};
      const detached = dmg && Array.isArray(dmg.detachedParts) ? dmg.detachedParts : [];
      const isBike = !!(entity && (entity.isBike || (dmg && dmg.isBike)));
      const fallen = !!(entity && entity.dyn && entity.dyn.fallen);

      const descriptor = {
        headless: this.headless || !meshHandle,
        entityId: entity ? entity.id : null,
        overall: dmg ? dmg.overall : 0,
        dentedPanels: [],
        scuffedPanels: [],
        brokenLights: [],
        windshieldCracked: !isBike && (zones.windshield || 0) > 0.35,
        detachedParts: detached.slice(),
        motoTipped: isBike && fallen
      };

      /* Collect descriptor data regardless of rendering mode */
      Object.keys(zones).forEach(function (zoneName) {
        const val = clamp01(zones[zoneName]);
        if (val > 0.15) {
          if (zoneName.indexOf('headlight') === 0 || zoneName.indexOf('taillight') === 0) {
            descriptor.brokenLights.push({ id: zoneName, severity: val });
          } else if (zoneName.indexOf('Fairing') !== -1 || zoneName.indexOf('Side') !== -1) {
            descriptor.scuffedPanels.push({ id: zoneName, severity: val });
            if (val > 0.25) descriptor.dentedPanels.push({ id: zoneName, severity: val });
          } else if (zoneName.indexOf('Bumper') !== -1 || zoneName === 'hood' || zoneName === 'roof' || zoneName === 'tail') {
            descriptor.dentedPanels.push({ id: zoneName, severity: val });
          }
        }
      });

      /* Handle detachment callbacks even when running headless */
      const detachedTracker = meshHandle
        ? (meshHandle._emittedDetach || (meshHandle._emittedDetach = new Set()))
        : null;

      if (detached.length > 0 && this.onDetach) {
        for (let i = 0; i < detached.length; i++) {
          const partName = detached[i];
          if (detachedTracker && detachedTracker.has(partName)) continue;
          if (detachedTracker) detachedTracker.add(partName);
          const pos = entity && entity.body ? entity.body.position : { x: 0, y: 0.5, z: 0 };
          const vel = entity && entity.body ? entity.body.velocity : { x: 0, y: 0, z: 0 };
          this.onDetach({
            entityId: entity ? entity.id : null,
            part: partName,
            position: { x: pos.x, y: pos.y, z: pos.z },
            velocity: { x: vel.x, y: vel.y + 2.2, z: vel.z }
          });
        }
      }

      if (this.headless || !meshHandle) return descriptor;

      if (!meshHandle.originalPositions) {
        meshHandle.originalPositions = new Map();
      }

      /* 1. Body-panel vertex denting (cars/F1) */
      if (meshHandle.bodyPanels && typeof meshHandle.bodyPanels === 'object') {
        const panelKeys = Object.keys(meshHandle.bodyPanels);
        for (let i = 0; i < panelKeys.length; i++) {
          const key = panelKeys[i];
          const mesh = meshHandle.bodyPanels[key];
          if (!mesh) continue;
          const amount = clamp01(zones[key] || 0);
          if (amount > 0.08) {
            const backup = this._ensureBackup(mesh, 'panel:' + key, meshHandle.originalPositions);
            this._dentMesh(mesh, backup, amount, i * 17 + 1);
            if (key === 'leftSide' || key === 'rightSide') {
              this._applyScuffOverlay(mesh, 'panel:' + key, amount, meshHandle);
            }
          }
        }
      }

      /* 2. Motorcycle fairing scuffs & non-graphic tip-over visual state */
      if (meshHandle.fairings && typeof meshHandle.fairings === 'object') {
        const fairKeys = Object.keys(meshHandle.fairings);
        for (let i = 0; i < fairKeys.length; i++) {
          const key = fairKeys[i];
          const mesh = meshHandle.fairings[key];
          if (!mesh) continue;
          const amount = clamp01(zones[key] || 0);
          if (amount > 0.12) {
            this._applyScuffOverlay(mesh, 'fairing:' + key, amount, meshHandle);
          }
        }
      }
      if (isBike && meshHandle.root && meshHandle.root.rotation) {
        if (fallen) {
          const side = (entity.dyn && entity.dyn.fallSide) ? entity.dyn.fallSide : 1;
          meshHandle.root.rotation.z = side * 1.28;
        } else {
          meshHandle.root.rotation.z = 0;
        }
      }

      /* 3. Broken-light dimming & flicker */
      if (meshHandle.lights && typeof meshHandle.lights === 'object') {
        meshHandle._origLightEmissive = meshHandle._origLightEmissive || new Map();
        const lightKeys = Object.keys(meshHandle.lights);
        for (let i = 0; i < lightKeys.length; i++) {
          const key = lightKeys[i];
          const obj = meshHandle.lights[key];
          if (!obj) continue;
          const mat = obj.material;
          if (!mat || !('emissiveIntensity' in mat)) continue;
          if (!meshHandle._origLightEmissive.has(key)) {
            meshHandle._origLightEmissive.set(key, mat.emissiveIntensity);
          }
          const origIntensity = meshHandle._origLightEmissive.get(key);
          const dmgVal = clamp01(zones[key] || 0);
          if (dmgVal > 0.25) {
            const flicker = Math.sin(this._clock * 32 + i * 5) > 0.35 ? 0.18 : 0.04;
            mat.emissiveIntensity = origIntensity * (dmgVal > 0.72 ? 0.0 : flicker + (1 - dmgVal) * 0.25);
          } else {
            mat.emissiveIntensity = origIntensity;
          }
        }
      }

      /* 4. Cracked windshield procedural texture swap (> 0.35) */
      if (meshHandle.windshield && meshHandle.windshield.material) {
        const wsMesh = meshHandle.windshield;
        if (!meshHandle._origWindshieldMat) {
          meshHandle._origWindshieldMat = {
            map: wsMesh.material.map || null,
            transparent: !!wsMesh.material.transparent,
            opacity: wsMesh.material.opacity != null ? wsMesh.material.opacity : 1
          };
        }
        if (!isBike && (zones.windshield || 0) > 0.35) {
          const crackTex = this._getWindshieldTexture();
          if (crackTex && wsMesh.material.map !== crackTex) {
            wsMesh.material.map = crackTex;
            wsMesh.material.transparent = true;
            wsMesh.material.opacity = Math.min(1, Math.max(0.55, meshHandle._origWindshieldMat.opacity));
            wsMesh.material.needsUpdate = true;
          }
        }
      }

      /* 5. Hide detached cosmetic parts strictly when listed in damage.detachedParts */
      if (meshHandle.detachable && typeof meshHandle.detachable === 'object') {
        const detKeys = Object.keys(meshHandle.detachable);
        for (let i = 0; i < detKeys.length; i++) {
          const key = detKeys[i];
          const partMesh = meshHandle.detachable[key];
          if (partMesh) {
            partMesh.visible = detached.indexOf(key) === -1;
          }
        }
      }

      return descriptor;
    }

    /**
     * Convenience alias for per-frame visual updates.
     */
    update(entity, meshHandle, dt) {
      return this.apply(entity, meshHandle, dt);
    }

    /**
     * Restores pristine BufferGeometry positions, maps, lights, windshield, and detached parts.
     * @param {object} entity
     * @param {object} meshHandle
     */
    repair(entity, meshHandle) {
      if (!meshHandle) return { restored: false, headless: true };

      if (meshHandle._emittedDetach) {
        meshHandle._emittedDetach.clear();
      }

      if (this.headless) {
        return { restored: true, headless: true };
      }

      /* Restore original vertex positions */
      if (meshHandle.originalPositions instanceof Map) {
        const restoreMesh = function (mesh, backupKey) {
          const orig = meshHandle.originalPositions.get(backupKey);
          if (mesh && orig && mesh.geometry && mesh.geometry.attributes && mesh.geometry.attributes.position) {
            const arr = mesh.geometry.attributes.position.array;
            if (arr.length === orig.length) {
              arr.set(orig);
              mesh.geometry.attributes.position.needsUpdate = true;
              if (typeof mesh.geometry.computeVertexNormals === 'function') {
                mesh.geometry.computeVertexNormals();
              }
            }
          }
        };

        if (meshHandle.bodyPanels) {
          Object.keys(meshHandle.bodyPanels).forEach(function (k) {
            restoreMesh(meshHandle.bodyPanels[k], 'panel:' + k);
          });
        }
      }

      /* Restore original maps */
      if (meshHandle._originalMaps instanceof Map) {
        meshHandle._originalMaps.forEach(function (origMap, key) {
          const parts = key.split(':');
          const group = parts[0] === 'panel' ? meshHandle.bodyPanels : meshHandle.fairings;
          const mesh = group && group[parts[1]];
          if (mesh && mesh.material) {
            mesh.material.map = origMap;
            mesh.material.needsUpdate = true;
            if (mesh.material.userData) mesh.material.userData._scuffApplied = false;
          }
        });
      }

      /* Restore light emissive intensities */
      if (meshHandle._origLightEmissive instanceof Map && meshHandle.lights) {
        meshHandle._origLightEmissive.forEach(function (val, k) {
          const obj = meshHandle.lights[k];
          if (obj && obj.material && 'emissiveIntensity' in obj.material) {
            obj.material.emissiveIntensity = val;
          }
        });
      }

      /* Restore windshield */
      if (meshHandle.windshield && meshHandle.windshield.material && meshHandle._origWindshieldMat) {
        meshHandle.windshield.material.map = meshHandle._origWindshieldMat.map;
        meshHandle.windshield.material.transparent = meshHandle._origWindshieldMat.transparent;
        meshHandle.windshield.material.opacity = meshHandle._origWindshieldMat.opacity;
        meshHandle.windshield.material.needsUpdate = true;
      }

      /* Restore visibility of detachable cosmetic parts */
      if (meshHandle.detachable) {
        Object.keys(meshHandle.detachable).forEach(function (k) {
          const partMesh = meshHandle.detachable[k];
          if (partMesh) partMesh.visible = true;
        });
      }

      /* Reset motorcycle upright roll */
      if (meshHandle.root && meshHandle.root.rotation) {
        meshHandle.root.rotation.z = 0;
      }

      return { restored: true, headless: false };
    }
  }

  LD.Damage.VisualDamage = VisualDamage;
})();
