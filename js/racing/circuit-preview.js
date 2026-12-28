/* Lighting Dash — shared circuit preview drawing.
 * Uses the same Track3D spline as the 3D simulator, so every preview shows
 * the real circuit layout, start line and driving direction.
 */
(function () {
  'use strict';

  window.LD = window.LD || {};

  const splineCache = {};

  function trackDef(index) {
    const tracks = (LD.CONFIG && LD.CONFIG.tracks) || [];
    return tracks[index] || tracks[0] || null;
  }

  function splineFor(index) {
    if (splineCache[index]) return splineCache[index];
    const def = trackDef(index);
    if (!def || !LD.Scene3D || !LD.Scene3D.Track3D) return null;
    const sp = LD.Scene3D.Track3D.buildSpline(def);
    splineCache[index] = sp;
    return sp;
  }

  function paletteFor(def) {
    const p = (LD.PALETTES && def && LD.PALETTES[def.theme]) || null;
    return p || {
      skyTop: '#0b0524', skyMid: '#1b0940', skyBottom: '#ff2e88',
      light: { road: '#2c3149', rumble: '#22e3ff', lane: '#e8ecff' },
      dark: { rumble: '#ff2e88' }
    };
  }

  /**
   * Draws a circuit layout preview on a canvas.
   * opts: { padding, showArrow, compact }
   * Returns { def, lengthM, points } or null when no track exists.
   */
  function draw(canvas, index, opts) {
    if (!canvas || typeof canvas.getContext !== 'function') return null;
    const def = trackDef(index);
    const sp = splineFor(index);
    if (!def || !sp || !sp.samples || !sp.samples.length) return null;
    opts = opts || {};

    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    const pal = paletteFor(def);
    const points = sp.samples;

    /* Backdrop in the circuit theme colours */
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, pal.skyTop || '#0b0524');
    bg.addColorStop(0.62, pal.skyMid || '#1b0940');
    bg.addColorStop(1, '#060314');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const glow = ctx.createRadialGradient(W * 0.5, H * 0.55, 4, W * 0.5, H * 0.55, W * 0.6);
    glow.addColorStop(0, 'rgba(125, 227, 255, 0.13)');
    glow.addColorStop(1, 'rgba(125, 227, 255, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    /* Fit the circuit inside the canvas */
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    points.forEach(function (p) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    });
    const pad = opts.padding != null ? opts.padding : Math.min(W, H) * 0.16;
    const spanX = Math.max(1, maxX - minX);
    const spanZ = Math.max(1, maxZ - minZ);
    const scale = Math.min((W - pad * 2) / spanX, (H - pad * 2) / spanZ);
    const ox = (W - spanX * scale) * 0.5 - minX * scale;
    const oz = (H - spanZ * scale) * 0.5 - minZ * scale;

    function map(p) {
      /* Invert Z so the map reads like the HUD mini-map. */
      return { x: ox + p.x * scale, y: H - (oz + p.z * scale) };
    }

    function trace() {
      ctx.beginPath();
      points.forEach(function (p, i) {
        const m = map(p);
        if (i === 0) ctx.moveTo(m.x, m.y);
        else ctx.lineTo(m.x, m.y);
      });
      ctx.closePath();
    }

    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    /* Outer glow */
    trace();
    ctx.strokeStyle = 'rgba(125, 227, 255, 0.22)';
    ctx.lineWidth = Math.max(7, Math.min(W, H) * 0.06);
    ctx.stroke();

    /* Circuit outline */
    trace();
    ctx.strokeStyle = pal.light.rumble || '#22e3ff';
    ctx.lineWidth = Math.max(3.5, Math.min(W, H) * 0.032);
    ctx.stroke();

    /* Road surface */
    trace();
    ctx.strokeStyle = pal.light.road || '#2c3149';
    ctx.lineWidth = Math.max(1.8, Math.min(W, H) * 0.016);
    ctx.stroke();

    /* Racing line dashes */
    ctx.save();
    ctx.setLineDash([4, 7]);
    trace();
    ctx.strokeStyle = pal.light.lane || '#e8ecff';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    /* Start / finish line on sample 0 */
    const s0 = points[0];
    const m0 = map(s0);
    const half = Math.max(7, Math.min(W, H) * 0.045);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(m0.x - s0.nx * half, m0.y + s0.nz * half);
    ctx.lineTo(m0.x + s0.nx * half, m0.y - s0.nz * half);
    ctx.stroke();

    /* Driving direction arrow near the start line */
    if (opts.showArrow !== false) {
      const m1 = map(points[4]);
      const ang = Math.atan2(m1.y - m0.y, m1.x - m0.x);
      const tipX = m0.x + Math.cos(ang) * half * 1.7;
      const tipY = m0.y + Math.sin(ang) * half * 1.7;
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(tipX - Math.cos(ang - 0.5) * 8, tipY - Math.sin(ang - 0.5) * 8);
      ctx.lineTo(tipX - Math.cos(ang + 0.5) * 8, tipY - Math.sin(ang + 0.5) * 8);
      ctx.closePath();
      ctx.fill();
    }

    return { def: def, lengthM: sp.length, points: points.length };
  }

  LD.CircuitPreview = {
    splineFor: splineFor,
    draw: draw,
    trackDef: trackDef
  };
})();
