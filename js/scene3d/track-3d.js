/* Lighting Dash 3D — converts seeded circuit definitions into closed-loop 3D spline tracks.
 *
 * Provides a single source of truth for BOTH the 3D Three.js road mesh / barriers / props
 * AND the physics ground/surface/barrier query (`query(x, z)`).
 */
(function () {
  'use strict';

  window.LD = window.LD || {};
  LD.Scene3D = LD.Scene3D || {};

  const C = LD.Sim.CONSTANTS.TRACK;

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  /**
   * Generates a smooth, closed-loop 3D centerline with banking/elevation/heading/distance
   * deterministically from a track preset (`LD.CONFIG.tracks[i]`).
   */
  function buildSpline(trackDef) {
    const seed = (trackDef && trackDef.seed) || 20260401;
    const style = (trackDef && trackDef.style) || 'mixed';
    const count = 180;
    const samples = [];

    /* Base radius & shape modulation per circuit style so every track feels distinct. */
    let rx = 240, rz = 165, lobe2 = 0.16, lobe3 = 0.12, hillAmp = 6.5, hillFreq = 2;
    if (style === 'sweepers') {
      rx = 290; rz = 190; lobe2 = 0.10; lobe3 = 0.05; hillAmp = 3.5; hillFreq = 2;
    } else if (style === 'hills') {
      rx = 250; rz = 175; lobe2 = 0.14; lobe3 = 0.10; hillAmp = 14.0; hillFreq = 3;
    } else if (style === 'technical') {
      rx = 225; rz = 165; lobe2 = 0.22; lobe3 = 0.18; hillAmp = 4.2; hillFreq = 4;
    }

    const phaseA = ((seed % 360) * Math.PI) / 180;
    const phaseB = (((seed >> 4) % 360) * Math.PI) / 180;

    for (let i = 0; i < count; i++) {
      const t = (i / count) * Math.PI * 2;
      const radialMod = 1 + lobe2 * Math.sin(2 * t + phaseA) + lobe3 * Math.cos(3 * t + phaseB);
      const x = Math.cos(t) * rx * radialMod;
      const z = Math.sin(t) * rz * radialMod;
      const y = (Math.sin(t * hillFreq + phaseA) * 0.65 + Math.cos(t * (hillFreq + 1) + phaseB) * 0.35) * hillAmp + hillAmp;
      samples.push({ x: x, y: y, z: z, tx: 0, tz: 1, nx: 1, nz: 0, s: 0, curvature: 0 });
    }

    /* Compute arc length, tangents and right-hand normals */
    let totalLen = 0;
    for (let i = 0; i < count; i++) {
      const prev = samples[(i - 1 + count) % count];
      const curr = samples[i];
      const next = samples[(i + 1) % count];
      if (i > 0) {
        totalLen += Math.hypot(curr.x - prev.x, curr.z - prev.z);
      }
      curr.s = totalLen;
      const dx = next.x - prev.x;
      const dz = next.z - prev.z;
      const len = Math.max(1e-5, Math.hypot(dx, dz));
      curr.tx = dx / len;
      curr.tz = dz / len;
      /* Right-hand normal pointing outward from centerline */
      curr.nx = curr.tz;
      curr.nz = -curr.tx;
    }
    const last = samples[count - 1];
    totalLen += Math.hypot(samples[0].x - last.x, samples[0].z - last.z);

    /* Curvature estimate for AI braking and mini-map */
    for (let i = 0; i < count; i++) {
      const prev = samples[(i - 1 + count) % count];
      const next = samples[(i + 1) % count];
      const dot = clamp(prev.tx * next.tx + prev.tz * next.tz, -1, 1);
      const cross = prev.tx * next.tz - prev.tz * next.tx;
      samples[i].curvature = Math.atan2(cross, dot);
    }

    const roadHalfW = C.ROAD_HALF_WIDTH;
    const barrierHalfW = C.BARRIER_HALF_WIDTH;

    /* Spatial lookup helper: returns nearest spline sample and lateral signed offset. */
    function findNearest(x, z, hintIndex) {
      let bestIdx = 0;
      let bestD2 = Infinity;
      if (hintIndex != null && hintIndex >= 0 && hintIndex < count) {
        for (let k = -10; k <= 10; k++) {
          const i = (hintIndex + k + count) % count;
          const dx = x - samples[i].x;
          const dz = z - samples[i].z;
          const d2 = dx * dx + dz * dz;
          if (d2 < bestD2) { bestD2 = d2; bestIdx = i; }
        }
      }
      if (bestD2 > 450) {
        for (let i = 0; i < count; i++) {
          const dx = x - samples[i].x;
          const dz = z - samples[i].z;
          const d2 = dx * dx + dz * dz;
          if (d2 < bestD2) { bestD2 = d2; bestIdx = i; }
        }
      }
      const sp = samples[bestIdx];
      const dx = x - sp.x;
      const dz = z - sp.z;
      const lat = dx * sp.nx + dz * sp.nz;
      const along = dx * sp.tx + dz * sp.tz;
      const next = samples[(bestIdx + 1) % count];
      const prev = samples[(bestIdx - 1 + count) % count];
      const segY = along >= 0
        ? sp.y + (next.y - sp.y) * clamp(along / Math.max(1, Math.hypot(next.x - sp.x, next.z - sp.z)), 0, 1)
        : sp.y + (prev.y - sp.y) * clamp(-along / Math.max(1, Math.hypot(prev.x - sp.x, prev.z - sp.z)), 0, 1);

      return {
        index: bestIdx,
        sample: sp,
        y: segY,
        lat: lat,
        along: along,
        s: ((sp.s + along) % totalLen + totalLen) % totalLen
      };
    }

    /**
     * Physics ground & barrier query used by RapierBridge, CarDynamics, MotoDynamics and CollisionSystem.
     */
    function query(x, z) {
      const n = findNearest(x, z);
      const absLat = Math.abs(n.lat);
      let surface = 'asphalt';
      if (absLat > roadHalfW + 1.8) surface = 'grass';
      else if (absLat > roadHalfW + 0.8) surface = 'gravel';
      else if (absLat > roadHalfW - 0.6) surface = 'curb';

      const barrierDist = barrierHalfW - absLat;
      const outSign = n.lat >= 0 ? -1 : 1; /* normal points BACK toward centerline */

      return {
        y: n.y,
        surface: surface,
        normalY: 1.0,
        centerOffset: n.lat,
        barrierDist: barrierDist,
        barrierNormalX: n.sample.nx * outSign,
        barrierNormalZ: n.sample.nz * outSign,
        trackS: n.s,
        trackIndex: n.index,
        tangentX: n.sample.tx,
        tangentZ: n.sample.tz
      };
    }

    function getSpawnPose(slotIndex, totalSlots) {
      const row = Math.floor(slotIndex / 2);
      const side = slotIndex % 2 === 0 ? -1 : 1;
      const startIdx = (count - 3 - row) % count;
      const sp = samples[startIdx];
      const lat = side * 3.1;
      return {
        x: sp.x + sp.nx * lat,
        y: sp.y,
        z: sp.z + sp.nz * lat,
        yaw: Math.atan2(sp.tx, sp.tz),
        s: sp.s
      };
    }

    return {
      def: trackDef,
      samples: samples,
      count: count,
      length: totalLen,
      roadHalfWidth: roadHalfW,
      barrierHalfWidth: barrierHalfW,
      palette: (LD.PALETTES && trackDef && LD.PALETTES[trackDef.theme]) || null,
      findNearest: findNearest,
      query: query,
      getSpawnPose: getSpawnPose,
      getMinimapPoints: function () {
        return samples.map((sp) => ({ x: sp.x, z: sp.z }));
      }
    };
  }

  /**
   * Builds the Three.js meshes (road surface, curbs, grass shoulders, barriers, start gantry, lamps).
   */
  function buildMeshes(THREE, trackData) {
    const group = new THREE.Group();
    const samples = trackData.samples;
    const n = samples.length;
    const pal = trackData.palette || {
      light: { grass: '#131b3d', road: '#2c3149', rumble: '#ff2e88', lane: '#e8ecff' },
      dark: { grass: '#0e1530', road: '#24283d', rumble: '#22e3ff', lane: null },
      skyBottom: '#ff2e88'
    };

    function makeRibbon(innerOff, outerOff, yOffset, color, roughness, metalness) {
      const positions = [];
      const uvs = [];
      const indices = [];
      for (let i = 0; i <= n; i++) {
        const sp = samples[i % n];
        positions.push(
          sp.x + sp.nx * innerOff, sp.y + yOffset, sp.z + sp.nz * innerOff,
          sp.x + sp.nx * outerOff, sp.y + yOffset, sp.z + sp.nz * outerOff
        );
        const v = i * 0.25;
        uvs.push(0, v, 1, v);
      }
      for (let i = 0; i < n; i++) {
        const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
        indices.push(a, c, b, b, c, d);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      const mat = new THREE.MeshStandardMaterial({
        color: color,
        roughness: roughness == null ? 0.85 : roughness,
        metalness: metalness || 0.08,
        side: THREE.DoubleSide
      });
      return new THREE.Mesh(geo, mat);
    }

    const rhw = trackData.roadHalfWidth;
    const bhw = trackData.barrierHalfWidth;

    /* Run-off grass/gravel apron */
    const apron = makeRibbon(-bhw - 28, bhw + 28, -0.06, pal.dark.grass, 0.96, 0.0);
    apron.receiveShadow = true;
    group.add(apron);

    /* Main asphalt road */
    const road = makeRibbon(-rhw, rhw, 0.0, pal.light.road, 0.78, 0.1);
    road.receiveShadow = true;
    group.add(road);

    /* Center dashed racing line */
    const lineGeo = new THREE.PlaneGeometry(0.24, 3.6);
    lineGeo.rotateX(-Math.PI / 2);
    const lineMat = new THREE.MeshBasicMaterial({ color: '#dbeafe', transparent: true, opacity: 0.7 });
    for (let i = 0; i < n; i += 2) {
      const sp = samples[i];
      const dash = new THREE.Mesh(lineGeo, lineMat);
      dash.position.set(sp.x, sp.y + 0.025, sp.z);
      dash.rotation.y = Math.atan2(sp.tx, sp.tz);
      group.add(dash);
    }

    /* Alternating neon curbs on left & right edges */
    const curbMatA = new THREE.MeshStandardMaterial({ color: pal.light.rumble, roughness: 0.55, emissive: pal.light.rumble, emissiveIntensity: 0.18 });
    const curbMatB = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.65 });
    const curbGeo = new THREE.BoxGeometry(0.85, 0.08, 1);
    for (let i = 0; i < n; i++) {
      const sp = samples[i];
      const next = samples[(i + 1) % n];
      const segLen = Math.hypot(next.x - sp.x, next.z - sp.z) + 0.2;
      const yaw = Math.atan2(sp.tx, sp.tz);
      const mat = (i % 2 === 0) ? curbMatA : curbMatB;
      for (let side = -1; side <= 1; side += 2) {
        const curb = new THREE.Mesh(curbGeo, mat);
        curb.scale.set(1, 1, segLen);
        const mx = (sp.x + next.x) * 0.5 + sp.nx * side * (rhw + 0.35);
        const mz = (sp.z + next.z) * 0.5 + sp.nz * side * (rhw + 0.35);
        const my = (sp.y + next.y) * 0.5 + 0.02;
        curb.position.set(mx, my, mz);
        curb.rotation.y = yaw;
        group.add(curb);
      }
    }

    /* Guardrails / energy barriers matching physics BARRIER_HALF_WIDTH */
    const wallMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.45, metalness: 0.65 });
    const stripMat = new THREE.MeshBasicMaterial({ color: pal.dark.rumble });
    const wallGeo = new THREE.BoxGeometry(0.45, 1.15, 1);
    const stripGeo = new THREE.BoxGeometry(0.50, 0.12, 1);
    for (let i = 0; i < n; i++) {
      const sp = samples[i];
      const next = samples[(i + 1) % n];
      const segLen = Math.hypot(next.x - sp.x, next.z - sp.z) + 0.25;
      const yaw = Math.atan2(sp.tx, sp.tz);
      for (let side = -1; side <= 1; side += 2) {
        const wall = new THREE.Mesh(wallGeo, wallMat);
        wall.scale.set(1, 1, segLen);
        const wx = (sp.x + next.x) * 0.5 + sp.nx * side * (bhw + 0.22);
        const wz = (sp.z + next.z) * 0.5 + sp.nz * side * (bhw + 0.22);
        const wy = (sp.y + next.y) * 0.5 + 0.55;
        wall.position.set(wx, wy, wz);
        wall.rotation.y = yaw;
        group.add(wall);

        if (i % 3 === 0) {
          const strip = new THREE.Mesh(stripGeo, stripMat);
          strip.scale.set(1, 1, segLen * 0.9);
          strip.position.set(wx, wy + 0.35, wz);
          strip.rotation.y = yaw;
          group.add(strip);
        }
      }
    }

    /* Start / Finish gantry and checkered strip */
    const s0 = samples[0];
    const startYaw = Math.atan2(s0.tx, s0.tz);
    const gantry = new THREE.Group();
    gantry.position.set(s0.x, s0.y, s0.z);
    gantry.rotation.y = startYaw;
    const pillarGeo = new THREE.BoxGeometry(0.7, 7.2, 0.7);
    const pillarMat = new THREE.MeshStandardMaterial({ color: '#0f172a', metalness: 0.7, roughness: 0.3 });
    const leftP = new THREE.Mesh(pillarGeo, pillarMat); leftP.position.set(-rhw - 1.2, 3.6, 0);
    const rightP = new THREE.Mesh(pillarGeo, pillarMat); rightP.position.set(rhw + 1.2, 3.6, 0);
    const cross = new THREE.Mesh(new THREE.BoxGeometry(rhw * 2 + 3.2, 1.35, 0.9), pillarMat);
    cross.position.set(0, 7.0, 0);
    const neonBar = new THREE.Mesh(new THREE.BoxGeometry(rhw * 2 + 1.5, 0.22, 0.98), new THREE.MeshBasicMaterial({ color: '#22e3ff' }));
    neonBar.position.set(0, 6.45, 0);
    gantry.add(leftP, rightP, cross, neonBar);

    /* Checkered start line */
    const sqSize = (rhw * 2) / 10;
    const whiteMat = new THREE.MeshBasicMaterial({ color: '#f8fafc' });
    const blackMat = new THREE.MeshBasicMaterial({ color: '#09090b' });
    const sqGeo = new THREE.PlaneGeometry(sqSize, 1.4);
    sqGeo.rotateX(-Math.PI / 2);
    for (let c = 0; c < 10; c++) {
      for (let r = 0; r < 2; r++) {
        const sq = new THREE.Mesh(sqGeo, (c + r) % 2 === 0 ? whiteMat : blackMat);
        sq.position.set(-rhw + sqSize * (c + 0.5), 0.04, (r - 0.5) * 1.4);
        gantry.add(sq);
      }
    }
    group.add(gantry);

    /* Trackside light poles for speed sensation & atmosphere */
    const poleMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.7, roughness: 0.4 });
    const bulbMat = new THREE.MeshBasicMaterial({ color: pal.light.rumble });
    const poleGeo = new THREE.CylinderGeometry(0.11, 0.14, 6.2, 6);
    const bulbGeo = new THREE.BoxGeometry(0.9, 0.16, 0.28);
    for (let i = 4; i < n; i += 8) {
      const sp = samples[i];
      const yaw = Math.atan2(sp.tx, sp.tz);
      for (let side = -1; side <= 1; side += 2) {
        const pole = new THREE.Mesh(poleGeo, poleMat);
        const px = sp.x + sp.nx * side * (bhw + 1.1);
        const pz = sp.z + sp.nz * side * (bhw + 1.1);
        pole.position.set(px, sp.y + 3.1, pz);
        group.add(pole);

        const bulb = new THREE.Mesh(bulbGeo, bulbMat);
        bulb.position.set(px - sp.nx * side * 0.4, sp.y + 6.1, pz - sp.nz * side * 0.4);
        bulb.rotation.y = yaw;
        group.add(bulb);
      }
    }

    return group;
  }

  LD.Scene3D.Track3D = {
    buildSpline: buildSpline,
    buildMeshes: buildMeshes
  };
})();
