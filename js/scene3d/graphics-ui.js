/* Lighting Dash — Phase 7 graphics settings UI, material enhancement, performance HUD
 * and a small built-in benchmark used for acceptance measurements. */
(function () {
  'use strict';

  const $ = function (id) { return document.getElementById(id); };
  const GS = LD.Scene3D.GraphicsSettings;

  const ui = { perfTimer: 0, lastReport: null, benchRunning: false };

  function simApp() { return window.LD && LD.simApp ? LD.simApp : null; }

  function syncControls() {
    if (!GS) return;
    const s = GS.get();
    const preset = GS.getPreset(s.preset);
    for (const key of ['shadows','reflections']) {
      const control = $('sim-'+key);
      if (control) control.disabled = !preset[key];
    }
    const set = function (id, prop, val) { const el = $(id); if (el) el[prop] = val; };
    set('sim-quality', 'value', s.preset);
    set('sim-res-scale', 'value', s.resolutionScale);
    set('sim-shadows', 'checked', s.shadows !== false && preset.shadows);
    set('sim-reflections', 'checked', s.reflections !== false && preset.reflections);
    set('sim-reflection-scale', 'value', s.reflectionScale != null ? s.reflectionScale : (preset.reflectionScale || 0.6));
    set('sim-effects', 'checked', s.effects !== false);
    set('sim-grade', 'value', s.grade != null ? s.grade : 1);
    set('sim-grade-profile', 'value', s.gradeProfile || 'cinematic');
    set('sim-temp', 'value', s.gradeTemperature != null ? s.gradeTemperature : 0);
    set('sim-grade-shadows', 'value', s.gradeShadows != null ? s.gradeShadows : 0);
    set('sim-grade-highlights', 'value', s.gradeHighlights != null ? s.gradeHighlights : 0);
    set('sim-grade-sharpen', 'value', s.gradeSharpen != null ? s.gradeSharpen : 0);
    set('sim-bloom', 'value', s.bloom != null ? s.bloom : 0.8);
    set('sim-fog', 'checked', s.volumetric !== false);
    set('sim-auto-optimize', 'checked', s.autoOptimize !== false);
    const gradeLbl = $('sim-grade-val');
    if (gradeLbl) gradeLbl.textContent = Number(s.grade != null ? s.grade : 1).toFixed(2) + 'x';
    const tempLbl = $('sim-temp-val');
    if (tempLbl) tempLbl.textContent = Number(s.gradeTemperature != null ? s.gradeTemperature : 0).toFixed(2);
    const gshLbl = $('sim-grade-shadows-val');
    if (gshLbl) gshLbl.textContent = Number(s.gradeShadows != null ? s.gradeShadows : 0).toFixed(2);
    const ghlLbl = $('sim-grade-highlights-val');
    if (ghlLbl) ghlLbl.textContent = Number(s.gradeHighlights != null ? s.gradeHighlights : 0).toFixed(2);
    const gshpLbl = $('sim-grade-sharpen-val');
    if (gshpLbl) gshpLbl.textContent = Number(s.gradeSharpen != null ? s.gradeSharpen : 0).toFixed(2);
    const bloomLbl = $('sim-bloom-val');
    if (bloomLbl) bloomLbl.textContent = Number(s.bloom != null ? s.bloom : 0.8).toFixed(2);
    const lbl = $('sim-res-scale-val');
    if (lbl) lbl.textContent = Number(s.resolutionScale).toFixed(2) + 'x';
    const rsLbl = $('sim-reflection-scale-val');
    if (rsLbl) rsLbl.textContent = Number(s.reflectionScale != null ? s.reflectionScale : (preset.reflectionScale || 0.6)).toFixed(2) + 'x';
    const tier = $('sim-gpu-tier');
    if (tier) tier.textContent = 'Detected device tier: ' + (GS.detectedTier || 'high');
  }

  /* Raises material realism on all live vehicle meshes (paint reflections,
   * rubber roughness, glass). Uses the scene environment map already set by
   * SceneManager, so it stays cheap. */
  function upgradeVehicleMaterials(app) {
    if (!app || !app.meshes || !GS) return 0;
    const q = GS.resolve();
    let count = 0;
    app.meshes.forEach(function (mesh) {
      if (!mesh || !mesh.root) return;
      mesh.root.traverse(function (o) {
        if (!o.isMesh || !o.material) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach(function (m) {
          if (!m || !m.isMeshStandardMaterial) return;
          m.userData.initialRoughness ??= m.roughness;
          m.roughness = m.userData.initialRoughness;
          m.envMapIntensity = q.reflections ? 1.25 : 0.15;
          const isTyre = m.color && m.color.getHexString && ['111111', '0a0a0c', '191a1f', '121318'].indexOf(m.color.getHexString()) >= 0;
          if (isTyre) {
            m.roughness = Math.max(0.72, m.roughness || 0.9);
            m.metalness = 0.05;
          } else if (m.roughness != null && m.roughness < 0.55 && q.reflections) {
            m.roughness = Math.max(0.14, m.roughness * 0.85);
          }
          m.needsUpdate = true;
          count++;
        });
      });
    });
    return count;
  }

  function applyPatch(app, patch) {
    if (!app || !app.sceneMgr) return null;
    const q = app.sceneMgr.applyGraphics(patch);
    upgradeVehicleMaterials(app);
    if (app.environment && app.environment.update) { /* weather handled by loop */ }
    syncControls();
    return q;
  }

  function perfText() {
    const app = simApp();
    if (!app || !app.sceneMgr || !app.sceneMgr.ready) return 'PERF: 3D scene idle';
    const p = app.sceneMgr.getPerfStats();
    const m=app.sceneMgr, env=m.environment, w=env?.weather;
    const fx=app.effects.getStats();
    const active=fx.sparks+fx.debris+fx.smoke+(w?.drops||w?.flakes||w?.motes||0)+(env?.sprayCount||0);
    return [
      'FPS '+(1000/(p.currentMs||Infinity)).toFixed(1)+'   AVG '+p.avgFPS.toFixed(1)+'   MIN '+p.minFPS.toFixed(1),
      'FRAME '+p.currentMs.toFixed(2)+' ms   PHYS '+p.physicsMs.toFixed(2)+'   RENDER '+p.renderMs.toFixed(2),
      'DRAWS '+p.drawCalls+'   TRI '+p.triangles.toLocaleString()+'   VISIBLE '+m.visibleObjects(),
      'PARTICLES '+active+'   GEO '+p.geometries+'   TEX '+p.textures,
      p.preset.toUpperCase()+'   '+p.pixelRatio.toFixed(2)+'x'+(p.jsHeapMb==null?'':'   JS HEAP '+p.jsHeapMb+' MB')
    ].join('\n');
  }

  function tickPerf() {
    const el = $('sim-perf');
    if (!el) return;
    const app = simApp();
    const ready = !!(app && app.sceneMgr && app.sceneMgr.ready && app.active);
    el.classList.toggle('hidden', !ready);
    if (ready && $('dev-stats').checked) el.textContent = perfText();
  }

  /* Runs a short frame-rate sample and stores the report (acceptance aid). */
  function runBenchmark(seconds) {
    const app = simApp();
    if (!app || !app.sceneMgr || !app.sceneMgr.ready || ui.benchRunning) return Promise.resolve(null);
    ui.benchRunning = true;
    const dur = Math.max(2, Math.min(20, seconds || 5));
    const samples = [];
    const t0 = performance.now();
    return new Promise(function (resolve) {
      const timer = setInterval(function () {
        const p = app.sceneMgr.getPerfStats();
        samples.push({ t: Number(((performance.now() - t0) / 1000).toFixed(2)), fps: p.fps, frameMs: p.frameMs, drawCalls: p.drawCalls, triangles: p.triangles, jsHeapMb: p.jsHeapMb });
        if (performance.now() - t0 >= dur * 1000) {
          clearInterval(timer);
          ui.benchRunning = false;
          const last = app.sceneMgr.getPerfStats();
          const fpsList = samples.map(function (s) { return s.fps; }).filter(function (v) { return v > 0; });
          const frameList = samples.map(function (s) { return s.frameMs; });
          const avg = function (a) { return a.length ? a.reduce(function (x, y) { return x + y; }, 0) / a.length : 0; };
          const report = {
            preset: last.preset,
            resolutionScale: last.resolutionScale,
            shadows: last.shadows,
            reflections: last.reflections,
            seconds: dur,
            avgFps: Number(avg(fpsList).toFixed(1)),
            minFps: fpsList.length ? Math.min.apply(null, fpsList) : 0,
            avgFrameMs: Number(avg(frameList).toFixed(2)),
            maxFrameMs: frameList.length ? Math.max.apply(null, frameList) : 0,
            avgDrawCalls: Math.round(avg(samples.map(function (s) { return s.drawCalls; }))),
            triangles: last.triangles,
            jsHeapMb: last.jsHeapMb,
            samples: samples.length
          };
          ui.lastReport = report;
          const out = $('sim-perf-report');
          if (out) {
            out.textContent = 'Perf report · ' + report.preset.toUpperCase() + ' · avg ' + report.avgFps + ' FPS (' + report.avgFrameMs + ' ms) · min ' + report.minFps +
              ' FPS · max ' + report.maxFrameMs + ' ms · draw calls ' + report.avgDrawCalls + ' · tris ' + report.triangles +
              (report.jsHeapMb != null ? ' · heap ' + report.jsHeapMb + ' MB' : '');
          }
          resolve(report);
        }
      }, 250);
    });
  }

  function wire() {
    if (!GS) return;
    syncControls();
    const q = $('sim-quality');
    if (q) q.addEventListener('change', function () { applyPatch(simApp(), { preset: q.value }); });
    const rs = $('sim-res-scale');
    if (rs) rs.addEventListener('input', function () {
      const lbl = $('sim-res-scale-val');
      if (lbl) lbl.textContent = Number(rs.value).toFixed(2) + 'x';
    });
    if (rs) rs.addEventListener('change', () => applyPatch(simApp(), {resolutionScale:Number(rs.value)}));
    const rscale = $('sim-reflection-scale');
    if (rscale) {
      const rscaleLbl = $('sim-reflection-scale-val');
      rscale.addEventListener('input', () => { if (rscaleLbl) rscaleLbl.textContent = Number(rscale.value).toFixed(2) + 'x'; });
      rscale.addEventListener('change', () => applyPatch(simApp(), {reflectionScale:Number(rscale.value)}));
    }
    for (const name of ['shadows','reflections','effects']) {
      const input = $('sim-'+name);
      input?.addEventListener('change', () => applyPatch(simApp(),{[name]:input.checked}));
    }
    const fog = $('sim-fog');
    if (fog) fog.addEventListener('change', () => applyPatch(simApp(), {volumetric: fog.checked}));
    const ao = $('sim-auto-optimize');
    if (ao) ao.addEventListener('change', () => applyPatch(simApp(), {autoOptimize: ao.checked}));
    const grade = $('sim-grade');
    if (grade) {
      const gradeLbl = $('sim-grade-val');
      grade.addEventListener('input', () => { if (gradeLbl) gradeLbl.textContent = Number(grade.value).toFixed(2) + 'x'; });
      grade.addEventListener('change', () => applyPatch(simApp(), {grade: Number(grade.value)}));
    }
    const bloom = $('sim-bloom');
    if (bloom) {
      const bloomLbl = $('sim-bloom-val');
      bloom.addEventListener('input', () => { if (bloomLbl) bloomLbl.textContent = Number(bloom.value).toFixed(2); });
      bloom.addEventListener('change', () => applyPatch(simApp(), {bloom: Number(bloom.value)}));
    }
    const profile = $('sim-grade-profile');
    if (profile) profile.addEventListener('change', () => applyPatch(simApp(), {gradeProfile: profile.value}));
    const temp = $('sim-temp');
    if (temp) {
      const tempLbl = $('sim-temp-val');
      temp.addEventListener('input', () => { if (tempLbl) tempLbl.textContent = Number(temp.value).toFixed(2); });
      temp.addEventListener('change', () => applyPatch(simApp(), {gradeTemperature: Number(temp.value)}));
    }
    const gsh = $('sim-grade-shadows');
    if (gsh) {
      const gshLbl = $('sim-grade-shadows-val');
      gsh.addEventListener('input', () => { if (gshLbl) gshLbl.textContent = Number(gsh.value).toFixed(2); });
      gsh.addEventListener('change', () => applyPatch(simApp(), {gradeShadows: Number(gsh.value)}));
    }
    const ghl = $('sim-grade-highlights');
    if (ghl) {
      const ghlLbl = $('sim-grade-highlights-val');
      ghl.addEventListener('input', () => { if (ghlLbl) ghlLbl.textContent = Number(ghl.value).toFixed(2); });
      ghl.addEventListener('change', () => applyPatch(simApp(), {gradeHighlights: Number(ghl.value)}));
    }
    const gshp = $('sim-grade-sharpen');
    if (gshp) {
      const gshpLbl = $('sim-grade-sharpen-val');
      gshp.addEventListener('input', () => { if (gshpLbl) gshpLbl.textContent = Number(gshp.value).toFixed(2); });
      gshp.addEventListener('change', () => applyPatch(simApp(), {gradeSharpen: Number(gshp.value)}));
    }
    const bench = $('sim-perf-test-btn');
    if (bench) bench.addEventListener('click', function () { runBenchmark(5); });
    const toggle=$('dev-stats');
    toggle.onchange=()=>{
      document.body.classList.toggle('show-stats',toggle.checked);
      tickPerf();
    };
    window.addEventListener('keydown',e=>{
      if(e.code==='F8'&&!e.repeat){e.preventDefault();toggle.click();}
    });
    document.addEventListener('visibilitychange',()=>{
      const mgr=simApp()?.sceneMgr;
      if(mgr)mgr._perf.last=0;
    });
    ui.perfTimer = setInterval(tickPerf, 500);
    tickPerf();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
  else wire();

  LD.GraphicsUI = {
    sync: syncControls,
    applyPatch: applyPatch,
    upgradeVehicleMaterials: upgradeVehicleMaterials,
    getPerfStats: function () { const a = simApp(); return a && a.sceneMgr ? a.sceneMgr.getPerfStats() : null; },
    runBenchmark: runBenchmark,
    lastReport: function () { return ui.lastReport; }
  };
})();
