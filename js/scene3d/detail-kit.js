/* Lighting Dash — trackside detail kit.
 *
 * Adds the high-frequency geometry that separates a prototype track from a
 * circuit: tyre walls, marshal flags, floodlight masts, advertising boards,
 * gantry bracing, grandstand railings and road cones. Repeated pieces use
 * instancing so the extra detail stays within a small draw-call budget.
 */
(function () {
  'use strict';

  window.LD = window.LD || {};
  LD.Scene3D = LD.Scene3D || {};

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  class DetailKit {
    constructor(sceneMgr, trackData, quality) {
      this.sceneMgr = sceneMgr;
      this.trackData = trackData;
      this.quality = quality;
      this.T = sceneMgr.THREE;
      this.group = new this.T.Group();
      this.group.name = 'DetailKit';
      this.sceneMgr.scene.add(this.group);
      this.geometries = new Set();
      this.materials = new Set();
      this.meshes = [];
      this.rnd = mulberry32(((trackData.def && trackData.def.seed) || 1) ^ 0x51ed270b);
      this._build();
    }

    _geo(g) { this.geometries.add(g); return g; }
    _mat(m) { this.materials.add(m); return m; }

    _mesh(geo, mat, x, y, z, rx, ry, rz, sx, sy, sz) {
      const m = new this.T.Mesh(this._geo(geo), this._mat(mat));
      m.position.set(x, y, z);
      m.rotation.set(rx || 0, ry || 0, rz || 0);
      if (sx != null) m.scale.set(sx, sy == null ? 1 : sy, sz == null ? 1 : sz);
      m.castShadow = !!(this.quality.shadows && this.quality.propDensity > 0.6);
      m.receiveShadow = !!this.quality.shadows;
      this.group.add(m);
      this.meshes.push(m);
      return m;
    }

    _instanced(name, geo, mat, entries, cast) {
      if (!entries.length) return null;
      const mesh = new this.T.InstancedMesh(this._geo(geo), this._mat(mat), entries.length);
      mesh.name = name;
      mesh.frustumCulled = false;
      mesh.castShadow = !!(cast && this.quality.shadows && this.quality.propDensity > 0.6);
      mesh.receiveShadow = !!this.quality.shadows;
      const dummy = new this.T.Object3D();
      const color = new this.T.Color();
      entries.forEach((entry, i) => {
        dummy.position.set(entry.x, entry.y, entry.z);
        dummy.rotation.set(entry.rx || 0, entry.ry || 0, entry.rz || 0);
        dummy.scale.set(entry.sx == null ? 1 : entry.sx, entry.sy == null ? 1 : entry.sy, entry.sz == null ? 1 : entry.sz);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        if (entry.color != null) mesh.setColorAt(i, color.set(entry.color));
      });
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.instanceMatrix.needsUpdate = true;
      this.group.add(mesh);
      this.meshes.push(mesh);
      return mesh;
    }

    _build() {
      const T = this.T;
      const samples = this.trackData.samples;
      const n = samples.length;
      if (!n) return;
      const bhw = this.trackData.barrierHalfWidth || 12.2;
      const density = Math.max(0.2, this.quality.propDensity || 1);
      if (this.quality.id === 'low' || density < 0.35) return;

      const rubber = this._mat(new T.MeshStandardMaterial({ color: 0x0b0b0e, roughness: 0.95, metalness: 0.04 }));
      const postMat = this._mat(new T.MeshStandardMaterial({ color: 0x1b2430, roughness: 0.55, metalness: 0.65 }));
      const mastMat = this._mat(new T.MeshStandardMaterial({ color: 0x26313d, roughness: 0.42, metalness: 0.8 }));
      const boardMat = this._mat(new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0.15 }));
      const stripMat = this._mat(new T.MeshBasicMaterial({ color: 0xffffff }));
      const coneMat = this._mat(new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 }));
      const reflectorMat = this._mat(new T.MeshBasicMaterial({ color: new T.Color(4.5, 3.4, 1.2) }));

      /* --- Tyre walls on the tightest corners --- */
      const corners = [];
      for (let i = 0; i < n; i++) {
        if (Math.abs(samples[i].curvature) > 0.085) {
          if (!corners.length || i - corners[corners.length - 1] > 3) corners.push(i);
        }
      }
      const tireGeo = new T.TorusGeometry(0.42, 0.17, 6, 12);
      const tireEntries = [];
      corners.forEach((ci, k) => {
        const sp = samples[ci];
        const side = k % 2 === 0 ? -1 : 1;
        const off = bhw + 1.6;
        for (let j = 0; j < 9; j++) {
          const along = (j - 4) * 1.15;
          const yaw = Math.atan2(sp.tx, sp.tz);
          tireEntries.push({
            x: sp.x + sp.nx * side * off + sp.tx * along,
            y: sp.y + 0.42,
            z: sp.z + sp.nz * side * off + sp.tz * along,
            rx: Math.PI / 2,
            ry: yaw + (j % 2 ? 0 : Math.PI / 2),
            sx: 0.9 + this.rnd() * 0.22,
            sy: 0.9 + this.rnd() * 0.22,
            sz: 0.9 + this.rnd() * 0.22
          });
        }
      });
      this._instanced('Tyre walls', tireGeo, rubber, tireEntries, true);

      /* --- Marshal posts and flags --- */
      const postGeo = new T.CylinderGeometry(0.09, 0.13, 2.35, 6);
      const flagGeo = new T.PlaneGeometry(1.05, 1.35);
      const postEntries = [];
      const flagEntries = [];
      const flagColors = [0xff3b5c, 0xffd44e, 0x22e3ff, 0x7cf03d];
      const postCount = Math.max(6, Math.round(n / 14));
      for (let i = 0; i < postCount; i++) {
        const sp = samples[Math.floor((i + 0.5) * n / postCount)];
        const side = i % 2 === 0 ? -1 : 1;
        const off = bhw + 4.2 + (i % 3) * 1.4;
        const x = sp.x + sp.nx * side * off;
        const z = sp.z + sp.nz * side * off;
        const yaw = Math.atan2(sp.tx, sp.tz);
        postEntries.push({ x, y: sp.y + 1.18, z, ry: yaw });
        flagEntries.push({
          x: x + sp.tx * 0.15,
          y: sp.y + 2.25,
          z: z + sp.tz * 0.15,
          ry: yaw,
          color: flagColors[i % flagColors.length]
        });
      }
      this._instanced('Marshal posts', postGeo, postMat, postEntries, false);
      const flagMats = flagColors.map((c) => this._mat(new T.MeshBasicMaterial({ color: c })));
      flagEntries.forEach((entry, i) => {
        const mesh = new T.Mesh(flagGeo, flagMats[i % flagMats.length]);
        mesh.position.set(entry.x, entry.y, entry.z);
        mesh.rotation.y = entry.ry;
        mesh.scale.set(1, 1, 0.18);
        mesh.renderOrder = 2;
        this.group.add(mesh);
        this.meshes.push(mesh);
      });

      /* --- Floodlight masts and heads --- */
      const mastGeo = new T.CylinderGeometry(0.14, 0.22, 9.0, 8);
      const headGeo = new T.BoxGeometry(2.4, 0.42, 1.25);
      const armGeo = new T.BoxGeometry(2.8, 0.12, 0.18);
      const headMat = this._mat(new T.MeshBasicMaterial({ color: new T.Color(3.2, 3.0, 2.5) }));
      const mastEntries = [];
      const headEntries = [];
      const armEntries = [];
      const lightCount = Math.max(8, Math.round(n / 9));
      for (let i = 0; i < lightCount; i++) {
        const sp = samples[Math.floor((i + 0.5) * n / lightCount)];
        const side = i % 2 === 0 ? -1 : 1;
        const off = bhw + 12 + (i % 3) * 3.5;
        const x = sp.x + sp.nx * side * off;
        const z = sp.z + sp.nz * side * off;
        const yaw = Math.atan2(sp.tx, sp.tz);
        mastEntries.push({ x, y: sp.y + 4.5, z, ry: yaw });
        headEntries.push({ x: x + sp.tx * 1.1, y: sp.y + 8.85, z: z + sp.tz * 1.1, ry: yaw });
        armEntries.push({ x: x, y: sp.y + 8.25, z, ry: yaw, sx: 2.9, sy: 0.12, sz: 0.2 });
      }
      this._instanced('Floodlight masts', mastGeo, mastMat, mastEntries, true);
      this._instanced('Floodlight heads', headGeo, headMat, headEntries, false);
      this._instanced('Floodlight arms', armGeo, mastMat, armEntries, false);

      /* --- Advertising boards with emissive led strips --- */
      const boardGeo = new T.BoxGeometry(6.0, 2.35, 0.16);
      const stripGeo = new T.BoxGeometry(6.15, 0.16, 0.22);
      const boardEntries = [];
      const stripEntries = [];
      const boardColors = [0xff3d81, 0x22e3ff, 0xffd44e, 0x7cf03d, 0xb388ff, 0xff8a3d];
      const boardCount = Math.max(10, Math.round(n / 8));
      for (let i = 0; i < boardCount; i++) {
        const sp = samples[Math.floor((i + 0.5) * n / boardCount)];
        const side = i % 2 === 0 ? -1 : 1;
        const off = bhw + 5.2;
        const x = sp.x + sp.nx * side * off;
        const z = sp.z + sp.nz * side * off;
        const yaw = Math.atan2(sp.tx, sp.tz);
        const color = boardColors[i % boardColors.length];
        boardEntries.push({ x, y: sp.y + 1.25, z, ry: yaw, color });
        stripEntries.push({ x, y: sp.y + 2.52, z, ry: yaw, color });
      }
      this._instanced('Advertising boards', boardGeo, boardMat, boardEntries, false);
      this._instanced('Board LED strips', stripGeo, stripMat, stripEntries, false);

      /* --- Cones and small reflectors --- */
      const coneGeo = new T.ConeGeometry(0.32, 0.9, 8);
      const coneEntries = [];
      const reflectorGeo = new T.SphereGeometry(0.09, 6, 5);
      const reflectorEntries = [];
      const coneCount = Math.round(n * 0.7);
      for (let i = 0; i < coneCount; i++) {
        if (this.rnd() < 0.35) continue;
        const sp = samples[Math.floor(this.rnd() * n)];
        const side = this.rnd() < 0.5 ? -1 : 1;
        const off = bhw + 1.2 + this.rnd() * 6;
        const x = sp.x + sp.nx * side * off;
        const z = sp.z + sp.nz * side * off;
        const yaw = this.rnd() * Math.PI;
        coneEntries.push({ x, y: sp.y + 0.42, z, rz: yaw, color: i % 9 === 0 ? 0xf2f5f8 : 0xff6a1f });
        reflectorEntries.push({ x: x + sp.nx * side * 0.65, y: sp.y + 1.08, z: z + sp.nz * side * 0.65 });
      }
      this._instanced('Track cones', coneGeo, coneMat, coneEntries, false);
      this._instanced('Barrel reflectors', reflectorGeo, reflectorMat, reflectorEntries, false);

      /* --- Start/finish gantry bracing and hanging signs --- */
      const s0 = samples[0];
      const yaw = Math.atan2(s0.tx, s0.tz);
      const gantry = new T.Group();
      gantry.position.set(s0.x, s0.y, s0.z);
      gantry.rotation.y = yaw;
      this.group.add(gantry);
      const rhw = this.trackData.roadHalfWidth || 7.5;
      const braceMat = this._mat(new T.MeshStandardMaterial({ color: 0x1b2430, roughness: 0.5, metalness: 0.75 }));
      const gantryBeamGeo = new T.BoxGeometry(1, 1, 1);
      const signMatA = this._mat(new T.MeshBasicMaterial({ color: 0x22e3ff }));
      const signMatB = this._mat(new T.MeshBasicMaterial({ color: 0xff3d81 }));
      for (const side of [-1, 1]) {
        const px = side * (rhw + 1.2);
        for (let k = 0; k < 3; k++) {
          const y = 4.2 + k * 1.05;
          const len = Math.hypot(px, 7 - y);
          const mid = new T.Vector3(px * 0.5, (y + 7) * 0.5, 0);
          const dir = new T.Vector3(px, 7 - y, 0).normalize();
          const brace = new T.Mesh(gantryBeamGeo, braceMat);
          brace.position.copy(mid);
          brace.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir);
          brace.scale.set(0.1, len, 0.1);
          gantry.add(brace);
          this.meshes.push(brace);
        }
        const sign = new T.Mesh(new T.BoxGeometry(2.6, 1.15, 0.12), ksideMat(side));
        sign.position.set(px * 0.62, 6.15, 0);
        gantry.add(sign);
        this.meshes.push(sign);
      }
      function ksideMat(side) { return side > 0 ? signMatA : signMatB; }
      const strip = new T.Mesh(new T.BoxGeometry(rhw * 2 + 2.2, 0.16, 0.24), signMatA);
      strip.position.set(0, 6.62, 0.1);
      gantry.add(strip);
      this.meshes.push(strip);

      /* --- Grandstand railings and roof beams --- */
      const railGeo = new T.BoxGeometry(1, 0.12, 0.12);
      const beamGeo = new T.BoxGeometry(1, 0.18, 0.5);
      const railMat = this._mat(new T.MeshStandardMaterial({ color: 0x26313d, roughness: 0.5, metalness: 0.6 }));
      const standEntries = [];
      const beamEntries = [];
      const standIndices = [(n - 9 + n) % n, (n - 28 + n) % n];
      standIndices.forEach((idx, si) => {
        const sp = samples[idx];
        const side = si === 0 ? -1 : 1;
        const yaw = Math.atan2(sp.tx, sp.tz);
        for (let row = 0; row < 3; row++) {
          const off = bhw + 2.4 + row * 1.25;
          for (let k = 0; k < 7; k++) {
            const along = (k - 3) * 2.1;
            standEntries.push({
              x: sp.x + sp.nx * side * off + sp.tx * along,
              y: sp.y + 1.15 + row * 0.35,
              z: sp.z + sp.nz * side * off + sp.tz * along,
              ry: yaw
            });
          }
        }
        for (let k = 0; k < 5; k++) {
          const along = (k - 2) * 4.2;
          beamEntries.push({
            x: sp.x + sp.nx * side * (bhw + 2.4) + sp.tx * along,
            y: sp.y + 4.9,
            z: sp.z + sp.nz * side * (bhw + 2.4) + sp.tz * along,
            ry: yaw,
            sx: 9.2, sy: 0.18, sz: 0.5
          });
        }
      });
      this._instanced('Stand railings', railGeo, railMat, standEntries, false);
      this._instanced('Stand roof beams', beamGeo, railMat, beamEntries, false);
    }

    dispose() {
      for (const mesh of this.meshes) {
        if (mesh.parent) mesh.parent.remove(mesh);
      }
      this.meshes.length = 0;
      this.geometries.forEach((g) => g.dispose());
      this.materials.forEach((m) => m.dispose());
      this.geometries.clear();
      this.materials.clear();
      if (this.group.parent) this.group.parent.remove(this.group);
    }
  }

  LD.Scene3D.DetailKit = DetailKit;
  LD.Scene3D.DetailKit.build = function (sceneMgr, trackData, quality) {
    if (!sceneMgr || !sceneMgr.THREE || !trackData) return null;
    if (quality && (quality.id === 'low' || (quality.propDensity || 1) < 0.35)) return null;
    try {
      return new DetailKit(sceneMgr, trackData, quality);
    } catch (e) {
      return null;
    }
  };
})();