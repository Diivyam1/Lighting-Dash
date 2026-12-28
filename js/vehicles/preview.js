/* Lighting Dash — Phase 2 placeholder vehicle preview.
 *
 * A code-drawn, clearly labelled placeholder silhouette per category that can
 * be inspected from any angle (yaw / pitch). It is NOT manufacturer geometry
 * and never pretends to be: the canvas always carries a PLACEHOLDER watermark.
 * Real GLB assets replace this viewer only after a verified licence record is
 * added to the registry.
 */
(function () {
  'use strict';

  window.LD = window.LD || {};

  /* Each shape is a list of axis-aligned boxes in metres: [x, y, z, w, h, d, colourRole, name].
   * x = right, y = up, z = forward. Colour roles: body, dark, accent, tyre, glass, metal. */
  const SHAPES = {
    f1: {
      label: 'F1 open-wheel placeholder',
      boxes: [
        [0, 0.30, 2.25, 1.20, 0.10, 0.55, 'body', 'front wing main plane'],
        [-0.62, 0.40, 2.25, 0.08, 0.24, 0.55, 'accent', 'front wing endplate L'],
        [0.62, 0.40, 2.25, 0.08, 0.24, 0.55, 'accent', 'front wing endplate R'],
        [0, 0.42, 1.20, 0.42, 0.28, 1.60, 'body', 'nose and monocoque'],
        [0, 0.66, 0.15, 0.62, 0.42, 0.95, 'body', 'cockpit and halo base'],
        [0, 0.92, 0.15, 0.50, 0.08, 0.12, 'accent', 'halo hoop'],
        [0, 0.62, -0.95, 0.72, 0.62, 1.40, 'body', 'engine cover'],
        [-0.62, 0.52, -0.25, 0.50, 0.42, 1.20, 'body', 'sidepod L'],
        [0.62, 0.52, -0.25, 0.50, 0.42, 1.20, 'body', 'sidepod R'],
        [0, 1.02, -0.55, 0.30, 0.22, 0.55, 'accent', 'airbox'],
        [0, 0.92, -1.78, 1.05, 0.08, 0.38, 'body', 'rear wing main plane'],
        [-0.53, 0.96, -1.78, 0.06, 0.46, 0.44, 'accent', 'rear wing endplate L'],
        [0.53, 0.96, -1.78, 0.06, 0.46, 0.44, 'accent', 'rear wing endplate R'],
        [-0.62, 0.24, -1.25, 0.22, 0.14, 0.22, 'metal', 'exhaust'],
        [0, 0.20, -1.72, 0.10, 0.10, 0.28, 'accent', 'rain light'],
        [-0.80, 0.34, 1.55, 0.34, 0.68, 0.68, 'tyre', 'front wheel L'],
        [0.80, 0.34, 1.55, 0.34, 0.68, 0.68, 'tyre', 'front wheel R'],
        [-0.84, 0.36, -1.35, 0.42, 0.72, 0.74, 'tyre', 'rear wheel L'],
        [0.84, 0.36, -1.35, 0.42, 0.72, 0.74, 'tyre', 'rear wheel R']
      ]
    },
    supercar: {
      label: 'Supercar placeholder',
      boxes: [
        [0, 0.42, 0.05, 1.98, 0.44, 4.45, 'body', 'lower body'],
        [0, 0.76, 0.15, 1.72, 0.34, 2.10, 'glass', 'greenhouse'],
        [0, 0.86, -0.55, 1.56, 0.24, 1.40, 'body', 'roof'],
        [0, 0.34, 2.18, 1.90, 0.20, 0.28, 'accent', 'front splitter'],
        [0, 0.56, 2.12, 1.30, 0.18, 0.22, 'dark', 'front intake'],
        [0, 0.80, -2.05, 1.78, 0.10, 0.42, 'accent', 'rear wing'],
        [-0.86, 0.66, -2.05, 0.08, 0.36, 0.40, 'body', 'wing endplate L'],
        [0.86, 0.66, -2.05, 0.08, 0.36, 0.40, 'body', 'wing endplate R'],
        [-1.01, 0.22, 1.95, 0.02, 0.24, 0.42, 'accent', 'headlight L'],
        [1.01, 0.22, 1.95, 0.02, 0.24, 0.42, 'accent', 'headlight R'],
        [-0.98, 0.35, 1.42, 0.28, 0.68, 0.68, 'tyre', 'front wheel L'],
        [0.98, 0.35, 1.42, 0.28, 0.68, 0.68, 'tyre', 'front wheel R'],
        [-0.98, 0.37, -1.42, 0.32, 0.74, 0.74, 'tyre', 'rear wheel L'],
        [0.98, 0.37, -1.42, 0.32, 0.74, 0.74, 'tyre', 'rear wheel R']
      ]
    },
    superbike: {
      label: 'Superbike placeholder',
      boxes: [
        [0, 0.78, 0.78, 0.46, 0.52, 0.62, 'body', 'front fairing'],
        [0, 0.92, 1.06, 0.36, 0.30, 0.16, 'glass', 'windscreen'],
        [0, 0.90, 0.20, 0.44, 0.34, 0.74, 'body', 'fuel tank'],
        [0, 0.80, -0.42, 0.36, 0.24, 0.62, 'dark', 'seat'],
        [0, 0.94, -0.92, 0.30, 0.22, 0.62, 'body', 'tail unit'],
        [0, 0.34, 0.05, 0.30, 0.34, 1.10, 'metal', 'frame and engine'],
        [0, 0.46, -1.04, 0.16, 0.16, 0.38, 'metal', 'exhaust'],
        [0, 1.08, 0.62, 0.66, 0.06, 0.06, 'dark', 'handlebar'],
        [-0.05, 0.30, 0.80, 0.16, 0.60, 0.60, 'tyre', 'front wheel'],
        [0, 0.32, -0.78, 0.22, 0.64, 0.64, 'tyre', 'rear wheel']
      ]
    },
    motogp: {
      label: 'MotoGP prototype placeholder',
      boxes: [
        [0, 0.80, 0.80, 0.44, 0.56, 0.66, 'body', 'aerodynamic fairing'],
        [0, 0.96, 1.08, 0.34, 0.28, 0.16, 'glass', 'screen'],
        [-0.36, 0.84, 0.86, 0.20, 0.06, 0.22, 'accent', 'winglet L'],
        [0.36, 0.84, 0.86, 0.20, 0.06, 0.22, 'accent', 'winglet R'],
        [0, 0.94, 0.18, 0.44, 0.36, 0.78, 'body', 'tank'],
        [0, 0.82, -0.48, 0.34, 0.22, 0.58, 'dark', 'seat'],
        [0, 1.04, -0.96, 0.30, 0.26, 0.70, 'body', 'raised tail'],
        [0, 0.34, 0.05, 0.30, 0.36, 1.10, 'metal', 'frame and engine'],
        [-0.12, 0.66, -1.04, 0.20, 0.20, 0.46, 'metal', 'exhaust'],
        [0, 1.12, 0.62, 0.68, 0.05, 0.05, 'dark', 'clip-on bars'],
        [-0.05, 0.30, 0.82, 0.17, 0.62, 0.62, 'tyre', 'front slick'],
        [0, 0.33, -0.80, 0.26, 0.66, 0.66, 'tyre', 'rear slick']
      ]
    }
  };

  const FACES = [
    { idx: [0, 1, 2, 3], n: [0, 0, 1] },  /* +z front */
    { idx: [5, 4, 7, 6], n: [0, 0, -1] }, /* -z rear */
    { idx: [4, 0, 3, 7], n: [-1, 0, 0] }, /* -x left */
    { idx: [1, 5, 6, 2], n: [1, 0, 0] },  /* +x right */
    { idx: [3, 2, 6, 7], n: [0, 1, 0] },  /* +y top */
    { idx: [4, 5, 1, 0], n: [0, -1, 0] }  /* -y bottom */
  ];
  const CORNERS = [
    [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1],
    [-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1]
  ];
  const LIGHT = norm([0.45, 0.8, 0.4]);

  function norm(v) {
    const l = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / l, v[1] / l, v[2] / l];
  }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }

  function rotate(p, yaw, pitch) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const x = p[0] * cy + p[2] * sy;
    const z1 = -p[0] * sy + p[2] * cy;
    const y = p[1];
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    return [x, y * cp - z1 * sp, y * sp + z1 * cp];
  }

  function shadeHex(hex, factor) {
    const h = String(hex || '#888888').replace('#', '');
    const full = h.length === 3 ? h[0] + h[0] + h[1] + h[1] + h[2] + h[2] : h;
    const num = parseInt(full, 16);
    if (!isFinite(num)) return '#888888';
    const r = Math.min(255, Math.round(((num >> 16) & 255) * factor));
    const g = Math.min(255, Math.round(((num >> 8) & 255) * factor));
    const b = Math.min(255, Math.round((num & 255) * factor));
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  const VehiclePreview = {
    SHAPES: SHAPES,

    /**
     * Draws the labelled placeholder at the given angle.
     * opts: { vehicle, yaw, pitch, width, height, time }
     */
    render: function (ctx, W, H, opts) {
      opts = opts || {};
      const vehicle = opts.vehicle || {};
      const preview = vehicle.preview || {};
      const shape = SHAPES[preview.shape] || SHAPES.supercar;
      const yaw = typeof opts.yaw === 'number' ? opts.yaw : 0.65;
      const pitch = typeof opts.pitch === 'number' ? opts.pitch : 0.22;

      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#0a0820');
      g.addColorStop(0.58, '#1b1140');
      g.addColorStop(1, '#06040f');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);

      /* Turntable floor */
      ctx.strokeStyle = 'rgba(125, 227, 255, 0.18)';
      ctx.lineWidth = 1;
      for (let r = 0.8; r <= 2.4; r += 0.4) {
        ctx.beginPath();
        ctx.ellipse(W / 2, H * 0.80, W * 0.12 * r, H * 0.055 * r, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      const focal = Math.min(W, H) * 1.45;
      const camDist = 9.2;
      const cx = W / 2, cy = H * 0.52;
      const colors = {
        body: preview.bodyColor || '#7c5cff',
        dark: preview.darkColor || '#1b1b26',
        accent: preview.accentColor || '#22e3ff',
        tyre: '#121318',
        glass: '#1b2a44',
        metal: '#8b93a7'
      };

      function project(p) {
        const r = rotate(p, yaw, pitch);
        const depth = camDist + r[2];
        const scale = focal / Math.max(0.6, depth);
        return { x: cx + r[0] * scale, y: cy - (r[1] - 0.35) * scale, depth: depth, r: r };
      }

      /* Soft shadow under the vehicle */
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + H * 0.19, W * 0.28, H * 0.055, 0, 0, Math.PI * 2);
      ctx.fill();

      const faces = [];
      shape.boxes.forEach(function (b) {
        const bc = [b[0], b[1], b[2]];
        const half = [b[3] / 2, b[4] / 2, b[5] / 2];
        const corners = CORNERS.map(function (c) {
          return [bc[0] + c[0] * half[0], bc[1] + c[1] * half[1], bc[2] + c[2] * half[2]];
        });
        const proj = corners.map(project);
        FACES.forEach(function (f) {
          const pts = f.idx.map(function (i) { return proj[i]; });
          const normal = rotate(f.n, yaw, pitch);
          const depth = (pts[0].depth + pts[1].depth + pts[2].depth + pts[3].depth) / 4;
          faces.push({
            pts: pts,
            depth: depth,
            normal: normal,
            color: colors[b[6]] || colors.body,
            isTyre: b[6] === 'tyre'
          });
        });
      });

      faces.sort(function (a, b) { return b.depth - a.depth; });
      faces.forEach(function (f) {
        const lum = 0.42 + 0.58 * Math.max(0, dot(f.normal, LIGHT));
        ctx.beginPath();
        ctx.moveTo(f.pts[0].x, f.pts[0].y);
        for (let i = 1; i < 4; i++) ctx.lineTo(f.pts[i].x, f.pts[i].y);
        ctx.closePath();
        ctx.fillStyle = shadeHex(f.color, lum);
        ctx.fill();
        ctx.strokeStyle = 'rgba(8, 6, 20, 0.55)';
        ctx.lineWidth = 1;
        ctx.stroke();
        if (f.isTyre) {
          /* Lightweight rim mark so wheels read as wheels */
          ctx.strokeStyle = 'rgba(190, 205, 230, 0.35)';
          ctx.beginPath();
          ctx.moveTo(f.pts[0].x, f.pts[0].y);
          ctx.lineTo(f.pts[2].x, f.pts[2].y);
          ctx.stroke();
        }
      });

      /* Clear placeholder watermark, never removed */
      ctx.save();
      ctx.translate(W / 2, H * 0.47);
      ctx.rotate(-0.28);
      ctx.textAlign = 'center';
      ctx.font = 'bold ' + Math.max(13, Math.round(W * 0.038)) + 'px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(248, 250, 252, 0.16)';
      ctx.fillText('PLACEHOLDER', 0, 0);
      ctx.font = '600 ' + Math.max(9, Math.round(W * 0.019)) + 'px system-ui, sans-serif';
      ctx.fillText('NOT MANUFACTURER GEOMETRY', 0, Math.max(16, W * 0.036));
      ctx.restore();

      ctx.textAlign = 'left';
      ctx.font = '600 ' + Math.max(10, Math.round(W * 0.02)) + 'px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(125, 227, 255, 0.85)';
      ctx.fillText(shape.label.toUpperCase(), 14, 22);
      ctx.fillStyle = 'rgba(226, 232, 240, 0.65)';
      const deg = Math.round(((yaw * 180 / Math.PI) % 360 + 360) % 360);
      ctx.fillText('VIEW ' + deg + '° · ' + (preview.shape || 'supercar'), 14, 40);
    }
  };

  LD.VehiclePreview = VehiclePreview;
})();
