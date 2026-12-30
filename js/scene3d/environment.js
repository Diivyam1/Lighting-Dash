/* Lighting Dash — Phase 7 environment, track identity, weather and trackside life.
 *
 * Builds per-circuit atmosphere and set dressing on top of the base road mesh:
 *   Neon Bay      — neon city lighting, skyline towers, signs, reflections
 *   Aurora Coast  — ocean plane, dawn sun, trees, grandstand
 *   Sunset Ridge  — mountain props, trees, rocks, warm low sun
 *   Midnight City — rain, wet asphalt, puddles, illuminated buildings, pit lane
 *   Red Mesa      — desert rock, dust particles, cacti-like scrub
 *   Glacier Pass  — snow particles, ice shards, cold fog, grandstand
 *
 * All geometry here is original procedural set dressing, not manufacturer data.
 */
(function () {
  'use strict';

  window.LD = window.LD || {};
  LD.Scene3D = LD.Scene3D || {};

  const IDENTITIES = {
    'neon-bay': {
      id: 'neon-bay', label: 'Neon Bay',
      skyTop: '#04010d', skyMid: '#1b0940', skyBottom: '#ff2e88',
      fogColor: '#2a0f4a', fogDensityMul: 1.0,
      sunColor: '#ffe08a', sunIntensity: 1.9, hemiSky: '#ff86c8', hemiGround: '#141033', hemiIntensity: 0.95,
      rimColor: '#22e3ff', rimIntensity: 0.7, exposure: 1.12,
      weather: 'none', wetness: 0.25, rain: 0, crowd: 0.5, pit: 0.2,
      props: { city: true, neon: true, grandstand: true, spectators: true, pit: true, trees: false, rocks: false, ice: false, ocean: false, scrub: false },
      sunPos: [120, 170, 90], particleColor: '#9ad8ff'
    },
    'aurora-coast': {
      id: 'aurora-coast', label: 'Aurora Coast',
      skyTop: '#1b2a6b', skyMid: '#b64b8c', skyBottom: '#ffd6a1',
      fogColor: '#d98aa0', fogDensityMul: 0.9,
      sunColor: '#ffe2b8', sunIntensity: 2.2, hemiSky: '#9fb4ff', hemiGround: '#3a2c5c', hemiIntensity: 0.9,
      rimColor: '#ffb37a', rimIntensity: 0.45, exposure: 1.08,
      weather: 'none', wetness: 0.15, rain: 0, crowd: 0.55, pit: 0.25,
      props: { city: false, neon: false, grandstand: true, spectators: true, pit: true, trees: true, rocks: true, ice: false, ocean: true, scrub: false },
      sunPos: [-140, 95, 140], particleColor: '#ffe7c2'
    },
    'sunset-ridge': {
      id: 'sunset-ridge', label: 'Sunset Ridge',
      skyTop: '#161a5c', skyMid: '#7a2e8c', skyBottom: '#ffa25e',
      fogColor: '#8a3f6e', fogDensityMul: 0.95,
      sunColor: '#ffc78a', sunIntensity: 2.1, hemiSky: '#ff9a76', hemiGround: '#241426', hemiIntensity: 0.85,
      rimColor: '#ffd166', rimIntensity: 0.5, exposure: 1.1,
      weather: 'none', wetness: 0.1, rain: 0, crowd: 0.35, pit: 0.15,
      props: { city: false, neon: false, grandstand: true, spectators: true, pit: false, trees: true, rocks: true, ice: false, ocean: false, scrub: false },
      sunPos: [170, 70, -120], particleColor: '#ffd9a8'
    },
    'midnight-city': {
      id: 'midnight-city', label: 'Midnight City',
      skyTop: '#020617', skyMid: '#0b2a4a', skyBottom: '#22d3ee',
      fogColor: '#0a2a3d', fogDensityMul: 1.12,
      sunColor: '#7dd3fc', sunIntensity: 1.15, hemiSky: '#38bdf8', hemiGround: '#0b1a2a', hemiIntensity: 0.85,
      rimColor: '#22e3ff', rimIntensity: 0.75, exposure: 1.05,
      weather: 'rain', wetness: 0.9, rain: 1, crowd: 0.4, pit: 0.3,
      props: { city: true, neon: true, grandstand: true, spectators: true, pit: true, trees: false, rocks: false, ice: false, ocean: false, scrub: false },
      sunPos: [-80, 140, 60], particleColor: '#bfefff'
    },
    'red-mesa': {
      id: 'red-mesa', label: 'Red Mesa',
      skyTop: '#3a1c3a', skyMid: '#c0543f', skyBottom: '#ffcf7a',
      fogColor: '#c98a5a', fogDensityMul: 1.05,
      sunColor: '#ffe0a3', sunIntensity: 2.35, hemiSky: '#ffb37a', hemiGround: '#4a2a1a', hemiIntensity: 0.9,
      rimColor: '#ff9a5a', rimIntensity: 0.4, exposure: 1.12,
      weather: 'dust', wetness: 0.05, rain: 0, crowd: 0.25, pit: 0.1,
      props: { city: false, neon: false, grandstand: true, spectators: true, pit: false, trees: false, rocks: true, ice: false, ocean: false, scrub: true },
      sunPos: [150, 120, 80], particleColor: '#e8b27a'
    },
    'glacier-pass': {
      id: 'glacier-pass', label: 'Glacier Pass',
      skyTop: '#041226', skyMid: '#0e3d6b', skyBottom: '#8fe3ff',
      fogColor: '#7fb8d8', fogDensityMul: 1.15,
      sunColor: '#e0f7ff', sunIntensity: 2.0, hemiSky: '#9bd7ff', hemiGround: '#17324a', hemiIntensity: 1.0,
      rimColor: '#7dd3fc', rimIntensity: 0.55, exposure: 1.02,
      weather: 'snow', wetness: 0.45, rain: 0, crowd: 0.3, pit: 0.15,
      props: { city: false, neon: false, grandstand: true, spectators: true, pit: true, trees: true, rocks: true, ice: true, ocean: false, scrub: false },
      sunPos: [-110, 150, -90], particleColor: '#ffffff'
    }
  };

  const THEME_FALLBACK = {
    night: 'neon-bay', dawn: 'aurora-coast', sunset: 'sunset-ridge',
    dusk: 'midnight-city', desert: 'red-mesa', glacier: 'glacier-pass'
  };

  function hex(c) { return (typeof c === 'string' && c.charAt(0) === '#') ? c : '#888888'; }
  function rand(seed) {
    let s = seed % 2147483647;
    if (s <= 0) s += 2147483646;
    return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  }

  function makeSkyTexture(THREE, id) {
    try {
      const cv = document.createElement('canvas');
      cv.width = 256; cv.height = 128;
      const ctx = cv.getContext('2d');
      const g = ctx.createLinearGradient(0, 0, 0, 128);
      g.addColorStop(0, id.skyTop);
      g.addColorStop(0.55, id.skyMid);
      g.addColorStop(1, id.skyBottom);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 128);
      /* soft horizon glow */
      const rg = ctx.createRadialGradient(128, 92, 4, 128, 92, 90);
      rg.addColorStop(0, 'rgba(255,255,255,0.36)');
      rg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, 256, 128);
      // Place hard highlights at the horizon for gloss and clearcoat reflections.
      const sample=rand(83);
      ctx.fillStyle='#182535';
      ctx.fillRect(0,66,256,62);
      for(let x=0;x<256;x+=5) {
        const height=sample()*(id.props.city?17:5);
        ctx.fillStyle='#202938';
        ctx.fillRect(x,66-height,5,height);
        ctx.fillStyle=sample()>.42?'#dbecff':'#ffd598';
        ctx.fillRect(x,64-height,3,1);
      }
      // Broken bands reflect along curved panels without a second live camera.
      ctx.fillStyle=id.rain?'rgba(205,222,238,.37)':'rgba(255,246,229,.56)';
      for(const [x,y,w,h] of [[6,34,43,4],[68,41,14,3],[115,26,53,7],[197,44,31,3]])
        ctx.fillRect(x,y,w,h);
      const tex = new THREE.CanvasTexture(cv);
      tex.mapping = THREE.EquirectangularReflectionMapping;
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    } catch (e) { return null; }
  }

  function wrapRain(x){return x-46*Math.floor((x+23)/46);}
  const Environment = {
    IDENTITIES: IDENTITIES,
    current: null,

    identityFor: function (trackDef) {
      if (trackDef && IDENTITIES[trackDef.id]) return IDENTITIES[trackDef.id];
      const themeId = trackDef && THEME_FALLBACK[trackDef.theme];
      return IDENTITIES[themeId] || IDENTITIES['neon-bay'];
    },

    clear: function (scene) {
      const cur = this.current;
      if (cur && cur.group && cur.group.parent) {
        cur.group.parent.remove(cur.group);
        const textures = new Set();
        cur.group.traverse(function (o) {
          if (o.material?.map) textures.add(o.material.map);
          if (o.material?.emissiveMap) textures.add(o.material.emissiveMap);
          if (o.isInstancedMesh) o.dispose();
          if (o.geometry && o.geometry.dispose) o.geometry.dispose();
          if (o.material && o.material.dispose) o.material.dispose();
        });
        for(const texture of textures) texture.dispose();
      }
      this.current = null;
    },

    /* Builds atmosphere, set dressing, weather and returns a live environment handle. */
    apply: function (sceneMgr, trackData) {
      const THREE = sceneMgr.THREE;
      if (!THREE || !sceneMgr.scene) return null;
      const quality = sceneMgr.quality || { propDensity: 1, particles: 1, effects: 1, reflections: true, shadows: true };
      this.clear(sceneMgr.scene);

      const base = this.identityFor(trackData && trackData.def);
      const identity = LD.Weather ? LD.Weather.configure(base) : base;
      const group = new THREE.Group();
      group.name = 'environment-' + identity.id;
      sceneMgr.scene.add(group);

      /* Atmosphere + env map (handled by SceneManager). */
      if (sceneMgr.applyAtmosphere) sceneMgr.applyAtmosphere(identity, quality);

      const samples = (trackData && trackData.samples) || [];
      const n = samples.length;
      const density = Math.max(0.2, quality.propDensity || 1);
      const rnd = rand((trackData && trackData.def && trackData.def.seed) || 1234);
      const bhw = (trackData && trackData.barrierHalfWidth) || 12.2;
      const rhw = (trackData && trackData.roadHalfWidth) || 7.5;
      const env = { group, identity, weather: null, puddles: [], trackData };

      const pbr = LD.Scene3D.PBR;
      const pbrReady = !!(pbr && pbr.enabled);
      let concreteSet = null, metalSet = null, grassSet = null;
      if (pbrReady) {
        const pbrSeed = (trackData && trackData.def && trackData.def.seed) || 1;
        try { concreteSet = pbr.getConcrete(THREE, sceneMgr.renderer, { tint: 0xffffff, seed: pbrSeed + 101 }); } catch (e) { concreteSet = null; }
        try { metalSet = pbr.getMetal(THREE, sceneMgr.renderer, { tint: 0xffffff, seed: pbrSeed + 211 }); } catch (e) { metalSet = null; }
        try { grassSet = pbr.getGrass(THREE, sceneMgr.renderer, { tint: 0xffffff, seed: pbrSeed + 307 }); } catch (e) { grassSet = null; }
      }
      function surface(mat, set, normalScale) {
        if (!mat || !set) return;
        mat.map = set.map;
        mat.roughnessMap = set.roughnessMap;
        mat.normalMap = set.normalMap;
        mat.aoMap = set.aoMap || null;
        mat.metalnessMap = set.metalnessMap || null;
        mat.displacementMap = set.displacementMap || null;
        mat.normalScale.set(normalScale == null ? 1 : normalScale, normalScale == null ? 1 : normalScale);
        mat.aoMapIntensity = mat.aoMap ? 1 : 0;
        mat.displacementScale = mat.displacementMap ? 0.035 : 0;
        mat.map.repeat.set(1, 1);
        mat.roughnessMap.repeat.set(1, 1);
        mat.normalMap.repeat.set(1, 1);
        if (mat.aoMap) mat.aoMap.repeat.set(1, 1);
        if (mat.metalnessMap) mat.metalnessMap.repeat.set(1, 1);
        if (mat.displacementMap) mat.displacementMap.repeat.set(1, 1);
        mat.needsUpdate = true;
      }

      const addBox = function (w, h, d, color, x, y, z, opts) {
        opts = opts || {};
        const mat = new THREE.MeshStandardMaterial({
          color: color,
          roughness: opts.roughness == null ? 0.8 : opts.roughness,
          metalness: opts.metalness == null ? 0.1 : opts.metalness,
          emissive: opts.emissive || '#000000',
          emissiveIntensity: opts.emissiveIntensity || 0,
          map: opts.map || null,
          emissiveMap: opts.emissiveMap || null,
          transparent: !!opts.transparent,
          opacity: opts.opacity == null ? 1 : opts.opacity
        });
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        mesh.position.set(x, y, z);
        if (opts.rotY) mesh.rotation.y = opts.rotY;
        group.add(mesh);
        return mesh;
      };

      /* ---------- Ocean plane (Aurora Coast) ---------- */
      // The land plane used to cover the entire ocean surface.
      if (sceneMgr.ground) sceneMgr.ground.visible = !identity.props.ocean;
      if (identity.props.ocean) {
        try {
          const oceanMat = new THREE.MeshStandardMaterial({
            color: '#1b4b8f', roughness: 0.16, metalness: 0.72,
            envMapIntensity: quality.reflections ? 1.4 : 0.4, transparent: true, opacity: 0.9
          });
          const ocean = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), oceanMat);
          ocean.rotation.x = -Math.PI / 2;
          ocean.position.set(0, -2.4, 0);
          group.add(ocean);
        } catch (e) { /* optional */ }
      }

      if(n) LD.Scene3D.scenery(THREE,env,rnd,density,quality.shadows);

      /* ---------- Grandstands, spectators and pit lane around the start ---------- */
      if (n && (identity.props.grandstand || identity.props.pit)) {
        const spectatorGeo = new THREE.BoxGeometry(0.36, 0.5, 0.36);
        const spectatorMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
        const specPerStand = Math.round(46 * density);
        const palette = ['#ff5d8f', '#ffd166', '#22e3ff', '#7cf03d', '#c084fc', '#f8fafc', '#fb923c'];
        const stands = [];
        if (identity.props.grandstand) {
          stands.push({ idx: (n - 9) % n, side: -1 }, { idx: (n - 28 + n) % n, side: 1 });
        }
        const specCount = stands.length * specPerStand;
        let inst = null;
        try {
          if (specCount > 0) {
            inst = new THREE.InstancedMesh(spectatorGeo, spectatorMat, specCount);
            inst.frustumCulled = false;
            const dummy = new THREE.Object3D();
            const color = new THREE.Color();
            let si = 0;
            stands.forEach(function (st) {
              const sp = samples[st.idx];
              const yaw = Math.atan2(sp.tx, sp.tz);
              const baseOff = bhw + 2.2;
              /* stepped stand blocks */
              for (let row = 0; row < 3; row++) {
                const off = baseOff + row * 1.25;
                const sx = sp.x + sp.nx * st.side * off;
                const sz = sp.z + sp.nz * st.side * off;
                addBox(9, 0.9 + row * 0.7, 1.2, row === 0 ? '#1e293b' : '#273449', sx, sp.y + 0.45 + row * 0.35, sz, { rotY: yaw, roughness: 0.6 });
                for (let k = 0; k < Math.floor(specPerStand / 3); k++) {
                  if (si >= specCount) break;
                  const along = (rnd() - 0.5) * 8.2;
                  const sxx = sx + sp.tx * along;
                  const szz = sz + sp.tz * along;
                  dummy.position.set(sxx, sp.y + 1.15 + row * 0.7, szz);
                  dummy.rotation.set(0, yaw, 0);
                  dummy.scale.setScalar(0.8 + rnd() * 0.4);
                  dummy.updateMatrix();
                  inst.setMatrixAt(si, dummy.matrix);
                  color.set(palette[Math.floor(rnd() * palette.length)]);
                  inst.setColorAt(si, color);
                  si++;
                }
              }
            });
            if (si < specCount) {
              dummy.scale.setScalar(0.001); dummy.position.set(0, -50, 0); dummy.updateMatrix();
              for (; si < specCount; si++) inst.setMatrixAt(si, dummy.matrix);
            }
            inst.instanceMatrix.needsUpdate = true;
            if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
            group.add(inst);
            const base = new Float32Array(specCount * 16);
            const tmp = new THREE.Matrix4();
            for (let i = 0; i < si; i++) {
              inst.getMatrixAt(i, tmp);
              base.set(tmp.elements, i * 16);
            }
            env.crowd = { mesh: inst, base: base, count: si, t0: performance.now() * 0.001 };
          }
        } catch (e) { /* InstancedMesh unavailable: skip spectators */ }

        if (identity.props.pit) {
          const sp = samples[(n - 16 + n) % n];
          const yaw = Math.atan2(sp.tx, sp.tz);
          const off = bhw + 7.5;
          const px = sp.x + sp.nx * off;
          const pz = sp.z + sp.nz * off;
          addBox(6, 4.4, 26, '#1a2238', px, sp.y + 2.0, pz, { rotY: yaw, roughness: 0.55, metalness: 0.25 });
          addBox(0.4, 0.5, 22, '#22e3ff', px - sp.nx * 3.2, sp.y + 4.1, pz - sp.nz * 3.2, { rotY: yaw, emissive: '#22e3ff', emissiveIntensity: 1.8 });
        }
      }

      /* ---------- Trackside barriers, chevron corners and street lamps ---------- */
      if (n) {
        const barrierMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.45, metalness: 0.55 });
        const hazardMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.5, emissive: '#b45309', emissiveIntensity: 0.55 });
        surface(barrierMat, concreteSet, 1.0);
        surface(hazardMat, concreteSet, 1.0);
        const barrierStep = Math.max(5, Math.round(11 / density));
        for (let i = 0; i < n; i += barrierStep) {
          const sp = samples[i];
          for (let side = -1; side <= 1; side += 2) {
            const off = bhw + 1.35;
            const x = sp.x + sp.nx * side * off;
            const z = sp.z + sp.nz * side * off;
            const yaw = Math.atan2(sp.tx, sp.tz);
            const base = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.95, 1.15), hazardMat);
            base.position.set(x, sp.y + 0.48, z);
            base.rotation.y = yaw;
            group.add(base);
            const cap = new THREE.Mesh(new THREE.BoxGeometry(2.62, 0.14, 1.17), barrierMat);
            cap.position.set(x, sp.y + 1.02, z);
            cap.rotation.y = yaw;
            group.add(cap);
          }
        }

        let prevSign = 0;
        for (let i = 0; i < n; i++) {
          const sp = samples[i];
          const sign = Math.sign(sp.curvature);
          if (sign !== 0 && sign !== prevSign) {
            prevSign = sign;
            const side = -sign;
            const off = bhw + 5.5;
            const x = sp.x + sp.nx * side * off;
            const z = sp.z + sp.nz * side * off;
            const chev = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.22, 1.6), new THREE.MeshStandardMaterial({ color: '#fde68a', roughness: 0.4, emissive: '#f59e0b', emissiveIntensity: 0.9 }));
            chev.position.set(x, sp.y + 1.4, z);
            chev.rotation.y = Math.atan2(sp.tx, sp.tz) + (side > 0 ? Math.PI / 4 : -Math.PI / 4);
            group.add(chev);
          }
        }

        const lampPostMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.6, metalness: 0.6 });
        surface(lampPostMat, metalSet, 0.6);
        const lampHeadMat = new THREE.MeshBasicMaterial({ color: 0xfff1cc });
        const lampStep = Math.max(8, Math.round(30 / density));
        for (let i = 0; i < n; i += lampStep) {
          const sp = samples[i];
          for (let side = -1; side <= 1; side += 2) {
            if (rnd() < 0.25) continue;
            const off = bhw + 3.5;
            const x = sp.x + sp.nx * side * off;
            const z = sp.z + sp.nz * side * off;
            const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 5.2, 6), lampPostMat);
            post.position.set(x, sp.y + 2.6, z);
            group.add(post);
            const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), lampHeadMat);
            head.position.set(x, sp.y + 5.3, z);
            group.add(head);
          }
        }
      }

      /* ---------- Rocks / ice shards ---------- */
      if ((identity.props.rocks || identity.props.ice) && n) {
        const step = Math.max(5, Math.round(7 / density));
        const rockMat = new THREE.MeshStandardMaterial({ color: identity.id === 'red-mesa' ? '#8a3b26' : '#6b7a8a', roughness: 0.94 });
        surface(rockMat, concreteSet, 1.2);
        const iceMat = new THREE.MeshStandardMaterial({ color: '#bfefff', roughness: 0.18, metalness: 0.25, transparent: true, opacity: 0.85, emissive: '#2a6f9a', emissiveIntensity: 0.25 });
        for (let i = 1; i < n; i += step) {
          const sp = samples[i];
          for (let side = -1; side <= 1; side += 2) {
            if (rnd() < 0.35) continue;
            const off = bhw + 5 + rnd() * 20;
            const x = sp.x + sp.nx * side * off;
            const z = sp.z + sp.nz * side * off;
            if (identity.props.ice && rnd() > 0.35) {
              const h = 3 + rnd() * 8;
              const shard = new THREE.Mesh(new THREE.ConeGeometry(0.9 + rnd() * 1.6, h, 5), iceMat);
              shard.position.set(x, sp.y + h * 0.42, z);
              shard.rotation.y = rnd() * Math.PI;
              group.add(shard);
            } else if (identity.props.rocks) {
              const r = 0.9 + rnd() * 2.4;
              const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), rockMat);
              rock.position.set(x, sp.y + r * 0.4, z);
              rock.rotation.set(rnd(), rnd() * 3, rnd());
              rock.castShadow = !!quality.shadows && density > 0.7;
              group.add(rock);
            }
          }
        }
      }

      /* ---------- Desert scrub ---------- */
      if (identity.props.scrub && n) {
        const step = Math.max(5, Math.round(7 / density));
        const scrubMat = new THREE.MeshStandardMaterial({ color: '#6b6b2f', roughness: 0.95 });
        surface(scrubMat, grassSet, 1.4);
        for (let i = 2; i < n; i += step) {
          const sp = samples[i];
          for (let side = -1; side <= 1; side += 2) {
            if (rnd() < 0.45) continue;
            const off = bhw + 4 + rnd() * 14;
            const b = new THREE.Mesh(new THREE.ConeGeometry(0.8 + rnd() * 0.8, 1.2 + rnd() * 1.2, 5), scrubMat);
            b.position.set(sp.x + sp.nx * side * off, sp.y + 0.55, sp.z + sp.nz * side * off);
            group.add(b);
          }
        }
      }

      /* ---------- Puddles on wet surfaces ---------- */
      if (identity.wetness > 0.3 && n && quality.reflections !== false) {
        const count = Math.max(3, Math.round(9 * density));
        const puddleMat = new THREE.MeshStandardMaterial({
          color: '#0a1626', roughness: 0.04, metalness: 0.92, transparent: true, opacity: 0.72, envMapIntensity: 1.7
        });
        for (let k = 0; k < count; k++) {
          const sp = samples[Math.floor(rnd() * n)];
          const lat = (rnd() * 2 - 1) * (rhw - 2.5);
          const r = 1.1 + rnd() * 2.4;
          const p = new THREE.Mesh(new THREE.CircleGeometry(r, 14), puddleMat);
          p.rotation.x = -Math.PI / 2;
          p.scale.set(1.6, 1, 0.8);
          p.position.set(sp.x + sp.nx * lat, sp.y + 0.035, sp.z + sp.nz * lat);
          group.add(p);
          env.puddles.push(p);
        }
      }

      /* ---------- Wet road look ---------- */
      if (sceneMgr.trackGroup) {
        const wet = identity.wetness;
        const roadHex = (trackData.palette && trackData.palette.light && trackData.palette.light.road) || '#2c3149';
        const target = new THREE.Color(roadHex).getHexString();
        sceneMgr.trackGroup.traverse(function (o) {
          if (!o.isMesh || !o.material || !o.material.color) return;
          if (o.name === 'Asphalt') {
            env.lighting=o.userData.lighting;
            o.material.roughness = Math.max(0.12, 0.78 - wet * 0.62);
            o.material.metalness = 0.1 + wet * 0.5;
            o.material.envMapIntensity = 0.5 + wet;
            o.material.needsUpdate = true;
          }
        });
      }

      /* ---------- Weather particles ---------- */
      const weather = quality.effects === 0 ? "none" : identity.weather;
      if (weather === 'rain' && n) {
        const drops = Math.round(950 * (quality.particles || 1));
        const geo = new THREE.BufferGeometry();
        const pos = new Float32Array(drops * 6);
        geo.setAttribute('position',new THREE.BufferAttribute(pos,3).setUsage(THREE.DynamicDrawUsage));
        const seeds = new Float32Array(drops * 4);
        for (let i = 0; i < drops; i++) {
          seeds[i * 4] = (Math.random() - 0.5) * 46;
          seeds[i * 4 + 1] = Math.random() * 26;
          seeds[i * 4 + 2] = (Math.random() - 0.5) * 46;
          seeds[i * 4 + 3] = 26 + Math.random() * 20;
        }
        const mat = new THREE.LineBasicMaterial({ color: '#d2e4f6', transparent: true, opacity: 0.23, depthWrite:false, linewidth: 1 });
        const lines = new THREE.LineSegments(geo, mat);
        lines.frustumCulled = false;
        group.add(lines);
        env.weather = { kind: 'rain', lines, pos, seeds, drops, attr: geo.getAttribute('position') };
      } else if (weather === 'snow' && n) {
        const flakes = Math.round(780 * (quality.particles || 1));
        const geo = new THREE.BufferGeometry();
        const pos = new Float32Array(flakes * 3);
        const seeds = new Float32Array(flakes * 4);
        for (let i = 0; i < flakes; i++) {
          seeds[i * 4] = (Math.random() - 0.5) * 44;
          seeds[i * 4 + 1] = Math.random() * 20;
          seeds[i * 4 + 2] = (Math.random() - 0.5) * 44;
          seeds[i * 4 + 3] = 1.4 + Math.random() * 2.6;
        }
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        const mat = new THREE.PointsMaterial({ color: '#ffffff', size: 0.2, transparent: true, opacity: 0.9, depthWrite: false });
        const pts = new THREE.Points(geo, mat);
        pts.frustumCulled = false;
        group.add(pts);
        env.weather = { kind: 'snow', points: pts, pos, seeds, flakes, attr: geo.getAttribute('position') };
      } else if (weather === 'dust' && n) {
        const motes = Math.round(420 * (quality.particles || 1));
        const geo = new THREE.BufferGeometry();
        const pos = new Float32Array(motes * 3);
        const seeds = new Float32Array(motes * 3);
        for (let i = 0; i < motes; i++) {
          seeds[i * 3] = (Math.random() - 0.5) * 40;
          seeds[i * 3 + 1] = 0.2 + Math.random() * 8;
          seeds[i * 3 + 2] = (Math.random() - 0.5) * 40;
        }
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        const mat = new THREE.PointsMaterial({ color: identity.particleColor || '#e8b27a', size: 0.36, transparent: true, opacity: 0.34, depthWrite: false });
        const pts = new THREE.Points(geo, mat);
        pts.frustumCulled = false;
        group.add(pts);
        env.weather = { kind: 'dust', points: pts, pos, seeds, motes, attr: geo.getAttribute('position') };
      }

      /* ---------- Volumetric fog and light shafts ---------- */
      let volumetric = null;
      try {
        if (LD.Scene3D.VolumetricFog) {
          volumetric = new LD.Scene3D.VolumetricFog(sceneMgr, group, identity, quality);
        }
      } catch (e) { volumetric = null; }
      env.volumetric = volumetric;

      /* ---------- Weather update ---------- */
      const atmosphere = LD.Weather?.build(sceneMgr,env);
      const crowdM = new THREE.Matrix4();
      const crowdPos = new THREE.Vector3();
      const crowdQuat = new THREE.Quaternion();
      const crowdScale = new THREE.Vector3();
      const crowdSway = new THREE.Quaternion();
      const crowdEuler = new THREE.Euler();
      env.update = function (dt, cameraPos, motion) {
        dt = Math.min(0.05, dt || 0.016);
        const c = cameraPos || { x: 0, y: 0, z: 0 };
        atmosphere?.(dt,c,motion);
        volumetric?.update(dt,c,motion);
        if (env.crowd && env.crowd.mesh && env.crowd.count > 0) {
          const crowd = env.crowd;
          const now = performance.now() * 0.001 - crowd.t0;
          for (let i = 0; i < crowd.count; i++) {
            crowdM.fromArray(crowd.base, i * 16);
            crowdM.decompose(crowdPos, crowdQuat, crowdScale);
            crowdPos.y += Math.sin(i * 1.9 + now * 2.1) * 0.035;
            crowdEuler.set(0, 0, Math.sin(i * 2.3 + now * 1.6) * 0.018);
            crowdQuat.multiply(crowdSway.setFromEuler(crowdEuler));
            crowdM.compose(crowdPos, crowdQuat, crowdScale);
            crowd.mesh.setMatrixAt(i, crowdM);
          }
          crowd.mesh.instanceMatrix.needsUpdate = true;
        }
        env.lighting?.value.set(1-(env.daylight??1),identity.wetness);
        if (env.windows) for (const m of env.windows) m.emissiveIntensity=1.25-(env.daylight??1)*1.09;
        const w = env.weather;
        if (!w) return;
        if (w.kind === 'rain') {
          // Wrap a world-space volume so the camera drives through the rain.
          const dx=c.x-(w.lastX??c.x), dz=c.z-(w.lastZ??c.z);
          w.lastX=c.x;w.lastZ=c.z;
          const wind=2.2+Math.sin(performance.now()*.0014)*1.2;
          const wrap=wrapRain;
          for (let i = 0; i < w.drops; i++) {
            let y = w.seeds[i * 4 + 1] - w.seeds[i * 4 + 3] * dt * .72;
            if (y < 0) y += 26;
            w.seeds[i * 4 + 1] = y;
            const x=c.x+(w.seeds[i*4]=wrap(w.seeds[i*4]-dx+wind*dt));
            const z=c.z+(w.seeds[i*4+2]=wrap(w.seeds[i*4+2]-dz+dt));
            const trail=w.seeds[i*4+3]*.012;
            const o = i * 6;
            w.pos[o] = x; w.pos[o + 1] = c.y - 6 + y; w.pos[o + 2] = z;
            w.pos[o + 3] = x+wind*.016; w.pos[o + 4] = c.y - 6 + y - trail; w.pos[o + 5] = z+.016;
          }
          w.attr.needsUpdate = true;
        } else if (w.kind === 'snow') {
          const drift = motion && motion.speedPct ? motion.speedPct * 2.4 : 0;
          for (let i = 0; i < w.flakes; i++) {
            let y = w.seeds[i * 4 + 1] - w.seeds[i * 4 + 3] * dt;
            if (y < 0) y += 20;
            w.seeds[i * 4 + 1] = y;
            w.seeds[i * 4] = w.seeds[i * 4] - dt * 0.8;
            if (w.seeds[i * 4] < -22) w.seeds[i * 4] += 44;
            const o = i * 3;
            w.pos[o] = c.x + w.seeds[i * 4] + Math.sin((y + i) * 0.8) * 0.4;
            w.pos[o + 1] = c.y - 6 + y;
            w.pos[o + 2] = c.z + w.seeds[i * 4 + 2] + drift * 0.2;
          }
          w.attr.needsUpdate = true;
        } else if (w.kind === 'dust') {
          for (let i = 0; i < w.motes; i++) {
            let x = w.seeds[i * 3] + dt * 5.2;
            if (x > 20) x -= 40;
            w.seeds[i * 3] = x;
            const o = i * 3;
            w.pos[o] = c.x + x;
            w.pos[o + 1] = c.y - 3 + w.seeds[i * 3 + 1] + Math.sin((x + i) * 0.5) * 0.3;
            w.pos[o + 2] = c.z + w.seeds[i * 3 + 2];
          }
          w.attr.needsUpdate = true;
        }
      };

      env.setQuality = function (q) { /* rebuild on preset change via apply() */ };
      env.dispose = function () { Environment.clear(sceneMgr.scene); };
      this.current = env;
      return env;
    },

    /* Sky texture helper used by SceneManager for the env map. */
    makeSkyTexture: function (THREE, identity) { return makeSkyTexture(THREE, identity); }
  };

  LD.Scene3D.Environment = Environment;
})();
