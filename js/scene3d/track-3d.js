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
    // Hand-authored control points in metres. Sample at even distances so
    // grids, braking lookahead and roadside objects keep consistent spacing.
    const routes = {
      'neon-bay': [15,2,[[530,0],[525,275],[313,410],[75,310],[-148,437],[-482,357],[-632,99],[-476,-130],[-560,-335],[-270,-408],[13,-242],[369,-410],[530,-285]]],
      'aurora-coast': [7,2,[[768,0],[676,261],[332,341],[-246,352],[-701,221],[-803,-41],[-504,-277],[-90,-210],[476,-390],[716,-233]]],
      'sunset-ridge': [31,3,[[585,0],[550,282],[282,370],[185,150],[-10,145],[-181,432],[-455,484],[-573,211],[-424,31],[-654,-231],[-448,-392],[-134,-307],[204,-484],[514,-307]]],
      'midnight-city': [6,3,[[546,0],[546,250],[440,386],[167,392],[54,268],[-83,274],[-196,435],[-489,415],[-554,239],[-542,-55],[-347,-138],[-342,-304],[-207,-432],[86,-421],[205,-240],[435,-228],[540,-161]]],
      'red-mesa': [40,2,[[710,0],[659,216],[368,212],[222,470],[-121,510],[-203,310],[-504,168],[-729,-109],[-523,-320],[-302,-212],[-160,-445],[318,-529],[587,-362]]],
      'glacier-pass': [24,3,[[444,0],[487,311],[306,522],[111,401],[169,157],[-41,119],[-323,451],[-516,264],[-379,-55],[-523,-328],[-315,-480],[-35,-251],[127,-485],[361,-444],[309,-223]]]
    };
    const [hillAmp,hillFreq,points] = routes[trackDef?.id] || routes['neon-bay'];
    const path = [];
    let length = 0;
    for (let i=0;i<=points.length*60;i++) {
      const k=Math.floor(i/60), t=i/60-k;
      const pos=[0,1].map(axis=>{
        const [a,b,c,d]=[-1,0,1,2].map(j=>points[(k+j+points.length)%points.length][axis]);
        return b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)));
      });
      if(i) length+=Math.hypot(pos[0]-path[i-1].x,pos[1]-path[i-1].z);
      path.push({x:pos[0],z:pos[1],s:length});
    }
    const count = Math.ceil(length/7.8);
    const samples = [];
    const phase = seed%63/10;
    for(let i=0,k=1;i<count;i++) {
      const s=length*i/count, t=i/count*Math.PI*2;
      while(path[k].s<s) k++;
      const a=path[k-1], b=path[k], f=(s-a.s)/(b.s-a.s);
      const y=hillAmp*(1+.7*Math.sin(t*hillFreq+phase)+.3*Math.cos(t*(hillFreq+1)));
      samples.push({x:a.x+(b.x-a.x)*f,z:a.z+(b.z-a.z)*f,y,s});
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
        grade: (samples[(n.index+1)%count].y - samples[(n.index+count-1)%count].y) / (2*totalLen/count),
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
  function buildMeshes(THREE, trackData, renderer) {
    const group = new THREE.Group();
    const pbr = LD.Scene3D.PBR;
    const hasPBR = !!(pbr && pbr.enabled);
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
    apron.name = 'Apron';
    apron.receiveShadow = true;
    group.add(apron);

    /* Main asphalt road */
    const road = makeRibbon(-rhw, rhw, 0.0, pal.light.road, 0.78, 0.1);
    road.name = 'Asphalt';
    // Tile an aggregate texture along the spline. Two polished tracks per lane
    // vary both the diffuse colour and the response to wet road lighting.
    let randomState = trackData.def.seed || 1;
    const noise = () => ((randomState = (Math.imul(1664525,randomState)+1013904223) >>> 0) / 4294967296);
    const width = 512, height = 256, data = new Uint8Array(width*height*4);
    const grain = Array.from({length:width},()=>noise());
    for (let y=0,k=0; y<height; y++) {
      for(let x=0; x<width; x++) {
        const centre = Math.abs((x/width-.5)*rhw*2);
        const path = Math.abs(centre-rhw*.42)-.84-.055*Math.sin(y/height*Math.PI*2);
        const wear = Math.exp(-path*path*6);
        const value = Math.round(136+noise()*94+grain[x]*20-wear*35);
        data[k++]=value;
        data[k++]=value;
        data[k++]=value;
        data[k++]=255;
      }
    }
    const aggregate = new THREE.DataTexture(data,width,height);
    aggregate.wrapT = aggregate.wrapS = THREE.RepeatWrapping;
    aggregate.generateMipmaps = true;
    aggregate.minFilter = THREE.LinearMipmapLinearFilter;
    aggregate.magFilter = THREE.LinearFilter;
    aggregate.anisotropy = 4;
    aggregate.repeat.y = Math.round(trackData.length/8)*4/n;
    aggregate.needsUpdate = true;
    // Albedo already contains grey aggregate. Avoid multiplying by a second dark road colour.
    const roadTint = 0xeff1f2;
    // Ribbon V reaches n/4 at the finish. Close a whole number of asphalt tiles.
    const repeatY = Math.max(1, Math.round(trackData.length / 22)) * 4 / n;
    let roadSet = null;
    if (hasPBR) {
      try { roadSet = pbr.getAsphalt(THREE, renderer, { tint: roadTint, seed: (trackData.def.seed || 1) + 11, repeatY: repeatY }); }
      catch (e) { roadSet = null; }
    }
    if (roadSet) {
      road.material.map = roadSet.map;
      road.material.roughnessMap = roadSet.roughnessMap;
      road.material.normalMap = roadSet.normalMap;
      road.material.aoMap = roadSet.aoMap || null;
      road.material.metalnessMap = roadSet.metalnessMap || null;
      road.material.displacementMap = roadSet.displacementMap || null;
      road.material.normalScale.set(0.7, 0.7);
      road.material.aoMapIntensity = 0.8;
      road.material.displacementScale = 0.012;
      road.material.metalness = 0.0;
      road.material.bumpMap = null;
      road.material.bumpScale = 0;
      road.material.color.set(0xffffff);
      road.material.map.repeat.set(1, repeatY);
      road.material.roughnessMap.repeat.set(1, repeatY);
      road.material.normalMap.repeat.set(1, repeatY);
      if (road.material.aoMap) road.material.aoMap.repeat.set(1, repeatY);
      if (road.material.metalnessMap) road.material.metalnessMap.repeat.set(1, repeatY);
      if (road.material.displacementMap) road.material.displacementMap.repeat.set(1, repeatY);
      road.material.needsUpdate = true;
    } else {
      road.material.map = road.material.roughnessMap = aggregate;
      road.material.bumpMap = aggregate;
      road.material.bumpScale = .013;
      road.material.aoMap = null;
      road.material.metalnessMap = null;
      road.material.displacementMap = null;
      road.material.aoMapIntensity = 0;
      road.material.displacementScale = 0;
    }
    // Use lamp spacing in spline coordinates. A single pass gives every pole
    // a pool of light and a broken, elongated sheen on the wet racing surface.
    const lighting = road.userData.lighting = {value:new THREE.Vector2(0,0)};
    road.material.onBeforeCompile = shader=>{
      shader.uniforms.lampState=lighting;
      shader.vertexShader='varying vec2 pavement;\n'+shader.vertexShader.replace(
        '#include <uv_vertex>', '#include <uv_vertex>\npavement=uv;');
      shader.fragmentShader='uniform vec2 lampState; varying vec2 pavement;\n'+shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',`#include <emissivemap_fragment>
          float grain=texture2D(map,vMapUv).r;
          float lateral=abs(pavement.x-.5)*2.;
          float longitudinal=abs(fract(pavement.y*.5)-.5);
          float pool=exp(-longitudinal*longitudinal*36.)*(.32+.68*lateral);
          float stripe=lateral-.73+(grain-.75)*.09;
          float glint=exp(-stripe*stripe*95.-longitudinal*longitudinal*13.);
          totalEmissiveRadiance+=vec3(.84,.9,1.)*lampState.x*grain*
            (.15*pool+lampState.y*.36*glint*grain);`);
    };
    const shoulders = {glacier:0xc1ced6,desert:0xaf7352,dawn:0x717744,sunset:0x786943};
    const shoulderHex = shoulders[trackData.def.theme] || 0x3c4147;
    let apronSet = null;
    if (hasPBR) {
      try { apronSet = pbr.getGrass(THREE, renderer, { tint: shoulderHex, seed: (trackData.def.seed || 1) + 29, repeatY: repeatY }); }
      catch (e) { apronSet = null; }
    }
    if (apronSet) {
      apron.material.map = apronSet.map;
      apron.material.roughnessMap = apronSet.roughnessMap;
      apron.material.normalMap = apronSet.normalMap;
      apron.material.aoMap = apronSet.aoMap || null;
      apron.material.metalnessMap = apronSet.metalnessMap || null;
      apron.material.displacementMap = apronSet.displacementMap || null;
      apron.material.normalScale.set(1.1, 1.1);
      apron.material.aoMapIntensity = 1.1;
      // The apron spans the road and sits 6 cm below it. Keep displacement below that gap.
      apron.material.displacementScale = 0.035;
      apron.material.metalness = 0.0;
      apron.material.bumpMap = null;
      apron.material.bumpScale = 0;
      apron.material.color.set(0xffffff);
      apron.material.map.repeat.set(1, repeatY);
      apron.material.roughnessMap.repeat.set(1, repeatY);
      apron.material.normalMap.repeat.set(1, repeatY);
      if (apron.material.aoMap) apron.material.aoMap.repeat.set(1, repeatY);
      if (apron.material.metalnessMap) apron.material.metalnessMap.repeat.set(1, repeatY);
      if (apron.material.displacementMap) apron.material.displacementMap.repeat.set(1, repeatY);
      apron.material.needsUpdate = true;
    } else {
      apron.material.map = aggregate;
      apron.material.bumpMap = aggregate;
      apron.material.bumpScale = .05;
      apron.material.aoMap = null;
      apron.material.metalnessMap = null;
      apron.material.displacementMap = null;
      apron.material.aoMapIntensity = 0;
      apron.material.displacementScale = 0;
      apron.material.color.set(shoulderHex);
    }
    road.material.color.set(roadSet ? 0xffffff : 0x555960);
    road.receiveShadow = true;
    group.add(road);

    /* Wet-road planar reflection overlay. PlanarReflection renders the scene
     * into tReflection from a mirrored camera and supplies uReflectionVP. */
    const whiteTex = (hasPBR && pbr.whiteTexture) ? pbr.whiteTexture(THREE) : null;
    const sheenMap = road.material.map || whiteTex;
    const sheenRepeat = road.material.map ? road.material.map.repeat : new THREE.Vector2(1, 1);
    const sheenUniforms = {
      tReflection: { value: whiteTex },
      uMap: { value: sheenMap },
      uMapRepeat: { value: sheenRepeat.clone() },
      uWetness: { value: 0 }, uTime:{value:0}, uRain:{value:0},
      uTint: { value: new THREE.Color(road.material.color) },
      uReflectionVP: { value: new THREE.Matrix4() }
    };
    const sheenMat = new THREE.ShaderMaterial({
      uniforms: sheenUniforms,
      vertexShader: `
        uniform mat4 uReflectionVP;
        varying vec2 vUv;
        varying vec3 vWorld;
        varying vec3 vNormal;
        varying vec4 vReflectionClip;
        void main() {
          vUv = uv;
          vec4 world = modelMatrix * vec4(position, 1.0);
          vWorld = world.xyz;
          vNormal = normalize(mat3(modelMatrix) * normal);
          vec4 clip = uReflectionVP * world;
          vReflectionClip = clip;
          gl_Position = projectionMatrix * viewMatrix * world;
        }
      `,
      fragmentShader: `
        uniform sampler2D tReflection;
        uniform sampler2D uMap;
        uniform vec2 uMapRepeat;
        uniform float uWetness, uTime, uRain;
        uniform vec3 uTint;
        varying vec2 vUv;
        varying vec3 vWorld;
        varying vec3 vNormal;
        varying vec4 vReflectionClip;
        void main() {
          vec2 road=vWorld.xz;
          vec2 grain=texture2D(uMap,vUv*uMapRepeat).rg;
          float relief=texture2D(uMap,road*.057).r;
          float pools=smoothstep(-.64,.76,sin(dot(road,vec2(.57,.31)))+.55*sin(road.y*1.8+sin(road.x))+(relief-.11)*3.);
          float track=abs(abs(vUv.x-.5)-.235);
          pools*=1.-.62*exp(-pow(abs(track-.044)*31.,2.));
          vec2 grid=road*3.2;
          float seed=fract(sin(dot(floor(grid),vec2(71.2,39.5)))*1743.42);
          float age=fract(uTime*(1.35+seed)+seed*7.);
          vec2 p=fract(grid)-.35-.3*vec2(seed,fract(seed*8.));
          float d=length(p);
          float ring=(1.-smoothstep(.005,.045,abs(d-age*.31)))*(1.-age)*uRain*pools*smoothstep(.37,.56,seed);
          float nearMask=1.-smoothstep(10.,38.,length(cameraPosition-vWorld));
          vec2 uv=vReflectionClip.xy/max(vReflectionClip.w,.0001)*.5+.5+nearMask*((grain-.5)*.004+p*ring*.055);
          vec2 edge=min(uv,1.-uv);
          float border=smoothstep(.0,.045,min(edge.x,edge.y));
          float blur=.0007+.005*(1.-pools)*nearMask;
          vec3 refl=texture2D(tReflection,clamp(uv,0.,1.)).rgb*.5;
          refl+=.25*(texture2D(tReflection,uv+vec2(0.,blur)).rgb+texture2D(tReflection,uv-vec2(0.,blur)).rgb);
          vec3 viewDir=normalize(cameraPosition-vWorld);
          float fres=pow(1.-clamp(abs(dot(normalize(vNormal),viewDir)),0.,1.),3.);
          // Compress HDR highlights before blending so reflected lamps cannot drive bloom.
          float peak=max(refl.r,max(refl.g,refl.b));
          refl/=1.+peak;
          float alpha=uWetness*(.10+.31*fres)*(.29+.71*pools)*border;
          gl_FragColor=vec4(refl+vec3(.17,.22,.29)*ring*nearMask,alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide, forceSinglePass:true
    });
    const sheen = new THREE.Mesh(road.geometry.clone(), sheenMat);
    {
      const pos = sheen.geometry.getAttribute('position');
      for (let i = 0; i < pos.count; i++) pos.setY(i, pos.getY(i) + 0.014);
      pos.needsUpdate = true;
      sheen.geometry.computeVertexNormals();
    }
    sheen.name = 'WetSheen';
    sheen.renderOrder = 1;
    sheen.castShadow = false;
    sheen.receiveShadow = false;
    sheen.visible = false;
    group.add(sheen);
    group.userData.wetSheen = sheen;

    for (const side of [-1,1]) {
      const edge = makeRibbon(side*(rhw-.31),side*(rhw-.15),.012,'#d8d8cf',.78,0);
      edge.material.polygonOffset = true;
      edge.material.polygonOffsetFactor = -1;
      group.add(edge);
    }

    // Offset the two endpoints independently so curbs and barriers follow
    // the inner and outer radii of bends without gaps or overhangs.
    const painted = new THREE.MeshStandardMaterial({color:pal.light.rumble,roughness:.58});
    const white = new THREE.MeshStandardMaterial({color:0xcacac4,roughness:.78});
    const steel = new THREE.MeshStandardMaterial({color:0x89919a,roughness:.47,metalness:.52});
    const wall = new THREE.MeshStandardMaterial({color:0x38404b,roughness:.68});
    const band = new THREE.MeshBasicMaterial({color:pal.dark.rumble});
    const concreteSet = (hasPBR && pbr.getConcrete) ? pbr.getConcrete(THREE, renderer, { tint: 0xffffff, seed: (trackData.def.seed || 1) + 5 }) : null;
    const metalSet = (hasPBR && pbr.getMetal) ? pbr.getMetal(THREE, renderer, { tint: 0xffffff, seed: (trackData.def.seed || 1) + 17 }) : null;
    function applySurface(mat, set, normalScale) {
      if (!mat || !set) return;
      mat.map = set.map;
      mat.roughnessMap = set.roughnessMap;
      mat.normalMap = set.normalMap;
      mat.normalScale.set(normalScale == null ? 1 : normalScale, normalScale == null ? 1 : normalScale);
      mat.map.repeat.set(1, 1);
      mat.roughnessMap.repeat.set(1, 1);
      mat.normalMap.repeat.set(1, 1);
      mat.needsUpdate = true;
    }
    applySurface(painted, concreteSet, 0.8);
    applySurface(white, concreteSet, 0.8);
    applySurface(wall, concreteSet, 1.0);
    applySurface(steel, metalSet, 0.45);
    const unit = new THREE.BoxGeometry(1,1,1);
    function span(a,b,distance,y,width,height,mat,fraction=1) {
      const x=a.x+a.nx*distance, z=a.z+a.nz*distance;
      const dx=b.x+b.nx*distance-x, dz=b.z+b.nz*distance-z;
      const len=Math.hypot(dx,dz);
      const m=new THREE.Mesh(unit,mat);
      m.position.set(x+dx*.5,(a.y+b.y)*.5+y,z+dz*.5);
      m.rotation.set(-Math.atan2(b.y-a.y,len),Math.atan2(dx,dz),0,'YXZ');
      m.scale.set(width,height,Math.hypot(len,b.y-a.y)*fraction+.033);
      group.add(m);
    }
    for(let i=0;i<n;i++) {
      const a=samples[i],b=samples[(i+1)%n];
      for(const side of [-1,1]){
        const d=side*(bhw+.22);
        span(a,b,side*(rhw+.35),.008,.86,.075,i%2 ? painted:white);
        span(a,b,d,.53,.45,1.15,wall);
        span(a,b,d,.32,.52,.115,steel);
        span(a,b,d,.64,.52,.115,steel);
        span(a,b,d,1.05,.53,.12,i%4===0?band:steel);
        if (trackData.def.theme==='night'||trackData.def.theme==='dusk'||Math.abs(a.curvature)>.07) {
          const post=new THREE.Mesh(unit,steel);
          post.position.set(a.x+a.nx*d,a.y+2.28,a.z+a.nz*d);
          post.scale.set(.088,2.5,.088);
          group.add(post);
          for(const y of [1.81,2.59,3.45])span(a,b,d,y,.034,.043,steel);
        }
      }
    }

    // Fluorescent chevrons sit on the outside of the tightest bends.
    const panel = new THREE.BoxGeometry(2.4,1.24,.09);
    const panelMat = new THREE.MeshStandardMaterial({color:0x111722,roughness:.61});
    applySurface(panelMat, concreteSet, 1.1);
    const arm = new THREE.BoxGeometry(.78,.22,.1);
    const paint = new THREE.MeshBasicMaterial({color:0xffd44e});
    for (let i=0; i<n; i+=3) {
      const sp=samples[i];
      if (Math.abs(sp.curvature)<.115) continue;
      const side=Math.sign(sp.curvature);
      const p=new THREE.Vector3(sp.x+sp.nx*side*(bhw+.22),sp.y+1.76,sp.z+sp.nz*side*(bhw+.22));
      const yaw=Math.atan2(sp.tx,sp.tz)+side*.67;
      const board=new THREE.Mesh(panel,panelMat);
      board.position.copy(p);
      board.rotation.y=yaw;
      group.add(board);
      for (const x of [-.55,.55]) for (const y of [-1,1]) {
        const bar=new THREE.Mesh(arm,paint);
        bar.position.set(x,.235*y,-.075).applyQuaternion(board.quaternion).add(p);
        bar.rotation.set(0,yaw,side*y*.69,'YXZ');
        group.add(bar);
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
    applySurface(pillarMat, concreteSet, 1.0);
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
    applySurface(poleMat, metalSet, 0.6);
    const bulbMat = new THREE.MeshBasicMaterial({color:new THREE.Color(2.9,3,3.2)});
    const poleGeo = new THREE.CylinderGeometry(0.11, 0.14, 6.2, 6);
    const bulbGeo = new THREE.BoxGeometry(1.85, 0.15, 0.53);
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
        const hood=new THREE.Mesh(unit,poleMat);
        hood.position.copy(bulb.position);
        hood.position.y+=.12;
        hood.scale.set(2.03,.14,.62);
        hood.rotation.y=yaw;
        group.add(hood);
      }
    }

    // Close the outer edges of raised road sections down to terrain.
    for(const side of [-1,1]){
      const positions=[],indices=[];
      for(let i=0;i<=n;i++){
        const a=samples[i%n], d=side*(bhw+28);
        positions.push(a.x+a.nx*d,a.y-.06,a.z+a.nz*d,
          a.x+a.nx*(d+side*14),-3,a.z+a.nz*(d+side*14));
        const j=i*2;
        if(i<n)indices.push(j,j+1,j+2,j+1,j+3,j+2);
      }
      const geo=new THREE.BufferGeometry();
      geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      const mat=new THREE.MeshStandardMaterial({color:apron.material.color,roughness:.99,side:THREE.DoubleSide});
      group.add(new THREE.Mesh(geo,mat));
    }

    // Reuse identical geometry / material pairs for track furniture.
    const batches = new Map();
    for(const item of group.children) {
      if(!item.isMesh) continue;
      const key = item.geometry.uuid + item.material.uuid;
      if (!batches.has(key)) batches.set(key,[]);
      batches.get(key).push(item);
    }
    for(const items of batches.values()) {
      if(items.length<3) continue;
      const inst=new THREE.InstancedMesh(items[0].geometry,items[0].material,items.length);
      items.forEach((item,i)=>{item.updateMatrix();inst.setMatrixAt(i,item.matrix);group.remove(item);});
      group.add(inst);
    }
    return group;
  }

  LD.Scene3D.Track3D = {
    buildSpline: buildSpline,
    buildMeshes: buildMeshes
  };
})();
