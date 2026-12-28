/* Lighting Dash 3D — procedural 3D cockpits, handlebars & live instrument clusters.
 *
 * Distinct interior geometry and high-res 512x256 CanvasTexture displays for:
 *   car       - sculpted GT dash, A-pillars, windshield, 3 mirrors, switches, rotating wheel
 *   f1        - monocoque tub, titanium Halo, butterfly wheel, 15 3D shift LEDs, OLED display
 *   superbike - clip-on bars, levers, triple clamp, bubble windscreen, mirrors, sporty TFT
 *   cruiser   - swept wide chrome bars, headlight cowl, twin round mirrors, analog speedo + LCD
 *   motogp    - mirror-less carbon nose/bubble, racing clip-ons + thumb brake, FIM racing TFT
 */
(function () {
  'use strict';

  window.LD = window.LD || {};
  LD.Cockpit = LD.Cockpit || {};

  const CANVAS_W = 512;
  const CANVAS_H = 256;
  const REDRAW_INTERVAL = 1 / 30; /* ~30 Hz canvas refresh cap */

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function hexToRgba(hex, alpha) {
    if (!hex || typeof hex !== 'string') return 'rgba(34,227,255,' + alpha + ')';
    const clean = hex.replace('#', '');
    if (clean.length === 3) {
      const r = parseInt(clean[0] + clean[0], 16);
      const g = parseInt(clean[1] + clean[1], 16);
      const b = parseInt(clean[2] + clean[2], 16);
      return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
    }
    if (clean.length >= 6) {
      const r = parseInt(clean.slice(0, 2), 16);
      const g = parseInt(clean.slice(2, 4), 16);
      const b = parseInt(clean.slice(4, 6), 16);
      return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
    }
    return 'rgba(34,227,255,' + alpha + ')';
  }

  function formatSpeed(t, unit) {
    const isMph = unit === 'mph';
    const raw = isMph ? (t.speedMph != null ? t.speedMph : (t.speedKmh || 0) * 0.621371) : (t.speedKmh || 0);
    return { value: Math.max(0, Math.round(raw)), label: isMph ? 'MPH' : 'KM/H' };
  }

  function roundRect(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function createCrackCanvas() {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext('2d');
    if (!ctx) return c;
    ctx.clearRect(0, 0, 512, 256);
    ctx.strokeStyle = 'rgba(235, 245, 255, 0.92)';
    ctx.lineCap = 'round';
    const origins = [
      { x: 148, y: 118, r: 95, n: 10 },
      { x: 355, y: 92, r: 78, n: 8 }
    ];
    origins.forEach((o, oi) => {
      for (let i = 0; i < o.n; i++) {
        const ang = (i / o.n) * Math.PI * 2 + oi * 0.4;
        ctx.lineWidth = i % 3 === 0 ? 2.2 : 1.1;
        ctx.beginPath();
        ctx.moveTo(o.x, o.y);
        let px = o.x;
        let py = o.y;
        const segs = 4;
        for (let s = 1; s <= segs; s++) {
          const jitter = Math.sin(i * 7.3 + s * 2.9 + oi) * 0.24;
          const dist = (o.r * s) / segs;
          px = o.x + Math.cos(ang + jitter) * dist;
          py = o.y + Math.sin(ang + jitter) * dist;
          ctx.lineTo(px, py);
          if (s === 2 && i % 2 === 0) {
            ctx.lineTo(px + Math.cos(ang + 0.55) * 18, py + Math.sin(ang + 0.55) * 18);
            ctx.moveTo(px, py);
          }
        }
        ctx.stroke();
      }
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.arc(o.x, o.y, 16, 0, Math.PI * 2);
      ctx.stroke();
    });
    return c;
  }

  function createCarbonPattern() {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#0e1015';
    ctx.fillRect(0, 0, 64, 64);
    for (let y = 0; y < 64; y += 8) {
      for (let x = 0; x < 64; x += 8) {
        const even = ((x + y) / 8) % 2 === 0;
        ctx.fillStyle = even ? '#1c2029' : '#12151c';
        ctx.fillRect(x, y, 7, 4);
        ctx.fillStyle = even ? '#141820' : '#232834';
        ctx.fillRect(x, y + 4, 7, 4);
      }
    }
    return c;
  }

  /* =========================================================================
   * Category-specific 512x256 Canvas Cluster Renderers
   * ========================================================================= */

  function drawCarCluster(ctx, t, profile, unit, blinkOn) {
    const accent = (profile.colors && profile.colors.accent) || '#22e3ff';
    const bodyCol = (profile.colors && profile.colors.body) || '#ff2e63';
    const rpmFrac = clamp(t.rpmFrac != null ? t.rpmFrac : (t.rpm || 0) / Math.max(1, t.redlineRpm || 7000), 0, 1.05);
    const redline = t.redlineRpm || (profile.engine && profile.engine.redlineRpm) || 7000;
    const sp = formatSpeed(t, unit);
    const warn = t.warnings || {};
    const dmg = t.damage || null;

    /* Dark sculpted housing background */
    const bg = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
    bg.addColorStop(0, '#070a12');
    bg.addColorStop(1, '#0e1422');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    /* Subtle accent horizon line */
    ctx.strokeStyle = hexToRgba(accent, 0.25);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(20, 22);
    ctx.lineTo(CANVAS_W - 20, 22);
    ctx.stroke();

    /* Left Dial: Analog + Digital RPM Tachometer */
    const lx = 134, ly = 132, lr = 88;
    const aStart = Math.PI * 0.78;
    const aSpan = Math.PI * 1.44;
    ctx.strokeStyle = '#1e2738';
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(lx, ly, lr, aStart, aStart + aSpan);
    ctx.stroke();

    /* Redline arc */
    ctx.strokeStyle = 'rgba(255, 59, 92, 0.72)';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(lx, ly, lr, aStart + aSpan * 0.84, aStart + aSpan);
    ctx.stroke();

    /* Live RPM fill */
    const fillEnd = aStart + aSpan * clamp(rpmFrac, 0, 1);
    ctx.strokeStyle = (t.overRev || warn.shift) && blinkOn ? '#ff3b5c' : accent;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(lx, ly, lr, aStart, fillEnd);
    ctx.stroke();

    /* Tick marks */
    const maxK = Math.max(4, Math.ceil(redline / 1000));
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let k = 0; k <= maxK; k++) {
      const f = k / maxK;
      const ang = aStart + aSpan * f;
      const isRed = f >= 0.84;
      ctx.strokeStyle = isRed ? '#ff5570' : '#9eb0cf';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(lx + Math.cos(ang) * (lr - 14), ly + Math.sin(ang) * (lr - 14));
      ctx.lineTo(lx + Math.cos(ang) * (lr - 22), ly + Math.sin(ang) * (lr - 22));
      ctx.stroke();
      ctx.fillStyle = isRed ? '#ff6b84' : '#b7c7e2';
      ctx.fillText(String(k), lx + Math.cos(ang) * (lr - 34), ly + Math.sin(ang) * (lr - 34));
    }

    /* Needle */
    const nAng = aStart + aSpan * clamp(rpmFrac, 0, 1.03);
    ctx.strokeStyle = '#ff2e63';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(lx - Math.cos(nAng) * 14, ly - Math.sin(nAng) * 14);
    ctx.lineTo(lx + Math.cos(nAng) * (lr - 10), ly + Math.sin(nAng) * (lr - 10));
    ctx.stroke();
    ctx.fillStyle = '#dfe7f5';
    ctx.beginPath();
    ctx.arc(lx, ly, 7, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#90a4c7';
    ctx.font = 'bold 11px monospace';
    ctx.fillText('RPM x1000', lx, ly + 42);
    ctx.fillStyle = '#f1f5ff';
    ctx.font = 'bold 14px monospace';
    ctx.fillText(String(Math.round(t.rpm || 0)), lx, ly + 59);

    /* Center: Gear box + drivetrain badge */
    roundRect(ctx, 224, 58, 64, 78, 10);
    ctx.fillStyle = (warn.shift && blinkOn) ? 'rgba(255,46,99,0.28)' : 'rgba(255,255,255,0.05)';
    ctx.fill();
    ctx.strokeStyle = (warn.shift && blinkOn) ? '#ff2e63' : hexToRgba(accent, 0.55);
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = (t.gearLabel === 'R') ? '#ffaa3b' : '#ffffff';
    ctx.font = '900 46px system-ui, sans-serif';
    ctx.fillText(t.gearLabel || 'N', 256, 101);

    ctx.fillStyle = '#8da0c4';
    ctx.font = 'bold 10px monospace';
    ctx.fillText((t.drivetrain || profile.drivetrain || 'RWD') + (t.tireSimActive ? ' · ' + Math.round(t.tireTempC || 0) + 'C' : ''), 256, 154);

    /* Right Dial: Speedometer */
    const rx = 378, ry = 132, rr = 88;
    const spMax = unit === 'mph' ? 200 : 320;
    const spFrac = clamp(sp.value / spMax, 0, 1);
    ctx.strokeStyle = '#1e2738';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(rx, ry, rr, aStart, aStart + aSpan);
    ctx.stroke();

    ctx.strokeStyle = hexToRgba(bodyCol, 0.9);
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(rx, ry, rr, aStart, aStart + aSpan * spFrac);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 46px system-ui, sans-serif';
    ctx.fillText(String(sp.value), rx, ry - 4);
    ctx.fillStyle = accent;
    ctx.font = 'bold 13px monospace';
    ctx.fillText(sp.label, rx, ry + 28);

    /* Bottom center Fuel & Temp bars */
    const drawMiniBar = (x, y, w, h, frac, col, label, valText) => {
      ctx.fillStyle = '#1a2334';
      roundRect(ctx, x, y, w, h, 3);
      ctx.fill();
      ctx.fillStyle = col;
      roundRect(ctx, x, y, Math.max(2, w * clamp(frac, 0, 1)), h, 3);
      ctx.fill();
      ctx.fillStyle = '#9db1d6';
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'left';
      ctx.fillText(label, x, y - 5);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#e6eeff';
      ctx.fillText(valText, x + w, y - 5);
      ctx.textAlign = 'center';
    };
    const fuelPct = clamp(t.fuelPct != null ? t.fuelPct : 1, 0, 1);
    const tempC = Math.round(t.engineTempC || 90);
    const tempFrac = clamp((tempC - 60) / 70, 0, 1);
    drawMiniBar(212, 188, 88, 8, fuelPct, fuelPct < 0.16 ? '#ff3b5c' : '#38d39f', 'FUEL', Math.round(fuelPct * 100) + '%');
    drawMiniBar(212, 218, 88, 8, tempFrac, tempC > 108 ? '#ff5555' : '#ffb703', 'TEMP', tempC + 'C');

    /* Top Warning Lamp Row */
    const lamps = [
      { label: 'ABS', active: !!(t.absActive || warn.abs), col: '#ffbe0b' },
      { label: 'TC', active: !!(t.tcActive || warn.tc), col: '#ffbe0b' },
      { label: 'ENG', active: !!warn.engine, col: '#ff3b5c' },
      { label: 'DMG', active: !!(dmg && dmg.overall > 0.12), col: '#ff6b35' },
      { label: 'FUEL', active: !!warn.lowFuel, col: '#ff3b5c' },
      { label: 'SHIFT', active: !!(warn.shift && blinkOn), col: '#22e3ff' }
    ];
    lamps.forEach((l, i) => {
      const lx0 = 96 + i * 54;
      roundRect(ctx, lx0, 28, 46, 18, 4);
      ctx.fillStyle = l.active ? l.col : 'rgba(255,255,255,0.06)';
      ctx.fill();
      ctx.fillStyle = l.active ? '#05080f' : 'rgba(180,196,225,0.38)';
      ctx.font = '900 10px monospace';
      ctx.fillText(l.label, lx0 + 23, 37);
    });
  }

  function drawF1Cluster(ctx, t, profile, unit, blinkOn) {
    const sp = formatSpeed(t, unit);
    const rpmFrac = clamp(t.rpmFrac != null ? t.rpmFrac : (t.rpm || 0) / Math.max(1, t.redlineRpm || 15000), 0, 1.05);
    const ersSoC = clamp(t.ersSoC != null ? t.ersSoC : 0, 0, 1);
    const ersMode = (t.ersMode || 'balanced').toUpperCase();
    const warn = t.warnings || {};
    const race = t.race || {};

    /* Pitch-black high-contrast OLED panel */
    ctx.fillStyle = '#030508';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    /* Subtle top OLED border */
    ctx.fillStyle = '#11161f';
    ctx.fillRect(0, 0, CANVAS_W, 38);

    /* 15-LED mirror bar on OLED top */
    for (let i = 0; i < 15; i++) {
      const frac = 0.58 + (i / 14) * 0.39;
      const lit = (t.overRev || warn.shift) ? blinkOn : (rpmFrac >= frac);
      const col = i < 5 ? '#22ff6a' : (i < 10 ? '#ff2a4d' : '#2e8bff');
      ctx.fillStyle = lit ? col : '#1d2430';
      ctx.beginPath();
      ctx.arc(38 + i * 31, 19, 8, 0, Math.PI * 2);
      ctx.fill();
    }

    /* Left Panel: ERS SoC bar + mode */
    roundRect(ctx, 16, 48, 128, 192, 8);
    ctx.fillStyle = '#0c1118';
    ctx.fill();
    ctx.strokeStyle = t.ersDeployingKw > 1 ? '#facc15' : (t.ersRegenKw > 1 ? '#22ff6a' : '#243044');
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#9db1cf';
    ctx.font = 'bold 12px monospace';
    ctx.fillText('ERS SOC', 80, 66);
    ctx.fillStyle = ersSoC < 0.16 && blinkOn ? '#ff3b5c' : '#22e3ff';
    ctx.font = '900 26px monospace';
    ctx.fillText(Math.round(ersSoC * 100) + '%', 80, 94);

    /* Vertical SoC bar */
    roundRect(ctx, 56, 114, 48, 80, 5);
    ctx.fillStyle = '#18202c';
    ctx.fill();
    const fillH = Math.round(80 * ersSoC);
    ctx.fillStyle = t.ersDeployingKw > 1 ? '#facc15' : (t.ersRegenKw > 1 ? '#22ff6a' : (ersSoC < 0.16 ? '#ff3b5c' : '#38bdf8'));
    roundRect(ctx, 56, 194 - fillH, 48, Math.max(2, fillH), 5);
    ctx.fill();

    /* ERS mode badge */
    const modeCol = ersMode === 'OVERTAKE' ? '#facc15' : (ersMode === 'HARVEST' ? '#22ff6a' : '#38bdf8');
    roundRect(ctx, 26, 204, 108, 24, 5);
    ctx.fillStyle = modeCol;
    ctx.fill();
    ctx.fillStyle = '#04070c';
    ctx.font = '900 12px monospace';
    ctx.fillText(ersMode, 80, 216);

    /* Center: MASSIVE gear indicator */
    roundRect(ctx, 160, 48, 192, 134, 10);
    ctx.fillStyle = (t.overRev || warn.shift) && blinkOn ? '#2c0a14' : '#0a0f16';
    ctx.fill();
    ctx.strokeStyle = (t.overRev || warn.shift) && blinkOn ? '#ff2a4d' : '#26344a';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.fillStyle = t.gearLabel === 'R' ? '#facc15' : '#ffffff';
    ctx.font = '900 96px system-ui, sans-serif';
    ctx.fillText(t.gearLabel || 'N', 256, 118);

    /* Speed + RPM strip below gear */
    roundRect(ctx, 160, 190, 192, 50, 8);
    ctx.fillStyle = '#0c1118';
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 28px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(String(sp.value), 174, 216);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 11px monospace';
    ctx.fillText(sp.label, 244, 210);
    ctx.fillStyle = '#9db1cf';
    ctx.fillText(String(Math.round(t.rpm || 0)) + ' RPM', 244, 226);
    ctx.textAlign = 'center';

    /* Right Panel: DRS + Tire Temp + Flags */
    roundRect(ctx, 368, 48, 128, 192, 8);
    ctx.fillStyle = '#0c1118';
    ctx.fill();
    ctx.strokeStyle = '#243044';
    ctx.lineWidth = 2;
    ctx.stroke();

    /* DRS badge */
    const drsBg = t.drsActive ? '#22ff6a' : (warn.drs ? '#facc15' : '#1b2432');
    roundRect(ctx, 382, 62, 100, 38, 6);
    ctx.fillStyle = drsBg;
    ctx.fill();
    ctx.fillStyle = (t.drsActive || warn.drs) ? '#04090e' : '#65758f';
    ctx.font = '900 18px monospace';
    ctx.fillText(t.drsActive ? 'DRS ON' : (warn.drs ? 'DRS RDY' : 'DRS'), 432, 82);

    /* Tire temp */
    const tt = Math.round(t.tireTempC || 0);
    const opt = t.tireOptimalTempC || 102;
    const tCol = Math.abs(tt - opt) <= 12 ? '#22ff6a' : (tt > opt + 12 ? '#ff3b5c' : '#38bdf8');
    ctx.fillStyle = '#9db1cf';
    ctx.font = 'bold 11px monospace';
    ctx.fillText('TIRE TEMP', 432, 118);
    ctx.fillStyle = tCol;
    ctx.font = '900 22px monospace';
    ctx.fillText(tt + 'C', 432, 140);

    /* Fuel */
    ctx.fillStyle = '#9db1cf';
    ctx.font = 'bold 11px monospace';
    ctx.fillText('FUEL ' + Math.round((t.fuelPct || 0) * 100) + '%', 432, 168);

    /* Position / Lap */
    ctx.fillStyle = '#e6eeff';
    ctx.font = 'bold 12px monospace';
    ctx.fillText('P' + (race.position || 1) + '  L' + (race.lap || 1) + '/' + (race.totalLaps || 3), 432, 192);

    /* Warning flag strip */
    let flagText = 'CLEAR';
    let flagBg = '#182230';
    let flagFg = '#6f85a3';
    if (warn.engine || (t.damage && t.damage.overall > 0.35)) {
      flagText = 'DMG WARN'; flagBg = '#ff3b5c'; flagFg = '#ffffff';
    } else if (warn.offroad) {
      flagText = 'OFF TRACK'; flagBg = '#facc15'; flagFg = '#090d14';
    } else if (warn.lowFuel) {
      flagText = 'LOW FUEL'; flagBg = '#ff6b35'; flagFg = '#ffffff';
    } else if (warn.lowErs) {
      flagText = 'LOW ERS'; flagBg = '#ff8a00'; flagFg = '#090d14';
    }
    roundRect(ctx, 382, 206, 100, 24, 5);
    ctx.fillStyle = flagBg;
    ctx.fill();
    ctx.fillStyle = flagFg;
    ctx.font = '900 11px monospace';
    ctx.fillText(flagText, 432, 218);
  }

  function drawSuperbikeCluster(ctx, t, profile, unit, blinkOn) {
    const accent = (profile.colors && profile.colors.accent) || '#22e3ff';
    const sp = formatSpeed(t, unit);
    const rpmFrac = clamp(t.rpmFrac != null ? t.rpmFrac : (t.rpm || 0) / Math.max(1, t.redlineRpm || 14000), 0, 1.05);
    const lean = t.leanDeg || 0;
    const maxLean = t.maxLeanDeg || 56;
    const warn = t.warnings || {};

    ctx.fillStyle = '#060c16';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    /* Sweeping sporty TFT RPM bar across top & left */
    const barSegs = 28;
    for (let i = 0; i < barSegs; i++) {
      const f = i / (barSegs - 1);
      const lit = rpmFrac >= f;
      const x = 22 + i * 16.8;
      const y = f < 0.28 ? 62 - f * 150 : 20;
      const col = f >= 0.86 ? ((warn.shift && blinkOn) ? '#ffffff' : '#ff2e63') : (f >= 0.72 ? '#ffb703' : accent);
      ctx.fillStyle = lit ? col : '#182436';
      ctx.fillRect(x, y, 12, f >= 0.86 ? 28 : 22);
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    /* Digital speed center-left */
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 76px system-ui, sans-serif';
    ctx.fillText(String(sp.value), 165, 118);
    ctx.fillStyle = accent;
    ctx.font = '900 16px monospace';
    ctx.fillText(sp.label, 165, 160);

    /* Gear indicator right */
    roundRect(ctx, 326, 68, 124, 108, 14);
    ctx.fillStyle = (warn.shift && blinkOn) ? 'rgba(255,46,99,0.28)' : '#0f1b2d';
    ctx.fill();
    ctx.strokeStyle = (warn.shift && blinkOn) ? '#ff2e63' : hexToRgba(accent, 0.7);
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#f8fbff';
    ctx.font = '900 72px system-ui, sans-serif';
    ctx.fillText(t.gearLabel || 'N', 388, 124);

    /* Lean angle bar */
    const leanMidX = 195;
    const leanY = 196;
    ctx.fillStyle = '#152236';
    roundRect(ctx, leanMidX - 115, leanY - 10, 230, 20, 10);
    ctx.fill();
    const leanFrac = clamp(lean / Math.max(1, maxLean), -1, 1);
    ctx.fillStyle = Math.abs(leanFrac) > 0.86 ? '#ff3b5c' : accent;
    if (leanFrac < 0) {
      roundRect(ctx, leanMidX + leanFrac * 112, leanY - 8, -leanFrac * 112, 16, 8);
    } else {
      roundRect(ctx, leanMidX, leanY - 8, Math.max(4, leanFrac * 112), 16, 8);
    }
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px monospace';
    ctx.fillText('LEAN ' + (lean < 0 ? 'L ' : (lean > 0 ? 'R ' : '')) + Math.abs(Math.round(lean)) + '°', leanMidX, leanY + 22);

    /* TC / ABS / AW status chips */
    const chips = [
      { l: 'TC', on: !!(t.tcActive || warn.tc), c: '#facc15' },
      { l: 'ABS', on: !!(t.absActive || warn.abs), c: '#facc15' },
      { l: 'AW', on: !!(t.antiWheelieActive || (t.wheelieDeg || 0) > 2), c: '#ff6b35' }
    ];
    chips.forEach((ch, idx) => {
      const cx = 330 + idx * 54;
      roundRect(ctx, cx, 188, 48, 22, 5);
      ctx.fillStyle = ch.on ? ch.c : '#162133';
      ctx.fill();
      ctx.fillStyle = ch.on ? '#05090f' : '#6f84a6';
      ctx.font = '900 11px monospace';
      ctx.fillText(ch.l, cx + 24, 199);
    });

    /* Coolant temp & fuel line */
    ctx.fillStyle = '#9bb2d4';
    ctx.font = 'bold 12px monospace';
    ctx.fillText('TEMP ' + Math.round(t.engineTempC || 88) + 'C   FUEL ' + Math.round((t.fuelPct || 0) * 100) + '%   RPM ' + Math.round(t.rpm || 0), 256, 240);
  }

  function drawCruiserCluster(ctx, t, profile, unit, blinkOn) {
    const sp = formatSpeed(t, unit);
    const spMax = unit === 'mph' ? 140 : 220;
    const spFrac = clamp(sp.value / spMax, 0, 1);
    const warn = t.warnings || {};

    /* Dark leather/chrome backing */
    ctx.fillStyle = '#110f0c';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    /* Retro-modern round chrome speedometer centered */
    const cx = 256, cy = 128, r = 108;
    const grad = ctx.createRadialGradient(cx, cy - 20, 12, cx, cy, r);
    grad.addColorStop(0, '#2a241b');
    grad.addColorStop(1, '#14110c');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    /* Chrome bezel */
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    const aStart = Math.PI * 0.78;
    const aSpan = Math.PI * 1.44;
    ctx.font = 'bold 13px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const steps = 7;
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      const ang = aStart + aSpan * f;
      ctx.strokeStyle = '#f3d58d';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * (r - 12), cy + Math.sin(ang) * (r - 12));
      ctx.lineTo(cx + Math.cos(ang) * (r - 22), cy + Math.sin(ang) * (r - 22));
      ctx.stroke();
      ctx.fillStyle = '#f7e5b7';
      ctx.fillText(String(Math.round(spMax * f)), cx + Math.cos(ang) * (r - 36), cy + Math.sin(ang) * (r - 36));
    }

    ctx.fillStyle = '#e6c26c';
    ctx.font = 'bold 11px monospace';
    ctx.fillText(sp.label, cx, cy - 30);

    /* Classic small LCD insert inside bottom half */
    roundRect(ctx, cx - 58, cy + 28, 116, 44, 6);
    ctx.fillStyle = '#243025';
    ctx.fill();
    ctx.strokeStyle = '#6c7c69';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#c8f5be';
    ctx.font = '900 18px monospace';
    ctx.fillText(t.gearLabel || 'N', cx - 34, cy + 44);
    ctx.font = 'bold 11px monospace';
    ctx.fillText('F ' + Math.round((t.fuelPct || 0) * 100) + '%', cx + 16, cy + 42);
    ctx.fillText(Math.round(t.engineTempC || 85) + 'C', cx + 16, cy + 59);
    ctx.fillText(String(sp.value), cx - 34, cy + 61);

    /* Analog amber needle */
    const nAng = aStart + aSpan * spFrac;
    ctx.strokeStyle = '#ff9f1c';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - Math.cos(nAng) * 16, cy - Math.sin(nAng) * 16);
    ctx.lineTo(cx + Math.cos(nAng) * (r - 16), cy + Math.sin(nAng) * (r - 16));
    ctx.stroke();
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.arc(cx, cy, 9, 0, Math.PI * 2);
    ctx.fill();

    /* Side retro jewel indicator lamps */
    const sideLamps = [
      { x: 82, y: 92, label: 'N', on: t.gearLabel === 'N', col: '#22c55e' },
      { x: 82, y: 152, label: 'OIL', on: !!warn.engine, col: '#ef4444' },
      { x: 430, y: 92, label: 'ABS', on: !!(t.absActive || warn.abs), col: '#f59e0b' },
      { x: 430, y: 152, label: 'FUEL', on: !!(warn.lowFuel && blinkOn), col: '#ef4444' }
    ];
    sideLamps.forEach((l) => {
      ctx.fillStyle = l.on ? l.col : '#2a241f';
      ctx.beginPath();
      ctx.arc(l.x, l.y, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = l.on ? '#0a0a0a' : '#78716c';
      ctx.font = '900 10px monospace';
      ctx.fillText(l.label, l.x, l.y);
    });
  }

  function drawMotoGPCluster(ctx, t, profile, unit, blinkOn) {
    const sp = formatSpeed(t, unit);
    const rpmFrac = clamp(t.rpmFrac != null ? t.rpmFrac : (t.rpm || 0) / Math.max(1, t.redlineRpm || 18000), 0, 1.05);
    const lean = t.leanDeg || 0;
    const maxLean = t.maxLeanDeg || 64;
    const whl = t.wheelieDeg || 0;
    const warn = t.warnings || {};

    /* Ultra-dense FIM prototype high-contrast TFT */
    ctx.fillStyle = '#04060a';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    /* Top RPM sweep bar */
    const segs = 32;
    for (let i = 0; i < segs; i++) {
      const f = i / (segs - 1);
      const lit = rpmFrac >= f;
      const col = f >= 0.88 ? (blinkOn ? '#ff1744' : '#7a0d22') : (f >= 0.72 ? '#facc15' : '#22ff6a');
      ctx.fillStyle = lit ? col : '#151b24';
      ctx.fillRect(16 + i * 15.1, 14, 11.5, 22);
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    /* Left column: Speed + RPM + Tire temp */
    roundRect(ctx, 16, 46, 152, 128, 6);
    ctx.fillStyle = '#0c1118';
    ctx.fill();
    ctx.strokeStyle = '#2a3342';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 52px monospace';
    ctx.fillText(String(sp.value), 92, 86);
    ctx.fillStyle = '#facc15';
    ctx.font = '900 12px monospace';
    ctx.fillText(sp.label + ' · ' + Math.round(t.rpm || 0) + ' RPM', 92, 122);
    const tt = Math.round(t.tireTempC || 0);
    ctx.fillStyle = Math.abs(tt - (t.tireOptimalTempC || 98)) <= 12 ? '#22ff6a' : '#38bdf8';
    ctx.font = '900 14px monospace';
    ctx.fillText('TIRE ' + tt + 'C', 92, 152);

    /* Center: MASSIVE FIM Gear Block */
    roundRect(ctx, 178, 46, 156, 128, 8);
    ctx.fillStyle = (warn.shift && blinkOn) ? '#ef4444' : '#11161f';
    ctx.fill();
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = (warn.shift && blinkOn) ? '#05070a' : '#ffffff';
    ctx.font = '900 104px system-ui, sans-serif';
    ctx.fillText(t.gearLabel || 'N', 256, 114);

    /* Right column: Wheelie + Warning Lamps + Fuel */
    roundRect(ctx, 344, 46, 152, 128, 6);
    ctx.fillStyle = '#0c1118';
    ctx.fill();
    ctx.strokeStyle = '#2a3342';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = whl > 3 ? '#facc15' : '#94a3b8';
    ctx.font = '900 14px monospace';
    ctx.fillText('WHL ' + Math.round(whl) + '°', 420, 68);

    const pills = [
      { l: 'TC', on: !!(t.tcActive || warn.tc), c: '#facc15' },
      { l: 'AW', on: !!t.antiWheelieActive, c: '#ff6b35' },
      { l: 'ENG', on: !!warn.engine, c: '#ef4444' },
      { l: 'FALL', on: !!warn.fallen, c: '#ef4444' }
    ];
    pills.forEach((p, idx) => {
      const px = 358 + (idx % 2) * 66;
      const py = 86 + Math.floor(idx / 2) * 28;
      roundRect(ctx, px, py, 58, 22, 4);
      ctx.fillStyle = p.on ? p.c : '#18202c';
      ctx.fill();
      ctx.fillStyle = p.on ? '#05070a' : '#64748b';
      ctx.font = '900 11px monospace';
      ctx.fillText(p.l, px + 29, py + 11);
    });

    /* Fuel bar in right column */
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 11px monospace';
    ctx.fillText('FUEL ' + Math.round((t.fuelPct || 0) * 100) + '%', 420, 156);

    /* Bottom full-width live lean angle bar L / R */
    const bx = 26, by = 192, bw = 460, bh = 28;
    const mid = bx + bw * 0.5;
    roundRect(ctx, bx, by, bw, bh, 6);
    ctx.fillStyle = '#11161f';
    ctx.fill();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.strokeStyle = '#64748b';
    ctx.beginPath();
    ctx.moveTo(mid, by);
    ctx.lineTo(mid, by + bh);
    ctx.stroke();

    const leanFrac = clamp(lean / Math.max(1, maxLean), -1, 1);
    ctx.fillStyle = Math.abs(leanFrac) > 0.88 ? '#ef4444' : '#facc15';
    if (leanFrac < 0) {
      ctx.fillRect(mid + leanFrac * (bw * 0.48), by + 3, -leanFrac * (bw * 0.48), bh - 6);
    } else {
      ctx.fillRect(mid, by + 3, leanFrac * (bw * 0.48), bh - 6);
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 14px monospace';
    ctx.fillText((lean < 0 ? 'L ' : (lean > 0 ? 'R ' : '')) + Math.abs(Math.round(lean)) + '° / ' + Math.round(maxLean) + '°', mid, by + bh + 18);
  }

  /* =========================================================================
   * CockpitBuilder
   * ========================================================================= */

  class CockpitBuilder {
    constructor(THREE) {
      this.THREE = THREE || null;
      this.unit = 'kmh';
    }

    setUnit(unit) {
      this.unit = unit === 'mph' ? 'mph' : 'kmh';
    }

    build(profile) {
      profile = profile || { id: 'vortex-gt', category: 'car', type: 'car', colors: {}, camera: {} };
      const category = profile.category || (profile.type === 'bike' ? 'superbike' : 'car');
      const THREE = this.THREE;

      const screenCanvas = (typeof document !== 'undefined') ? document.createElement('canvas') : null;
      let screenCtx = null;
      if (screenCanvas) {
        screenCanvas.width = CANVAS_W;
        screenCanvas.height = CANVAS_H;
        screenCtx = screenCanvas.getContext('2d');
      }

      const drawFn =
        category === 'f1' ? drawF1Cluster :
        category === 'superbike' ? drawSuperbikeCluster :
        category === 'cruiser' ? drawCruiserCluster :
        category === 'motogp' ? drawMotoGPCluster :
        drawCarCluster;

      const state = {
        unit: this.unit,
        redrawAcc: REDRAW_INTERVAL, /* force first frame draw */
        blinkTimer: 0,
        lastGear: '',
        lastDrs: false,
        lastUnit: this.unit,
        manualCrackAlpha: null
      };

      const renderScreen = (telemetry, dt, force) => {
        if (!screenCtx) return false;
        state.blinkTimer += dt || 0;
        state.redrawAcc += dt || 0;
        const gear = telemetry.gearLabel || 'N';
        const drs = !!telemetry.drsActive;
        const dirty = force || gear !== state.lastGear || drs !== state.lastDrs || state.unit !== state.lastUnit;
        if (!dirty && state.redrawAcc < REDRAW_INTERVAL) return false;
        state.redrawAcc = 0;
        state.lastGear = gear;
        state.lastDrs = drs;
        state.lastUnit = state.unit;
        const blinkOn = Math.floor(state.blinkTimer * 7.5) % 2 === 0;
        drawFn(screenCtx, telemetry, profile, state.unit, blinkOn);
        return true;
      };

      /* Graceful degradation when THREE is not supplied (headless / fallback mode) */
      if (!THREE || !THREE.Group) {
        return {
          group: null,
          steeringPivot: null,
          screenCanvas: screenCanvas,
          screenCtx: screenCtx,
          screenTexture: null,
          ledMeshes: [],
          mirrorMeshes: [],
          windshieldMesh: null,
          setUnit: (u) => { state.unit = u === 'mph' ? 'mph' : 'kmh'; },
          update: (telemetry, dt) => {
            if (!telemetry) return;
            renderScreen(telemetry, dt, false);
          }
        };
      }

      const group = new THREE.Group();
      group.name = 'cockpit_' + category;

      /* Anchor relative to vehicle eyeOffset so driver camera looking toward +Z sees everything clearly. */
      const eye = (profile.camera && profile.camera.eyeOffset) || [0, 0.9, 0.1];
      const anchor = new THREE.Group();
      anchor.position.set(eye[0], eye[1], eye[2]);
      group.add(anchor);

      const screenTexture = screenCanvas ? new THREE.CanvasTexture(screenCanvas) : null;
      if (screenTexture) {
        if (THREE.SRGBColorSpace) screenTexture.colorSpace = THREE.SRGBColorSpace;
        screenTexture.needsUpdate = true;
      }

      const carbonCanvas = createCarbonPattern();
      const carbonTex = carbonCanvas ? new THREE.CanvasTexture(carbonCanvas) : null;
      if (carbonTex) {
        carbonTex.wrapS = THREE.RepeatWrapping;
        carbonTex.wrapT = THREE.RepeatWrapping;
        carbonTex.repeat.set(4, 2);
      }

      const accentHex = (profile.colors && profile.colors.accent) || '#22e3ff';
      const bodyHex = (profile.colors && profile.colors.body) || '#ff2e63';
      const interiorHex = (profile.colors && profile.colors.interior) || '#141720';

      const darkMat = new THREE.MeshStandardMaterial({ color: interiorHex, roughness: 0.78, metalness: 0.18 });
      const carbonMat = new THREE.MeshStandardMaterial({ color: '#1b1f29', map: carbonTex || null, roughness: 0.42, metalness: 0.35 });
      const metalMat = new THREE.MeshStandardMaterial({ color: '#b8c4d6', roughness: 0.25, metalness: 0.85 });
      const chromeMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.12, metalness: 0.96 });
      const gripMat = new THREE.MeshStandardMaterial({ color: '#121318', roughness: 0.92, metalness: 0.05 });
      const bodyMat = new THREE.MeshStandardMaterial({ color: bodyHex, roughness: 0.34, metalness: 0.45 });
      const accentGlowMat = new THREE.MeshStandardMaterial({
        color: accentHex, emissive: accentHex, emissiveIntensity: 0.8, roughness: 0.3, metalness: 0.2
      });
      const screenMat = new THREE.MeshBasicMaterial({ map: screenTexture || null, color: screenTexture ? 0xffffff : 0x112233 });
      const mirrorMatBase = () => new THREE.MeshStandardMaterial({ color: '#2b3c54', roughness: 0.08, metalness: 0.94, emissive: '#0c1828', emissiveIntensity: 0.25 });

      const crackCanvas = createCrackCanvas();
      const crackTex = crackCanvas ? new THREE.CanvasTexture(crackCanvas) : null;

      const createWindshield = (geom, pos, rot, opacity, tint) => {
        const mat = new THREE.MeshStandardMaterial({
          color: tint || '#a6d8ff',
          transparent: true,
          opacity: opacity,
          roughness: 0.06,
          metalness: 0.22,
          side: THREE.DoubleSide,
          depthWrite: false
        });
        const ws = new THREE.Mesh(geom, mat);
        ws.position.set(pos[0], pos[1], pos[2]);
        ws.rotation.set(rot[0], rot[1], rot[2]);
        ws.userData.crackAlpha = 0;

        let crackMesh = null;
        if (crackTex) {
          const cMat = new THREE.MeshBasicMaterial({
            map: crackTex, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false
          });
          crackMesh = new THREE.Mesh(geom, cMat);
          if (geom && geom.type === 'CylinderGeometry') {
            crackMesh.scale.set(0.992, 1, 0.992);
          } else {
            crackMesh.position.set(0, 0, -0.002);
          }
          ws.add(crackMesh);
        }
        ws.userData.setCrackAlpha = (a) => {
          const clamped = clamp(a || 0, 0, 1);
          ws.userData.crackAlpha = clamped;
          if (crackMesh && crackMesh.material) {
            crackMesh.material.opacity = clamped;
            crackMesh.visible = clamped > 0.01;
          }
        };
        if (crackMesh) crackMesh.visible = false;
        return ws;
      };

      const ledMeshes = [];
      const mirrorMeshes = [];
      let windshieldMesh = null;
      const steeringPivot = new THREE.Group();
      steeringPivot.name = 'steering_pivot';

      /* -------------------------------------------------------------------
       * 1. CAR COCKPIT
       * ------------------------------------------------------------------- */
      if (category === 'car') {
        const isSuper = profile.style === 'super';
        /* Sculpted dashboard cowl */
        const dash = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.24, 0.44), darkMat);
        dash.position.set(0.32, -0.22, 0.74);
        anchor.add(dash);

        const cowlTop = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.06, 0.48), carbonMat);
        cowlTop.position.set(0.32, -0.09, 0.75);
        cowlTop.rotation.x = 0.08;
        anchor.add(cowlTop);

        /* Driver binnacle hood */
        const hood = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.22), darkMat);
        hood.position.set(0.0, -0.03, 0.64);
        anchor.add(hood);

        /* Center console bridge */
        const consoleMesh = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.72), darkMat);
        consoleMesh.position.set(0.42, -0.34, 0.46);
        anchor.add(consoleMesh);

        /* Ambient cabin glow strip */
        const glowStrip = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.012, 0.02), accentGlowMat);
        glowStrip.position.set(0.32, -0.135, 0.515);
        anchor.add(glowStrip);

        /* Buttons / switchgear row */
        for (let i = 0; i < 6; i++) {
          const btnMat = i === 0 ? new THREE.MeshStandardMaterial({ color: '#ff2e63', emissive: '#ff2e63', emissiveIntensity: 0.4 }) : metalMat;
          const btn = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.022, 0.02), btnMat);
          btn.position.set(0.27 + i * 0.045, -0.18, 0.505);
          anchor.add(btn);
        }

        /* Instrument cluster screen facing driver (-Z) */
        const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.16), screenMat);
        screen.position.set(0.0, -0.075, 0.502);
        screen.rotation.y = Math.PI;
        screen.rotation.x = -0.14;
        anchor.add(screen);

        /* A-pillars & upper windshield header */
        const pillarL = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.62, 0.08), darkMat);
        pillarL.position.set(-0.42, 0.18, 0.66);
        pillarL.rotation.set(0.48, 0, -0.20);
        anchor.add(pillarL);

        const pillarR = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.62, 0.08), darkMat);
        pillarR.position.set(1.06, 0.18, 0.66);
        pillarR.rotation.set(0.48, 0, 0.20);
        anchor.add(pillarR);

        const header = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.06, 0.12), darkMat);
        header.position.set(0.32, 0.46, 0.46);
        anchor.add(header);

        /* Windshield with crackAlpha hook */
        windshieldMesh = createWindshield(new THREE.PlaneGeometry(1.48, 0.66), [0.32, 0.18, 0.62], [Math.PI * 0.18, Math.PI, 0], 0.14, isSuper ? '#9ecbff' : '#b7dcff');
        anchor.add(windshieldMesh);

        /* Left/Right side mirrors + interior rear-view mirror */
        const makeMirror = (w, h, pos, rotY) => {
          const shell = new THREE.Mesh(new THREE.BoxGeometry(w + 0.03, h + 0.03, 0.04), darkMat);
          shell.position.set(pos[0], pos[1], pos[2]);
          shell.rotation.y = rotY;
          const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mirrorMatBase());
          glass.position.set(0, 0, -0.022);
          glass.rotation.y = Math.PI;
          shell.add(glass);
          anchor.add(shell);
          mirrorMeshes.push(glass);
        };
        makeMirror(0.18, 0.10, [-0.56, 0.02, 0.56], 0.24);
        makeMirror(0.18, 0.10, [1.20, 0.02, 0.56], -0.24);
        makeMirror(0.24, 0.065, [0.32, 0.36, 0.48], 0.0);

        /* Rotating 3-spoke steering wheel */
        steeringPivot.position.set(0.0, -0.14, 0.38);
        steeringPivot.rotation.x = 0.24;
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.018, 12, 32), gripMat);
        steeringPivot.add(rim);
        /* Top center stripe */
        const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.02, 8, 8, 0.18), new THREE.MeshStandardMaterial({ color: accentHex, emissive: accentHex, emissiveIntensity: 0.45 }));
        stripe.rotation.z = Math.PI * 0.5 - 0.09;
        steeringPivot.add(stripe);
        /* Spokes */
        const spokeL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 0.018), metalMat);
        spokeL.position.set(-0.08, -0.01, 0);
        const spokeR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 0.018), metalMat);
        spokeR.position.set(0.08, -0.01, 0);
        const spokeB = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.14, 0.018), metalMat);
        spokeB.position.set(0, -0.08, 0);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.038, 18), darkMat);
        hub.rotation.x = Math.PI * 0.5;
        const emblem = new THREE.Mesh(new THREE.CircleGeometry(0.02, 16), accentGlowMat);
        emblem.position.set(0, 0, -0.021);
        emblem.rotation.y = Math.PI;
        steeringPivot.add(spokeL, spokeR, spokeB, hub, emblem);
        anchor.add(steeringPivot);

      /* -------------------------------------------------------------------
       * 2. FORMULA 1 COCKPIT
       * ------------------------------------------------------------------- */
      } else if (category === 'f1') {
        /* Open-wheel carbon monocoque tub sides */
        const tubL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.92), carbonMat);
        tubL.position.set(-0.32, -0.14, 0.48);
        const tubR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.92), carbonMat);
        tubR.position.set(0.32, -0.14, 0.48);
        const noseCone = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.80), bodyMat);
        noseCone.position.set(0, -0.22, 0.95);
        anchor.add(tubL, tubR, noseCone);

        /* Protective Titanium Halo arch */
        const haloMat = new THREE.MeshStandardMaterial({ color: '#3b4252', roughness: 0.28, metalness: 0.88 });
        const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.032, 0.34, 12), haloMat);
        pylon.position.set(0, 0.03, 0.72);
        pylon.rotation.x = 0.28;
        anchor.add(pylon);

        const haloCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.32, 0.02, 0.12),
          new THREE.Vector3(-0.30, 0.18, 0.42),
          new THREE.Vector3(-0.14, 0.21, 0.66),
          new THREE.Vector3(0.0, 0.20, 0.76),
          new THREE.Vector3(0.14, 0.21, 0.66),
          new THREE.Vector3(0.30, 0.18, 0.42),
          new THREE.Vector3(0.32, 0.02, 0.12)
        ]);
        const haloArch = new THREE.Mesh(new THREE.TubeGeometry(haloCurve, 28, 0.024, 10, false), haloMat);
        anchor.add(haloArch);

        /* Small aero visor strip */
        windshieldMesh = createWindshield(new THREE.PlaneGeometry(0.44, 0.08), [0, -0.05, 0.64], [0.22, Math.PI, 0], 0.18, '#a7f3ff');
        anchor.add(windshieldMesh);

        /* Side aero mirrors mounted on tub shoulders */
        [-0.44, 0.44].forEach((mx) => {
          const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.018, 0.02), carbonMat);
          stalk.position.set(mx * 0.84, -0.02, 0.56);
          const housing = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.055, 0.035), bodyMat);
          housing.position.set(mx, 0.0, 0.56);
          const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.10, 0.042), mirrorMatBase());
          glass.position.set(0, 0, -0.019);
          glass.rotation.y = Math.PI;
          housing.add(glass);
          anchor.add(stalk, housing);
          mirrorMeshes.push(glass);
        });

        /* Butterfly F1 steering wheel */
        steeringPivot.position.set(0, -0.10, 0.34);
        steeringPivot.rotation.x = 0.16;

        const plate = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.165, 0.022), carbonMat);
        steeringPivot.add(plate);

        /* Ergonomic butterfly side grips */
        const gripL = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.022, 0.145, 10), gripMat);
        gripL.position.set(-0.145, 0, 0.004);
        gripL.rotation.z = 0.08;
        const gripR = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.022, 0.145, 10), gripMat);
        gripR.position.set(0.145, 0, 0.004);
        gripR.rotation.z = -0.08;
        steeringPivot.add(gripL, gripR);

        /* Embedded OLED screen */
        const f1Screen = new THREE.Mesh(new THREE.PlaneGeometry(0.165, 0.082), screenMat);
        f1Screen.position.set(0, 0.018, -0.013);
        f1Screen.rotation.y = Math.PI;
        steeringPivot.add(f1Screen);

        /* Rotary multi-function knobs */
        const knobCols = ['#ef4444', '#38bdf8', '#facc15', '#22c55e'];
        for (let k = 0; k < 4; k++) {
          const kx = -0.075 + k * 0.05;
          const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.018, 12), new THREE.MeshStandardMaterial({ color: knobCols[k], roughness: 0.4, metalness: 0.3 }));
          knob.rotation.x = Math.PI * 0.5;
          knob.position.set(kx, -0.052, -0.018);
          steeringPivot.add(knob);
        }

        /* Side tactile buttons */
        const sideBtnCols = ['#facc15', '#22ff6a', '#3b82f6', '#ff2e63'];
        sideBtnCols.forEach((col, i) => {
          const b = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.018, 0.014), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.35 }));
          b.position.set(i < 2 ? -0.105 : 0.105, i % 2 === 0 ? 0.032 : -0.012, -0.016);
          steeringPivot.add(b);
        });

        /* 15 Individual 3D RPM Shift LEDs (5 green, 5 red, 5 blue) */
        for (let i = 0; i < 15; i++) {
          const baseCol = i < 5 ? '#16a34a' : (i < 10 ? '#dc2626' : '#2563eb');
          const offCol = '#1b2029';
          const ledMat = new THREE.MeshStandardMaterial({
            color: offCol, emissive: baseCol, emissiveIntensity: 0.08, roughness: 0.2, metalness: 0.1
          });
          const led = new THREE.Mesh(new THREE.SphereGeometry(0.0068, 8, 8), ledMat);
          led.position.set(-0.084 + i * 0.012, 0.072, -0.016);
          led.userData = { index: i, onColor: baseCol, threshold: 0.56 + (i / 14) * 0.40 };
          steeringPivot.add(led);
          ledMeshes.push(led);
        }

        anchor.add(steeringPivot);

      /* -------------------------------------------------------------------
       * 3. SUPERBIKE COCKPIT
       * ------------------------------------------------------------------- */
      } else if (category === 'superbike') {
        /* Upper fairing surround & bubble windscreen */
        const nose = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.28), bodyMat);
        nose.position.set(0, -0.22, 0.62);
        anchor.add(nose);

        windshieldMesh = createWindshield(new THREE.CylinderGeometry(0.24, 0.28, 0.42, 18, 1, true, -Math.PI * 0.42, Math.PI * 0.84), [0, 0.03, 0.54], [Math.PI * 0.24, Math.PI, 0], 0.22, '#99e6ff');
        anchor.add(windshieldMesh);

        /* Fairing side mirrors */
        [-0.36, 0.36].forEach((mx) => {
          const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.02, 0.025), darkMat);
          arm.position.set(mx * 0.72, -0.02, 0.58);
          arm.rotation.z = mx < 0 ? 0.32 : -0.32;
          const housing = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.07, 0.038), bodyMat);
          housing.position.set(mx, 0.03, 0.56);
          const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.055), mirrorMatBase());
          glass.position.set(0, 0, -0.021);
          glass.rotation.y = Math.PI;
          housing.add(glass);
          anchor.add(arm, housing);
          mirrorMeshes.push(glass);
        });

        /* Sporty TFT dash mounted forward on fairing stay */
        const tftFrame = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.135, 0.026), darkMat);
        tftFrame.position.set(0, -0.10, 0.50);
        tftFrame.rotation.x = -0.32;
        const tftScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.225, 0.112), screenMat);
        tftScreen.position.set(0, 0, -0.015);
        tftScreen.rotation.y = Math.PI;
        tftFrame.add(tftScreen);
        anchor.add(tftFrame);

        /* Clip-on handlebars pivoting with steerAngle */
        steeringPivot.position.set(0, -0.22, 0.38);
        const tripleClamp = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.032, 0.09), metalMat);
        steeringPivot.add(tripleClamp);
        [-0.085, 0.085].forEach((fx) => {
          const forkCap = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.04, 12), accentGlowMat);
          forkCap.position.set(fx, 0.018, 0);
          steeringPivot.add(forkCap);
        });

        const barL = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.24, 10), gripMat);
        barL.rotation.z = Math.PI * 0.5 - 0.18;
        barL.rotation.y = -0.22;
        barL.position.set(-0.20, -0.01, -0.02);
        const barR = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.24, 10), gripMat);
        barR.rotation.z = Math.PI * 0.5 + 0.18;
        barR.rotation.y = 0.22;
        barR.position.set(0.20, -0.01, -0.02);
        const leverL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.012, 0.014), metalMat);
        leverL.position.set(-0.21, -0.01, 0.045);
        const leverR = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.012, 0.014), metalMat);
        leverR.position.set(0.21, -0.01, 0.045);
        steeringPivot.add(barL, barR, leverL, leverR);
        anchor.add(steeringPivot);

      /* -------------------------------------------------------------------
       * 4. CRUISER COCKPIT
       * ------------------------------------------------------------------- */
      } else if (category === 'cruiser') {
        /* Chrome headlight nacelle / cowl */
        const cowl = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.22, 18), chromeMat);
        cowl.rotation.x = Math.PI * 0.5;
        cowl.position.set(0, -0.24, 0.58);
        anchor.add(cowl);

        /* Subtle small cruiser flyscreen */
        windshieldMesh = createWindshield(new THREE.PlaneGeometry(0.42, 0.24), [0, 0.02, 0.56], [0.28, Math.PI, 0], 0.14, '#fff2cf');
        anchor.add(windshieldMesh);

        /* Round chrome bezel speedometer screen facing driver (-Z) */
        const gaugeCase = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.12, 0.055, 24), chromeMat);
        gaugeCase.rotation.x = -Math.PI * 0.5 + 0.38;
        gaugeCase.position.set(0, -0.10, 0.48);
        const gaugeScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.11), screenMat);
        gaugeScreen.position.set(0, 0.03, 0);
        gaugeScreen.rotation.x = -Math.PI * 0.5;
        gaugeCase.add(gaugeScreen);
        anchor.add(gaugeCase);

        /* Swept wide chrome handlebars */
        steeringPivot.position.set(0, -0.18, 0.38);
        const cruiserBarCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.38, 0.03, -0.14),
          new THREE.Vector3(-0.24, 0.04, 0.0),
          new THREE.Vector3(-0.08, 0.01, 0.03),
          new THREE.Vector3(0.08, 0.01, 0.03),
          new THREE.Vector3(0.24, 0.04, 0.0),
          new THREE.Vector3(0.38, 0.03, -0.14)
        ]);
        const wideBar = new THREE.Mesh(new THREE.TubeGeometry(cruiserBarCurve, 24, 0.018, 10, false), chromeMat);
        steeringPivot.add(wideBar);

        /* Thick cruiser rubber grips */
        [-0.36, 0.36].forEach((gx) => {
          const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.023, 0.13, 12), gripMat);
          grip.rotation.z = Math.PI * 0.5;
          grip.rotation.y = gx < 0 ? 0.58 : -0.58;
          grip.position.set(gx, 0.03, -0.12);
          steeringPivot.add(grip);

          /* Twin round chrome mirrors on handlebars */
          const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 8), chromeMat);
          stem.position.set(gx * 0.78, 0.12, -0.04);
          stem.rotation.z = gx < 0 ? 0.22 : -0.22;
          const mCase = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.022, 18), chromeMat);
          mCase.rotation.x = Math.PI * 0.5;
          mCase.position.set(gx * 0.88, 0.19, -0.04);
          const mGlass = new THREE.Mesh(new THREE.CircleGeometry(0.056, 18), mirrorMatBase());
          mGlass.position.set(0, -0.012, 0);
          mGlass.rotation.x = Math.PI * 0.5;
          mCase.add(mGlass);
          steeringPivot.add(stem, mCase);
          mirrorMeshes.push(mGlass);
        });
        anchor.add(steeringPivot);

      /* -------------------------------------------------------------------
       * 5. MOTOGP COCKPIT (authentically NO mirrors!)
       * ------------------------------------------------------------------- */
      } else {
        /* Aggressive carbon nose fairing & tall clear racing bubble */
        const noseCarbon = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.30), carbonMat);
        noseCarbon.position.set(0, -0.21, 0.62);
        anchor.add(noseCarbon);

        windshieldMesh = createWindshield(new THREE.CylinderGeometry(0.21, 0.26, 0.44, 18, 1, true, -Math.PI * 0.46, Math.PI * 0.92), [0, 0.05, 0.54], [Math.PI * 0.22, Math.PI, 0], 0.24, '#e6f6ff');
        anchor.add(windshieldMesh);

        /* Ultra-dense FIM racing TFT + carbon cowl */
        const dashMount = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.145, 0.025), carbonMat);
        dashMount.position.set(0, -0.10, 0.49);
        dashMount.rotation.x = -0.26;
        const gpScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.12), screenMat);
        gpScreen.position.set(0, 0, -0.014);
        gpScreen.rotation.y = Math.PI;
        dashMount.add(gpScreen);

        /* 7 tiny 3D shift LEDs above FIM TFT */
        for (let i = 0; i < 7; i++) {
          const baseCol = i < 2 ? '#22c55e' : (i < 5 ? '#facc15' : '#ef4444');
          const ledMat = new THREE.MeshStandardMaterial({ color: '#1b2029', emissive: baseCol, emissiveIntensity: 0.08, roughness: 0.2 });
          const led = new THREE.Mesh(new THREE.SphereGeometry(0.006, 8, 8), ledMat);
          led.position.set(-0.072 + i * 0.024, 0.068, -0.016);
          led.userData = { index: i, onColor: baseCol, threshold: 0.64 + (i / 6) * 0.33 };
          dashMount.add(led);
          ledMeshes.push(led);
        }
        anchor.add(dashMount);

        /* Racing clip-ons + thumb brake + steering damper */
        steeringPivot.position.set(0, -0.22, 0.37);
        const gpClamp = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.028, 0.08), carbonMat);
        const damper = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.20, 10), new THREE.MeshStandardMaterial({ color: '#facc15', metalness: 0.85, roughness: 0.25 }));
        damper.rotation.z = Math.PI * 0.5;
        damper.position.set(0, 0.024, 0.028);
        steeringPivot.add(gpClamp, damper);

        const barL = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.22, 10), gripMat);
        barL.rotation.z = Math.PI * 0.5 - 0.22;
        barL.rotation.y = -0.26;
        barL.position.set(-0.19, -0.015, -0.02);
        const barR = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.22, 10), gripMat);
        barR.rotation.z = Math.PI * 0.5 + 0.22;
        barR.rotation.y = 0.26;
        barR.position.set(0.19, -0.015, -0.02);
        const thumbBrake = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.012, 0.03), new THREE.MeshStandardMaterial({ color: '#ef4444', metalness: 0.6, roughness: 0.3 }));
        thumbBrake.position.set(-0.16, 0.008, -0.005);
        const switchCube = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.034, 0.032), darkMat);
        switchCube.position.set(-0.13, 0.004, -0.012);
        steeringPivot.add(barL, barR, thumbBrake, switchCube);
        anchor.add(steeringPivot);
      }

      /* Initial neutral screen draw */
      renderScreen({ speedKmh: 0, speedMph: 0, rpm: (profile.engine && profile.engine.idleRpm) || 900, redlineRpm: (profile.engine && profile.engine.redlineRpm) || 7000, rpmFrac: 0.12, gearLabel: 'N', fuelPct: 1, engineTempC: 88, ersSoC: 1, ersMode: 'balanced' }, 0, true);
      if (screenTexture) screenTexture.needsUpdate = true;

      const isBike = category === 'superbike' || category === 'cruiser' || category === 'motogp';

      return {
        group: group,
        steeringPivot: steeringPivot,
        screenCanvas: screenCanvas,
        screenCtx: screenCtx,
        screenTexture: screenTexture,
        ledMeshes: ledMeshes,
        mirrorMeshes: mirrorMeshes,
        windshieldMesh: windshieldMesh,
        setUnit: (u) => {
          state.unit = u === 'mph' ? 'mph' : 'kmh';
          state.lastUnit = '';
        },
        update: (telemetry, dt) => {
          if (!telemetry) return;
          const stepDt = dt || 0.016;
          const steerAngle = telemetry.steerAngle || 0;

          /* Steering wheel / handlebar rotation */
          if (category === 'f1') {
            steeringPivot.rotation.z = -steerAngle * 2.6;
          } else if (isBike) {
            steeringPivot.rotation.y = steerAngle * 0.85;
          } else {
            steeringPivot.rotation.z = -steerAngle * 4.5;
          }

          /* 3D shift LEDs (F1 15-LED array + MotoGP 7-LED strip) */
          const rpmFrac = clamp(telemetry.rpmFrac != null ? telemetry.rpmFrac : (telemetry.rpm || 0) / Math.max(1, telemetry.redlineRpm || 7000), 0, 1.05);
          const warn = telemetry.warnings || {};
          const blinkOn = Math.floor(state.blinkTimer * 9.0) % 2 === 0;
          const shiftFlash = !!(telemetry.overRev || warn.shift || (telemetry.shiftLight || 0) > 0.92);
          for (let i = 0; i < ledMeshes.length; i++) {
            const led = ledMeshes[i];
            const isOn = shiftFlash ? blinkOn : (rpmFrac >= led.userData.threshold);
            led.material.color.set(isOn ? led.userData.onColor : '#1b2029');
            led.material.emissiveIntensity = isOn ? 2.2 : 0.06;
          }

          /* Windshield crack overlay from damage (unless overridden) */
          if (windshieldMesh && windshieldMesh.userData.setCrackAlpha) {
            const dmg = telemetry.damage;
            if (dmg && dmg.zones && dmg.zones.windshield != null) {
              windshieldMesh.userData.setCrackAlpha(dmg.zones.windshield);
            } else if (dmg && dmg.overall != null) {
              windshieldMesh.userData.setCrackAlpha(clamp((dmg.overall - 0.15) * 1.1, 0, 0.9));
            }
          }

          /* Mirror tint response (subtle glare/speed shift) */
          const speedFrac = clamp((telemetry.speedKmh || 0) / 320, 0, 1);
          for (let i = 0; i < mirrorMeshes.length; i++) {
            const m = mirrorMeshes[i];
            if (m.material && m.material.emissiveIntensity != null) {
              m.material.emissiveIntensity = 0.18 + speedFrac * 0.22;
            }
          }

          /* Throttled ~30 Hz canvas instrument cluster update */
          const didDraw = renderScreen(telemetry, stepDt, false);
          if (didDraw && screenTexture) {
            screenTexture.needsUpdate = true;
          }
        }
      };
    }
  }

  LD.Cockpit.CockpitBuilder = CockpitBuilder;
})();
