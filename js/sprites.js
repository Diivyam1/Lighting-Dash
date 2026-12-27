/* Lighting Dash — hand-drawn vehicle and roadside art. All art is made with canvas paths. */
(function () {
  'use strict';

  const U = LD.Utils;

  function makeCanvas(w, h) {
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    return cv;
  }

  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  /* ---------- Car (rear view), design space 260 x 180 ---------- */
  function drawCar(ctx, c, opts) {
    opts = opts || {};
    const flame = opts.flame || 0;
    const t = opts.time || 0;
    const style = opts.style || 'coupe';

    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.beginPath();
    ctx.ellipse(130, 172, 108, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#07070d';
    rr(ctx, 26, 118, 38, 52, 9); ctx.fill();
    rr(ctx, 196, 118, 38, 52, 9); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    rr(ctx, 33, 130, 9, 24, 4); ctx.fill();
    rr(ctx, 203, 130, 9, 24, 4); ctx.fill();

    if (flame > 0.05) {
      for (const fx of [96, 164]) {
        const len = 26 + Math.sin(t * 40 + fx) * 6;
        const grad = ctx.createLinearGradient(0, 150, 0, 150 + len);
        grad.addColorStop(0, 'rgba(180,245,255,0.95)');
        grad.addColorStop(0.5, 'rgba(60,190,255,0.8)');
        grad.addColorStop(1, 'rgba(60,80,255,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(fx - 9, 150);
        ctx.quadraticCurveTo(fx - 5, 150 + len * 0.6, fx, 150 + len);
        ctx.quadraticCurveTo(fx + 5, 150 + len * 0.6, fx + 9, 150);
        ctx.closePath();
        ctx.fill();
      }
    }

    ctx.fillStyle = c.dark;
    rr(ctx, 30, 140, 200, 28, 10); ctx.fill();
    ctx.fillStyle = '#111827';
    rr(ctx, 86, 148, 20, 10, 4); ctx.fill();
    rr(ctx, 154, 148, 20, 10, 4); ctx.fill();

    const bodyGrad = ctx.createLinearGradient(0, 74, 0, 152);
    bodyGrad.addColorStop(0, c.body);
    bodyGrad.addColorStop(1, c.dark);
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(58, 78);
    ctx.lineTo(202, 78);
    ctx.quadraticCurveTo(232, 96, 236, 146);
    ctx.quadraticCurveTo(130, 160, 24, 146);
    ctx.quadraticCurveTo(28, 96, 58, 78);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(60, 82);
    ctx.lineTo(200, 82);
    ctx.stroke();

    const winGrad = ctx.createLinearGradient(0, 42, 0, 84);
    winGrad.addColorStop(0, 'rgba(160,220,255,0.55)');
    winGrad.addColorStop(1, 'rgba(12,18,48,0.95)');
    ctx.fillStyle = winGrad;
    ctx.beginPath();
    ctx.moveTo(78, 80);
    ctx.lineTo(96, 46);
    ctx.quadraticCurveTo(130, 40, 164, 46);
    ctx.lineTo(182, 80);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = c.dark;
    ctx.lineWidth = 5;
    ctx.stroke();

    /* Rear wing / roof extras depend on the body style. */
    if (style === 'super') {
      ctx.fillStyle = c.dark;
      rr(ctx, 30, 64, 200, 11, 5); ctx.fill();
      rr(ctx, 26, 54, 14, 26, 4); ctx.fill();
      rr(ctx, 220, 54, 14, 26, 4); ctx.fill();
      ctx.fillStyle = c.accent;
      rr(ctx, 36, 67, 188, 4, 2); ctx.fill();
    } else if (style === 'muscle') {
      ctx.fillStyle = c.dark;
      rr(ctx, 54, 74, 152, 7, 3); ctx.fill();
      ctx.fillStyle = c.accent;
      rr(ctx, 112, 60, 12, 66, 4); ctx.fill();
      rr(ctx, 136, 60, 12, 66, 4); ctx.fill();
    } else if (style === 'rally') {
      ctx.fillStyle = c.dark;
      rr(ctx, 58, 72, 144, 7, 3); ctx.fill();
      rr(ctx, 72, 38, 116, 10, 5); ctx.fill();
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = '#fff7ae';
        ctx.beginPath();
        ctx.arc(86 + i * 29, 38, 8, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = c.dark;
      rr(ctx, 44, 70, 172, 9, 4); ctx.fill();
      rr(ctx, 44, 62, 12, 20, 3); ctx.fill();
      rr(ctx, 204, 62, 12, 20, 3); ctx.fill();
      ctx.fillStyle = c.accent;
      rr(ctx, 48, 72, 164, 3, 2); ctx.fill();
    }

    ctx.save();
    ctx.shadowColor = '#ff2440';
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#ff2e4d';
    if (style === 'muscle') {
      for (const lx of [62, 92, 168, 198]) {
        ctx.beginPath();
        ctx.arc(lx, 115, 9, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (style === 'rally') {
      rr(ctx, 46, 108, 44, 12, 6); ctx.fill();
      rr(ctx, 170, 108, 44, 12, 6); ctx.fill();
    } else if (style === 'super') {
      rr(ctx, 40, 106, 74, 8, 4); ctx.fill();
      rr(ctx, 146, 106, 74, 8, 4); ctx.fill();
    } else {
      rr(ctx, 42, 108, 62, 11, 5); ctx.fill();
      rr(ctx, 156, 108, 62, 11, 5); ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle = c.accent;
    if (style !== 'muscle') {
      rr(ctx, 106, 111, 48, 5, 2); ctx.fill();
    }

    ctx.fillStyle = '#0f172a';
    rr(ctx, 108, 128, 44, 16, 3); ctx.fill();
    ctx.fillStyle = c.accent;
    ctx.font = 'bold 10px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('LD-01', 130, 136);

    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(30, 144);
    ctx.quadraticCurveTo(46, 112, 60, 146);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(230, 144);
    ctx.quadraticCurveTo(214, 112, 200, 146);
    ctx.stroke();

    if (style === 'rally') {
      ctx.fillStyle = '#0f172a';
      rr(ctx, 20, 152, 46, 16, 4); ctx.fill();
      rr(ctx, 194, 152, 46, 16, 4); ctx.fill();
    }
  }

  /* ---------- Bike and rider (rear view), design space 220 x 200 ---------- */
  function drawBike(ctx, c, opts) {
    opts = opts || {};
    const flame = opts.flame || 0;
    const t = opts.time || 0;
    const style = opts.style || 'sport';

    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.beginPath();
    ctx.ellipse(110, 192, 62, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    const pipe = ctx.createLinearGradient(0, 126, 0, 140);
    pipe.addColorStop(0, '#cbd5e1');
    pipe.addColorStop(1, '#475569');
    ctx.fillStyle = pipe;
    rr(ctx, 52, 126, 34, 14, 6); ctx.fill();
    rr(ctx, 134, 126, 34, 14, 6); ctx.fill();
    ctx.fillStyle = '#0f172a';
    rr(ctx, 50, 130, 8, 7, 3); ctx.fill();
    rr(ctx, 162, 130, 8, 7, 3); ctx.fill();

    if (flame > 0.05) {
      for (const fx of [58, 162]) {
        const len = 22 + Math.sin(t * 42 + fx) * 5;
        const grad = ctx.createLinearGradient(0, 140, 0, 140 + len);
        grad.addColorStop(0, 'rgba(180,245,255,0.95)');
        grad.addColorStop(0.55, 'rgba(60,190,255,0.8)');
        grad.addColorStop(1, 'rgba(60,80,255,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(fx - 7, 140);
        ctx.quadraticCurveTo(fx - 4, 140 + len * 0.6, fx, 140 + len);
        ctx.quadraticCurveTo(fx + 4, 140 + len * 0.6, fx + 7, 140);
        ctx.closePath();
        ctx.fill();
      }
    }

    ctx.fillStyle = '#06060c';
    rr(ctx, 82, 108, 56, 84, 22); ctx.fill();
    ctx.fillStyle = 'rgba(148,163,184,0.35)';
    rr(ctx, 100, 128, 20, 44, 8); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.10)';
    ctx.lineWidth = 2;
    for (let y = 122; y < 184; y += 12) {
      ctx.beginPath();
      ctx.moveTo(88, y);
      ctx.lineTo(132, y + 3);
      ctx.stroke();
    }
    ctx.fillStyle = '#1f2937';
    rr(ctx, 60, 146, 20, 8, 3); ctx.fill();
    rr(ctx, 140, 146, 20, 8, 3); ctx.fill();

    const bodyGrad = ctx.createLinearGradient(0, 84, 0, 150);
    bodyGrad.addColorStop(0, c.body);
    bodyGrad.addColorStop(1, c.dark);
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(74, 96);
    ctx.quadraticCurveTo(110, 82, 146, 96);
    ctx.lineTo(138, 128);
    ctx.quadraticCurveTo(110, 140, 82, 128);
    ctx.closePath();
    ctx.fill();

    ctx.save();
    ctx.shadowColor = '#ff2440';
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#ff2e4d';
    rr(ctx, 94, 112, 32, 8, 4); ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#0f172a';
    rr(ctx, 98, 126, 24, 12, 2); ctx.fill();

    ctx.fillStyle = c.dark;
    rr(ctx, 58, 120, 18, 40, 8); ctx.fill();
    rr(ctx, 144, 120, 18, 40, 8); ctx.fill();
    ctx.fillStyle = '#0b0f1a';
    rr(ctx, 54, 152, 24, 12, 5); ctx.fill();
    rr(ctx, 142, 152, 24, 12, 5); ctx.fill();

    const suitGrad = ctx.createLinearGradient(0, 26, 0, 120);
    suitGrad.addColorStop(0, c.body);
    suitGrad.addColorStop(1, c.dark);
    ctx.fillStyle = suitGrad;
    ctx.beginPath();
    ctx.moveTo(76, 116);
    ctx.quadraticCurveTo(62, 72, 78, 40);
    ctx.quadraticCurveTo(110, 24, 142, 40);
    ctx.quadraticCurveTo(158, 72, 144, 116);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = c.accent;
    rr(ctx, 105, 44, 10, 62, 5); ctx.fill();

    ctx.strokeStyle = c.dark;
    ctx.lineWidth = 15;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(80, 48);
    ctx.quadraticCurveTo(46, 58, 38, 88);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(140, 48);
    ctx.quadraticCurveTo(174, 58, 182, 88);
    ctx.stroke();

    ctx.fillStyle = '#0b0f1a';
    ctx.beginPath();
    ctx.arc(38, 90, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(182, 90, 8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = c.body;
    ctx.beginPath();
    ctx.arc(110, 30, 25, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.arc(110, 30, 25, 0.2, Math.PI - 0.2);
    ctx.fill();
    ctx.fillStyle = c.accent;
    rr(ctx, 85, 24, 50, 6, 3); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.ellipse(100, 18, 9, 5, -0.4, 0, Math.PI * 2);
    ctx.fill();

    if (style === 'cruiser') {
      /* Saddle bags and a wide bar. */
      ctx.fillStyle = '#0f172a';
      rr(ctx, 26, 120, 48, 38, 12); ctx.fill();
      rr(ctx, 146, 120, 48, 38, 12); ctx.fill();
      ctx.fillStyle = c.accent;
      rr(ctx, 30, 128, 40, 5, 2); ctx.fill();
      rr(ctx, 150, 128, 40, 5, 2); ctx.fill();
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(24, 82);
      ctx.lineTo(64, 88);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(196, 82);
      ctx.lineTo(156, 88);
      ctx.stroke();
    } else if (style === 'super') {
      /* Fairing winglets and a race tail. */
      ctx.fillStyle = c.dark;
      ctx.beginPath();
      ctx.moveTo(64, 78); ctx.lineTo(30, 86); ctx.lineTo(58, 96); ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(156, 78); ctx.lineTo(190, 86); ctx.lineTo(162, 96); ctx.closePath(); ctx.fill();
      ctx.fillStyle = c.accent;
      rr(ctx, 80, 74, 60, 6, 3); ctx.fill();
    }
  }

  function colorsFrom(color, vehicle) {
    if (vehicle === 'bike') {
      return { body: color, dark: U.shade(color, -0.55), accent: '#f8fafc' };
    }
    return { body: color, dark: U.shade(color, -0.58), accent: '#f1f5f9' };
  }

  function makeRacerSprite(color, model) {
    const colors = colorsFrom(color, model.type);
    if (model.type === 'bike') {
      const cv = makeCanvas(220, 200);
      drawBike(cv.getContext('2d'), colors, { style: model.style });
      return cv;
    }
    const cv = makeCanvas(260, 180);
    drawCar(cv.getContext('2d'), colors, { style: model.style });
    return cv;
  }

  /* ---------- Roadside props ---------- */
  function makeLampSprite() {
    const cv = makeCanvas(160, 300);
    const ctx = cv.getContext('2d');
    const g = ctx.createLinearGradient(64, 0, 84, 0);
    g.addColorStop(0, '#334155');
    g.addColorStop(0.5, '#94a3b8');
    g.addColorStop(1, '#1e293b');
    ctx.fillStyle = g;
    ctx.fillRect(66, 48, 12, 250);
    ctx.fillStyle = '#1e293b';
    rr(ctx, 52, 286, 40, 13, 4); ctx.fill();
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(72, 52);
    ctx.quadraticCurveTo(76, 26, 112, 26);
    ctx.stroke();
    ctx.save();
    ctx.shadowColor = '#4ff3ff';
    ctx.shadowBlur = 30;
    ctx.fillStyle = '#f0fdff';
    ctx.beginPath();
    ctx.ellipse(118, 32, 24, 11, 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return cv;
  }

  function makePalmSprite() {
    const cv = makeCanvas(220, 300);
    const ctx = cv.getContext('2d');
    ctx.strokeStyle = '#3b2a4a';
    ctx.lineWidth = 15;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(110, 296);
    ctx.quadraticCurveTo(96, 200, 118, 110);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = 4;
    for (let i = 0; i < 7; i++) {
      const y = 262 - i * 24;
      ctx.beginPath();
      ctx.moveTo(104, y);
      ctx.lineTo(122, y - 4);
      ctx.stroke();
    }
    const cx = 118, cy = 106;
    ctx.strokeStyle = '#0f5550';
    ctx.lineWidth = 13;
    ctx.lineCap = 'round';
    const fronds = [[-1, -0.5], [-1, 0.3], [-0.4, -1], [0.4, -1], [1, -0.5], [1, 0.3]];
    for (const f of fronds) {
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.quadraticCurveTo(cx + f[0] * 70, cy + f[1] * 50 - 30, cx + f[0] * 106, cy + f[1] * 45 + 24);
      ctx.stroke();
    }
    ctx.fillStyle = '#113c3c';
    ctx.beginPath();
    ctx.arc(cx, cy, 14, 0, Math.PI * 2);
    ctx.fill();
    return cv;
  }

  function makeBillboardSprite(text, colorA, colorB) {
    const cv = makeCanvas(360, 240);
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(100, 150, 14, 90);
    ctx.fillRect(246, 150, 14, 90);
    const g = ctx.createLinearGradient(0, 10, 360, 150);
    g.addColorStop(0, colorA);
    g.addColorStop(1, colorB);
    ctx.fillStyle = g;
    rr(ctx, 14, 8, 332, 150, 12); ctx.fill();
    ctx.save();
    ctx.shadowColor = '#ff4fd8';
    ctx.shadowBlur = 22;
    ctx.strokeStyle = '#ff4fd8';
    ctx.lineWidth = 6;
    rr(ctx, 14, 8, 332, 150, 12); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#fde047';
    ctx.font = 'italic 900 46px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 180, 86);
    ctx.fillStyle = '#22d3ee';
    ctx.fillRect(60, 122, 240, 6);
    return cv;
  }

  function makeSignSprite(flip) {
    const cv = makeCanvas(160, 190);
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#334155';
    ctx.fillRect(74, 110, 12, 80);
    ctx.save();
    ctx.translate(80, 74);
    ctx.scale(flip ? -1 : 1, 1);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#0b1020';
    rr(ctx, -44, -44, 88, 88, 10); ctx.fill();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 6;
    rr(ctx, -44, -44, 88, 88, 10); ctx.stroke();
    ctx.rotate(-Math.PI / 4);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 9;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (const ox of [-14, 8]) {
      ctx.beginPath();
      ctx.moveTo(ox - 8, -18);
      ctx.lineTo(ox + 4, 0);
      ctx.lineTo(ox - 8, 18);
      ctx.stroke();
    }
    ctx.restore();
    return cv;
  }

  function build() {
    const racers = {};
    LD.CONFIG.ai.forEach((def, i) => {
      racers['ai-' + i] = makeRacerSprite(def.color, LD.CONFIG.vehicles[def.model]);
    });
    const props = {
      lamp: makeLampSprite(),
      palm: makePalmSprite(),
      signR: makeSignSprite(false),
      signL: makeSignSprite(true),
      billboard0: makeBillboardSprite('LIGHTING DASH', '#1e1b4b', '#701a75'),
      billboard1: makeBillboardSprite('NITRO', '#0c4a6e', '#1e1b4b'),
      billboard2: makeBillboardSprite('TURBO', '#4a044e', '#7c2d12'),
      billboard3: makeBillboardSprite('NEON', '#0f172a', '#155e75')
    };
    return { racers, props };
  }

  LD.VehicleArt = { drawCar, drawBike, colorsFrom, makeRacerSprite };
  LD.Sprites = { build, makeCanvas };
})();
