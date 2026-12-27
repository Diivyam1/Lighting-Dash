/* Lighting Dash — pseudo-3D road renderer, background scenery and player art. */
(function () {
  'use strict';

  const C = LD.CONFIG;
  const U = LD.Utils;

  function poly(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.lineTo(x3, y3);
    ctx.lineTo(x4, y4);
    ctx.closePath();
    ctx.fill();
  }

  LD.Renderer = class {
    constructor(canvas, sprites) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.sprites = sprites;
      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.dpr = 1;
      this.track = null;
      this.segments = [];
      this.palette = LD.PALETTES.night;
      this.bg = { stars: [], mountains: [], skyline: null };
      this.resize();
      window.addEventListener('resize', () => this.resize());
    }

    resize() {
      const w = Math.max(320, window.innerWidth);
      const h = Math.max(240, window.innerHeight);
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.floor(w * this.dpr);
      this.canvas.height = Math.floor(h * this.dpr);
      this.canvas.style.width = w + 'px';
      this.canvas.style.height = h + 'px';
      this.width = w;
      this.height = h;
    }

    setTrack(track) {
      this.track = track;
      this.segments = track.segments;
      this.palette = track.palette;
      this.buildBackground(track.def.seed);
    }

    buildBackground(seed) {
      const rand = U.rng((seed ^ 0x9e3779b9) >>> 0);
      const stars = [];
      for (let i = 0; i < 140; i++) {
        stars.push({
          x: rand(),
          y: rand() * 0.62,
          r: 0.6 + rand() * 1.5,
          tw: rand() * Math.PI * 2,
          sp: 0.6 + rand() * 2
        });
      }
      const mountains = [];
      for (let i = 0; i < 24; i++) {
        const t = i / 23;
        const edge = Math.min(1, Math.min(t, 1 - t) * 6);
        mountains.push((0.3 + rand() * 0.7) * edge);
      }
      this.bg = { stars, mountains, skyline: this.buildSkyline(seed) };
    }

    buildSkyline(seed) {
      const rand = U.rng((seed ^ 0x51ed270b) >>> 0);
      const pal = this.palette;
      const sw = 2048, sh = 300;
      const cv = LD.Sprites.makeCanvas(sw, sh);
      const ctx = cv.getContext('2d');
      const buildings = [];
      let x = 0;
      while (x < sw) {
        const bw = 64 + rand() * 130;
        const bh = 60 + rand() * 195;
        const color = rand() < 0.5 ? pal.skyline : pal.skylineLight;
        const windows = [];
        const cols = Math.floor((bw - 8) / 16);
        const rows = Math.floor((bh - 10) / 18);
        for (let i = 0; i < cols; i++) {
          for (let j = 0; j < rows; j++) {
            if (rand() < 0.3) windows.push([8 + i * 16, 8 + j * 18]);
          }
        }
        const antenna = rand() < 0.3 ? 18 + rand() * 28 : 0;
        buildings.push({ x: x, w: bw, h: bh, color: color, windows: windows, antenna: antenna });
        x += bw + 4 + rand() * 12;
      }
      for (const b of buildings) {
        for (let copy = 0; copy < 2; copy++) {
          const bx = copy === 0 ? b.x : b.x - sw;
          if (bx + b.w < 0) continue;
          const top = sh - b.h;
          ctx.fillStyle = b.color;
          ctx.fillRect(bx, top, b.w, b.h);
          if (b.antenna) ctx.fillRect(bx + b.w * 0.42, top - b.antenna, 5, b.antenna);
          ctx.fillStyle = pal.window;
          for (let k = 0; k < b.windows.length; k++) {
            ctx.fillRect(bx + b.windows[k][0], top + b.windows[k][1], 7, 9);
          }
        }
      }
      return cv;
    }

    findSegment(z) {
      const segs = this.segments;
      const i = Math.floor(U.mod(z, this.track.length) / C.segmentLength) % segs.length;
      return segs[i];
    }

    project(p, cameraX, cameraY, cameraZ, cameraDepth, W, H, roadWidth) {
      p.camera.x = (p.world.x || 0) - cameraX;
      p.camera.y = (p.world.y || 0) - cameraY;
      p.camera.z = (p.world.z || 0) - cameraZ;
      const z = Math.max(p.camera.z, 1);
      p.screen.scale = cameraDepth / z;
      p.screen.x = Math.round(W / 2 + p.screen.scale * p.camera.x * W / 2);
      p.screen.y = Math.round(H / 2 - p.screen.scale * p.camera.y * H / 2);
      p.screen.w = Math.round(p.screen.scale * roadWidth * W / 2);
    }

    /* ---------- Background ---------- */
    drawBackground(state) {
      const ctx = this.ctx, W = this.width, H = this.height, pal = this.palette;
      const horizon = Math.round(H * 0.5);
      const bg = state.bgOffset || 0;

      const g = ctx.createLinearGradient(0, 0, 0, horizon);
      g.addColorStop(0, pal.skyTop);
      g.addColorStop(0.55, pal.skyMid);
      g.addColorStop(1, pal.skyBottom);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, horizon + 2);

      /* Stars */
      const t = state.time || 0;
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < this.bg.stars.length; i++) {
        const s = this.bg.stars[i];
        const a = 0.35 + 0.45 * Math.sin(t * s.sp + s.tw);
        if (a <= 0.03) continue;
        ctx.globalAlpha = Math.min(0.85, a);
        const sx = U.mod(s.x * W - bg * 0.08, W);
        ctx.fillRect(sx, s.y * horizon * 0.92, s.r, s.r);
      }
      ctx.globalAlpha = 1;

      /* Sun with retro stripes */
      const sunR = Math.min(W, H) * 0.21;
      const sunY = horizon - sunR * 0.28;
      const cycle = W + sunR * 4;
      const sunX = U.mod(W * 0.62 - bg * 0.2 + sunR * 2, cycle) - sunR * 2;
      ctx.save();
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
      ctx.clip();
      const sg = ctx.createLinearGradient(0, sunY - sunR, 0, sunY + sunR);
      sg.addColorStop(0, pal.sunTop);
      sg.addColorStop(1, pal.sunBottom);
      ctx.fillStyle = sg;
      ctx.fillRect(sunX - sunR, sunY - sunR, sunR * 2, sunR * 2);
      ctx.fillStyle = pal.skyBottom;
      for (let i = 0; i < 7; i++) {
        const yy = sunY + sunR * (0.06 + i * 0.125);
        const hh = sunR * (0.028 + i * 0.018);
        ctx.fillRect(sunX - sunR, yy, sunR * 2, hh);
      }
      ctx.restore();

      /* Horizon glow */
      const hg = ctx.createLinearGradient(0, horizon - H * 0.07, 0, horizon + 2);
      hg.addColorStop(0, 'rgba(0,0,0,0)');
      hg.addColorStop(1, pal.horizonGlow);
      ctx.fillStyle = hg;
      ctx.fillRect(0, horizon - H * 0.07, W, H * 0.07 + 2);

      this.drawMountains(bg, horizon);

      /* City skyline layer */
      const sky = this.bg.skyline;
      if (sky) {
        const dh = H * 0.27;
        const dw = sky.width * (dh / sky.height);
        const off = -U.mod(bg * 0.5, dw);
        ctx.save();
        ctx.globalAlpha = 0.96;
        for (let x = off - dw; x < W + dw; x += dw) {
          if (x + dw < 0 || x > W) continue;
          ctx.drawImage(sky, x, horizon - dh + 2, dw, dh);
        }
        ctx.restore();
      }
    }

    drawMountains(bg, horizon) {
      const ctx = this.ctx, W = this.width;
      const pal = this.palette;
      const m = this.bg.mountains;
      if (!m.length) return;
      const mh = U.clamp(this.height * 0.16, 60, 190);
      const baseY = horizon + 2;
      const P = Math.max(W * 1.2, 900);
      const off = U.mod(bg * 0.3, P);
      ctx.fillStyle = pal.mountain;
      for (let k = 0; k < 2; k++) {
        const ox = -off + k * P;
        if (ox > W) break;
        ctx.beginPath();
        ctx.moveTo(ox, baseY);
        for (let i = 0; i < m.length; i++) {
          ctx.lineTo(ox + (i / (m.length - 1)) * P, baseY - m[i] * mh);
        }
        ctx.lineTo(ox + P, baseY);
        ctx.closePath();
        ctx.fill();
      }
    }

    /* ---------- Road ---------- */
    drawRoadSegment(seg) {
      const ctx = this.ctx, W = this.width;
      const p1 = seg.p1.screen, p2 = seg.p2.screen;
      const x1 = p1.x, y1 = p1.y, w1 = p1.w;
      const x2 = p2.x, y2 = p2.y, w2 = p2.w;
      if (y1 <= y2) return;
      const pal = this.palette;
      const col = pal[seg.colorIndex] || pal.light;
      const lanes = C.lanes;

      ctx.fillStyle = col.grass;
      ctx.fillRect(0, y2, W, y1 - y2);

      const r1 = w1 / 7, r2 = w2 / 7;
      poly(ctx, x1 - w1 - r1, y1, x1 - w1, y1, x2 - w2, y2, x2 - w2 - r2, y2, col.rumble);
      poly(ctx, x1 + w1 + r1, y1, x1 + w1, y1, x2 + w2, y2, x2 + w2 + r2, y2, col.rumble);

      poly(ctx, x1 - w1, y1, x1 + w1, y1, x2 + w2, y2, x2 - w2, y2, col.road);

      if (seg.start) {
        const cols = 10;
        for (let i = 1; i < cols; i += 2) {
          const f0 = i / cols, f1 = (i + 1) / cols;
          const ax = x1 - w1 + 2 * w1 * f0;
          const bx = x1 - w1 + 2 * w1 * f1;
          const cx = x2 - w2 + 2 * w2 * f1;
          const dx = x2 - w2 + 2 * w2 * f0;
          poly(ctx, ax, y1, bx, y1, cx, y2, dx, y2, '#0f172a');
        }
      } else if (col.lane && seg.index % 8 < 5) {
        for (let i = 1; i < lanes; i++) {
          const f = i / lanes;
          const lx1 = x1 - w1 + 2 * w1 * f;
          const lx2 = x2 - w2 + 2 * w2 * f;
          const lw1 = w1 / 80, lw2 = w2 / 80;
          poly(ctx, lx1 - lw1, y1, lx1 + lw1, y1, lx2 + lw2, y2, lx2 - lw2, y2, col.lane);
        }
      }

      if (seg.fogAlpha > 0.02) {
        ctx.globalAlpha = Math.min(1, seg.fogAlpha);
        ctx.fillStyle = pal.fog;
        ctx.fillRect(0, y2, W, y1 - y2);
        ctx.globalAlpha = 1;
      }
    }

    drawSprite(seg, sp) {
      const canvas = this.sprites.props[sp.type];
      if (!canvas) return;
      const ctx = this.ctx, W = this.width;
      const pct = sp.pct != null ? sp.pct : 0.5;
      const p1 = seg.p1.screen, p2 = seg.p2.screen;
      const scale = U.lerp(p1.scale, p2.scale, pct);
      const cx = U.lerp(p1.x, p2.x, pct);
      const cy = U.lerp(p1.y, p2.y, pct);
      const destW = sp.worldW * scale * W / 2;
      if (destW < 1.5) return;
      const destH = destW * canvas.height / canvas.width;
      const destX = cx + scale * sp.offset * C.roadWidth * W / 2 - destW / 2;
      const destY = cy - destH;
      const clipY = seg.clip;
      if (destY >= clipY) return;
      if (destX > W || destX + destW < 0) return;

      ctx.globalAlpha = Math.max(0.06, 1 - (seg.fogAlpha || 0));
      if (destY + destH > clipY) {
        const visH = clipY - destY;
        const srcH = canvas.height * (visH / destH);
        ctx.drawImage(canvas, 0, 0, canvas.width, srcH, destX, destY, destW, visH);
      } else {
        ctx.drawImage(canvas, destX, destY, destW, destH);
      }
      ctx.globalAlpha = 1;
    }

    drawRacers(list, seg) {
      const ctx = this.ctx, W = this.width;
      const p1 = seg.p1.screen, p2 = seg.p2.screen;
      const alpha = Math.max(0.08, 1 - (seg.fogAlpha || 0));
      for (let i = 0; i < list.length; i++) {
        const r = list[i].r;
        const pct = list[i].pct;
        const sprite = this.sprites.racers[r.spriteKey];
        if (!sprite) continue;
        const v = { worldWidth: r.worldWidth || 380 };
        const scale = U.lerp(p1.scale, p2.scale, pct);
        const cx = U.lerp(p1.x, p2.x, pct);
        const cy = U.lerp(p1.y, p2.y, pct);
        const destW = v.worldWidth * scale * W / 2;
        if (destW < 2) continue;
        const destH = destW * sprite.height / sprite.width;
        const destX = cx + scale * r.offsetX * C.roadWidth * W / 2 - destW / 2;
        const destY = cy - destH;
        const clipY = seg.clip;
        if (destY >= clipY) continue;
        ctx.globalAlpha = alpha;
        if (destY + destH > clipY) {
          const visH = clipY - destY;
          const srcH = sprite.height * (visH / destH);
          ctx.drawImage(sprite, 0, 0, sprite.width, srcH, destX, destY, destW, visH);
        } else {
          ctx.drawImage(sprite, destX, destY, destW, destH);
        }
        ctx.globalAlpha = 1;
      }
    }

    /* ---------- Boost lines ---------- */
    drawBoostLines(state) {
      if (!state.boosting) return;
      const ctx = this.ctx, W = this.width, H = this.height;
      ctx.save();
      ctx.strokeStyle = 'rgba(120, 235, 255, 0.4)';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      for (let i = 0; i < 16; i++) {
        const y = U.mod(i * 97 + (state.time || 0) * 1600, H * 1.1) - H * 0.05;
        const side = i % 2 ? 1 : -1;
        const x = W / 2 + side * (W * 0.3 + ((i * 53) % Math.floor(W * 0.22)));
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + side * 34, y - 70);
        ctx.stroke();
      }
      ctx.restore();
    }

    /* ---------- Player machine ---------- */
    drawPlayer(state) {
      const ctx = this.ctx, W = this.width, H = this.height;
      const isBike = state.vehicleType === 'bike';
      const baseW = U.clamp(
        Math.min(W * (isBike ? 0.26 : 0.34), H * (isBike ? 0.40 : 0.46)),
        130,
        440
      );
      const designW = isBike ? 220 : 260;
      const designH = isBike ? 200 : 180;
      const destW = baseW;
      const destH = baseW * designH / designW;
      const speedPct = state.speedPct || 0;
      const t = state.time || 0;
      const bounce = state.offroad
        ? Math.sin(t * 55) * (2 + 3 * speedPct)
        : Math.sin(t * 8) * 0.8 * speedPct;
      const groundY = H * 0.965 + bounce;
      const sway = state.offroad ? Math.sin(t * 70) * 2 : 0;
      const cx = W * 0.5 + (state.steer || 0) * W * (isBike ? 0.035 : 0.028) + sway;
      const roll = (state.steer || 0) * (isBike ? 0.26 : 0.035);

      ctx.save();
      ctx.translate(cx, groundY);
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.ellipse(0, -3, destW * 0.42, destW * 0.06, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.rotate(roll);
      ctx.scale(destW / designW, destH / designH);
      ctx.translate(-designW / 2, -designH);
      const opts = { style: state.style, flame: state.boosting ? 1 : 0, time: t, speedPct: speedPct };
      if (isBike) LD.VehicleArt.drawBike(ctx, state.colors, opts);
      else LD.VehicleArt.drawCar(ctx, state.colors, opts);
      ctx.restore();
    }

    /* ---------- Main frame ---------- */
    render(state) {
      const ctx = this.ctx;
      if (!this.track || !state) return;
      const W = this.width, H = this.height;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.drawBackground(state);

      const segs = this.segments, total = segs.length;
      const SL = C.segmentLength, roadWidth = C.roadWidth;
      const length = this.track.length;
      const cameraDepth = (1 / Math.tan((C.fieldOfView / 2) * Math.PI / 180)) * (1 - 0.045 * (state.speedPct || 0));
      const cameraHeight = state.cameraHeight;
      const playerZ = cameraHeight * cameraDepth;
      const position = U.mod(state.position, length);
      const baseSegment = this.findSegment(position);
      const camInSeg = position - baseSegment.p1.world.z;
      const basePercent = camInSeg / SL;

      const zPlayer = U.mod(position + playerZ, length);
      const playerSeg = this.findSegment(zPlayer);
      const playerPct = (zPlayer - playerSeg.p1.world.z) / SL;
      const playerY = U.lerp(playerSeg.p1.world.y, playerSeg.p2.world.y, playerPct);

      let maxy = H;
      let x = 0;
      let dx = -(baseSegment.curve * basePercent);
      const camX = (state.playerX || 0) * roadWidth;
      const camY = cameraHeight + playerY;

      const shake = state.shake || 0;
      const statLine = state.shake || 0;
      const shakeX = statLine ? (Math.random() - 0.5) * statLine : 0;
      const shakeY = statLine ? (Math.random() - 0.5) * statLine : 0;

      ctx.save();
      ctx.translate(shakeX, shakeY);

      /* Road from near to far. */
      for (let n = 0; n < C.drawDistance; n++) {
        const seg = segs[(baseSegment.index + n) % total];
        seg.looped = seg.index < baseSegment.index;
        const t = n / C.drawDistance;
        seg.fogAlpha = 1 - Math.exp(-t * t * C.fogDensity);
        seg.clip = maxy;
        const camZ = position - (seg.looped ? length : 0);
        this.project(seg.p1, camX - x, camY, camZ, cameraDepth, W, H, roadWidth);
        this.project(seg.p2, camX - x - dx, camY, camZ, cameraDepth, W, H, roadWidth);
        x += dx;
        dx += seg.curve;
        if (seg.p2.camera.z <= cameraDepth) continue;
        if (seg.p1.screen.y <= seg.p2.screen.y) continue;
        if (seg.p2.screen.y >= maxy) continue;
        this.drawRoadSegment(seg);
        maxy = seg.p2.screen.y;
      }

      /* Bucket rivals by segment for far-to-near drawing. */
      const buckets = {};
      if (state.racers && state.racers.length) {
        for (let i = 0; i < state.racers.length; i++) {
          const r = state.racers[i];
          if (r.isPlayer) continue;
          const dz = U.mod(r.z - position, length);
          const n = Math.floor((dz + camInSeg) / SL);
          if (n < 2 || n >= C.drawDistance) continue;
          const pct = (dz + camInSeg) / SL - n;
          if (!buckets[n]) buckets[n] = [];
          buckets[n].push({ r: r, pct: pct });
        }
      }

      /* Props and rivals from far to near. */
      for (let n = C.drawDistance - 1; n > 0; n--) {
        const seg = segs[(baseSegment.index + n) % total];
        if (seg.p1.camera.z <= cameraDepth) continue;
        if (seg.sprites.length) {
          for (let s = 0; s < seg.sprites.length; s++) this.drawSprite(seg, seg.sprites[s]);
        }
        if (buckets[n]) this.drawRacers(buckets[n], seg);
      }

      ctx.restore();

      this.drawBoostLines(state);
      this.drawPlayer(state);
    }
  };
})();
