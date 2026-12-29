/* Lighting Dash 3D — premium dark-glass racing HUD renderer.
 *
 * Adapts layout & styling distinctly for car, f1, superbike, cruiser, and motogp
 * via data-category attribute. Displays live data strictly from telemetry.
 */
(function () {
  'use strict';

  window.LD = window.LD || {};
  LD.Hud = LD.Hud || {};

  const SVG_NS = 'http://www.w3.org/2000/svg';

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function el(tag, className, parent) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (parent) parent.appendChild(node);
    return node;
  }

  function svgEl(tag, attrs, parent) {
    const node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      Object.keys(attrs).forEach((k) => node.setAttribute(k, String(attrs[k])));
    }
    if (parent) parent.appendChild(node);
    return node;
  }

  function formatTime(sec) {
    if (sec == null || !isFinite(sec) || sec < 0) return '--:--.---';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    const ms = Math.floor((sec - Math.floor(sec)) * 1000);
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0') + '.' + String(ms).padStart(3, '0');
  }

  function formatGap(opp) {
    if (opp == null) return '--';
    if (opp.gapText) return String(opp.gapText);
    if (typeof opp.gap === 'string') return opp.gap;
    if (typeof opp.gap === 'number' && isFinite(opp.gap)) {
      return opp.gap === 0 ? 'LEAD' : ('+' + opp.gap.toFixed(2) + 's');
    }
    if (typeof opp.gapSec === 'number' && isFinite(opp.gapSec)) {
      return opp.gapSec === 0 ? 'LEAD' : ('+' + opp.gapSec.toFixed(2) + 's');
    }
    return '--';
  }

  function damageColor(val) {
    const d = clamp(val || 0, 0, 1);
    if (d < 0.08) return '#22c55e';
    if (d < 0.40) return '#84cc16';
    if (d < 0.65) return '#f59e0b';
    return '#ef4444';
  }

  function tireTempColor(tempC, optC) {
    const diff = (tempC || 0) - (optC || 88);
    if (diff < -22) return '#38bdf8';
    if (diff < -10) return '#22e3ff';
    if (diff <= 10) return '#22c55e';
    if (diff <= 24) return '#f59e0b';
    return '#ef4444';
  }

  function extractXZ(pt) {
    if (!pt) return null;
    if (Array.isArray(pt)) return { x: Number(pt[0]) || 0, z: Number(pt[1]) || 0 };
    if (pt.x != null && pt.z != null) return { x: Number(pt.x) || 0, z: Number(pt.z) || 0 };
    if (pt.pos && pt.pos.x != null && pt.pos.z != null) return { x: Number(pt.pos.x) || 0, z: Number(pt.pos.z) || 0 };
    if (pt.position && pt.position.x != null && pt.position.z != null) return { x: Number(pt.position.x) || 0, z: Number(pt.position.z) || 0 };
    return null;
  }

  const WARNING_DEFS = [
    { key: 'shift', label: 'SHIFT', cls: 'w-shift' },
    { key: 'overRev', label: 'REV', cls: 'w-overrev' },
    { key: 'engine', label: 'ENG', cls: 'w-engine' },
    { key: 'lowFuel', label: 'FUEL', cls: 'w-fuel' },
    { key: 'lowErs', label: 'ERS', cls: 'w-ers' },
    { key: 'abs', label: 'ABS', cls: 'w-abs' },
    { key: 'tc', label: 'TC', cls: 'w-tc' },
    { key: 'offroad', label: 'OFF-RD', cls: 'w-offroad' },
    { key: 'lean', label: 'LEAN', cls: 'w-lean' },
    { key: 'drs', label: 'DRS', cls: 'w-drs' },
    { key: 'fallen', label: 'FALL', cls: 'w-fall' }
  ];

  class HudRenderer {
    constructor(containerEl, options) {
      options = options || {};
      this.container = containerEl || null;
      this.unit = options.unit === 'mph' ? 'mph' : 'kmh';
      this.scale = clamp(options.scale != null ? options.scale : 1, 0.75, 1.35);
      this.category = 'car';
      this.trackBounds = null;
      this.trackPoints = [];
      this.lastDmgMode = '';
      this.refs = {};

      if (this.container) {
        this._buildDom();
        this.setScale(this.scale);
      }
    }

    _buildDom() {
      const root = el('div', 'ld-hud', this.container);
      root.setAttribute('data-category', this.category);
      root.style.setProperty('--requested-hud-scale', String(this.scale));
      this.root = root;

      /* ----- TOP LEFT: Race timing, lap, position, status ----- */
      const topLeft = el('div', 'ld-hud-panel ld-hud-tl', root);
      const posRow = el('div', 'ld-race-head', topLeft);
      const posBadge = el('div', 'ld-pos-badge', posRow);
      this.refs.pos = el('span', 'ld-pos-main', posBadge);
      this.refs.pos.textContent = 'P1';
      this.refs.posTotal = el('span', 'ld-pos-total', posBadge);
      this.refs.posTotal.textContent = '/1';

      const lapBox = el('div', 'ld-lap-box', posRow);
      const lapLabel = el('span', 'ld-label', lapBox);
      lapLabel.textContent = 'LAP';
      this.refs.lap = el('span', 'ld-lap-val', lapBox);
      this.refs.lap.textContent = '1/1';

      this.refs.status = el('span', 'ld-status-pill', posRow);
      this.refs.status.textContent = 'READY';

      const timers = el('div', 'ld-timers', topLeft);
      const mkTimer = (lbl) => {
        const row = el('div', 'ld-timer-row', timers);
        const l = el('span', 'ld-label', row);
        l.textContent = lbl;
        const v = el('span', 'ld-timer-val', row);
        v.textContent = '--:--.---';
        return v;
      };
      this.refs.raceTime = mkTimer('TIME');
      this.refs.bestLap = mkTimer('BEST');
      this.refs.lastLap = mkTimer('LAST');

      /* ----- TOP RIGHT: Opponent standings & gaps ----- */
      const topRight = el('div', 'ld-hud-panel ld-hud-tr', root);
      const oppTitle = el('div', 'ld-panel-title', topRight);
      oppTitle.textContent = 'STANDINGS';
      this.refs.oppList = el('div', 'ld-opp-list', topRight);

      /* ----- BOTTOM LEFT: Mini-map + Vehicle damage silhouette ----- */
      const botLeft = el('div', 'ld-hud-bl', root);

      /* Damage card */
      const dmgCard = el('div', 'ld-hud-panel ld-dmg-card', botLeft);
      const dmgTitle = el('div', 'ld-panel-title', dmgCard);
      dmgTitle.textContent = 'STATUS';
      this.refs.dmgSvgWrap = el('div', 'ld-dmg-svg-wrap', dmgCard);
      this.refs.dmgPct = el('div', 'ld-dmg-pct', dmgCard);
      this.refs.dmgPct.textContent = '100%';
      this._buildDamageSilhouette('car');

      /* Mini-map card */
      const mapCard = el('div', 'ld-hud-panel ld-map-card', botLeft);
      this.refs.mapSvg = svgEl('svg', { viewBox: '0 0 140 140', class: 'ld-minimap-svg' }, mapCard);
      this.refs.mapTrackGlow = svgEl('path', { class: 'ld-map-track-glow', fill: 'none', stroke: 'rgba(255,255,255,0.12)', 'stroke-width': '9', 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, this.refs.mapSvg);
      this.refs.mapTrack = svgEl('path', { class: 'ld-map-track', fill: 'none', stroke: 'rgba(255,255,255,0.52)', 'stroke-width': '4.5', 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, this.refs.mapSvg);
      this.refs.mapOppsGroup = svgEl('g', { class: 'ld-map-opps' }, this.refs.mapSvg);
      this.refs.mapPlayer = svgEl('circle', { class: 'ld-map-player', cx: '70', cy: '70', r: '5.5' }, this.refs.mapSvg);

      /* ----- TOP CENTER: Warning lights row ----- */
      const warnBar = el('div', 'ld-warnings-bar', root);
      const lineHint = document.getElementById('pace-chip');
      if (lineHint) warnBar.append(lineHint);
      this.refs.warnings = {};
      WARNING_DEFS.forEach((def) => {
        const w = el('span', 'ld-warn-lamp ' + def.cls, warnBar);
        w.textContent = def.label;
        this.refs.warnings[def.key] = w;
      });

      /* ----- BOTTOM CENTER: Context-sensitive widgets (Lean, ERS/DRS, Nitro, Tires) ----- */
      const botCenter = el('div', 'ld-hud-bc', root);

      /* Motorcycle Lean Angle widget (bikes only) */
      const leanWidget = el('div', 'ld-hud-panel ld-widget ld-lean-widget hidden', botCenter);
      this.refs.leanWidget = leanWidget;
      const leanSvg = svgEl('svg', { viewBox: '0 0 160 64', class: 'ld-lean-svg' }, leanWidget);
      svgEl('path', { d: 'M 20 52 A 60 60 0 0 1 140 52', fill: 'none', stroke: 'rgba(255,255,255,0.14)', 'stroke-width': '6', 'stroke-linecap': 'round' }, leanSvg);
      this.refs.leanArc = svgEl('path', { d: 'M 80 52 L 80 12', fill: 'none', stroke: 'var(--hud-accent)', 'stroke-width': '4', 'stroke-linecap': 'round' }, leanSvg);
      this.refs.leanNeedle = svgEl('line', { x1: '80', y1: '52', x2: '80', y2: '10', stroke: '#ffffff', 'stroke-width': '3', 'stroke-linecap': 'round' }, leanSvg);
      svgEl('circle', { cx: '80', cy: '52', r: '4', fill: '#ffffff' }, leanSvg);
      const leanMeta = el('div', 'ld-lean-meta', leanWidget);
      this.refs.leanVal = el('span', 'ld-lean-val', leanMeta);
      this.refs.leanVal.textContent = '0°';
      this.refs.wheelieVal = el('span', 'ld-wheelie-badge hidden', leanMeta);
      this.refs.wheelieVal.textContent = 'WHL 0°';

      /* F1 ERS + DRS widget (ERS enabled only) */
      const ersWidget = el('div', 'ld-hud-panel ld-widget ld-ers-widget hidden', botCenter);
      this.refs.ersWidget = ersWidget;
      const ersHead = el('div', 'ld-widget-head', ersWidget);
      const ersTitle = el('span', 'ld-label', ersHead);
      ersTitle.textContent = 'ERS';
      this.refs.ersMode = el('span', 'ld-ers-mode', ersHead);
      this.refs.ersMode.textContent = 'BAL';
      this.refs.ersPct = el('span', 'ld-ers-pct', ersHead);
      this.refs.ersPct.textContent = '0%';
      const ersTrack = el('div', 'ld-bar-track', ersWidget);
      this.refs.ersFill = el('div', 'ld-bar-fill ld-ers-fill', ersTrack);
      const ersFoot = el('div', 'ld-ers-foot', ersWidget);
      this.refs.ersFlow = el('span', 'ld-ers-flow', ersFoot);
      this.refs.ersFlow.textContent = 'IDLE';
      this.refs.drsBadge = el('span', 'ld-drs-badge', ersFoot);
      this.refs.drsBadge.textContent = 'DRS';

      /* Arcade Nitro widget (nitroAllowed only) */
      const nitroWidget = el('div', 'ld-hud-panel ld-widget ld-nitro-widget hidden', botCenter);
      this.refs.nitroWidget = nitroWidget;
      const nitroHead = el('div', 'ld-widget-head', nitroWidget);
      const nitroLbl = el('span', 'ld-label', nitroHead);
      this.refs.boostLabel = nitroLbl;
      nitroLbl.textContent = 'NITRO';
      this.refs.nitroPct = el('span', 'ld-nitro-pct', nitroHead);
      this.refs.nitroPct.textContent = '0%';
      const nitroTrack = el('div', 'ld-bar-track', nitroWidget);
      this.refs.nitroFill = el('div', 'ld-bar-fill ld-nitro-fill', nitroTrack);

      /* Tire temp & wear widget (tireSimActive only) */
      const tireWidget = el('div', 'ld-hud-panel ld-widget ld-tire-widget hidden', botCenter);
      this.refs.tireWidget = tireWidget;
      const tireHead = el('div', 'ld-widget-head', tireWidget);
      const tireLbl = el('span', 'ld-label', tireHead);
      tireLbl.textContent = 'TIRES';
      this.refs.tireAvgTemp = el('span', 'ld-tire-temp', tireHead);
      this.refs.tireAvgTemp.textContent = '--°C';
      this.refs.tireGrid = el('div', 'ld-tire-grid', tireWidget);
      this.refs.tireCells = [];

      /* ----- BOTTOM RIGHT: RPM Arc Tachometer + Shift Strip + Speed + Gear ----- */
      const botRight = el('div', 'ld-hud-panel ld-hud-br', root);

      /* Shift indicator strip */
      const shiftStrip = el('div', 'ld-shift-strip', botRight);
      this.refs.shiftLeds = [];
      for (let i = 0; i < 12; i++) {
        const led = el('span', 'ld-shift-led ' + (i < 4 ? 'g' : (i < 8 ? 'y' : 'r')), shiftStrip);
        this.refs.shiftLeds.push(led);
      }

      /* SVG Arc Tachometer + Digital Cluster */
      const cluster = el('div', 'ld-cluster', botRight);
      const tachSvg = svgEl('svg', { viewBox: '0 0 220 140', class: 'ld-tach-svg' }, cluster);
      /* Background arc: 220 deg sweep */
      this.tachRadius = 86;
      this.tachArcLen = this.tachRadius * (2 * Math.PI - 2 * Math.asin(78 / this.tachRadius));
      const arcPath = 'M 32 118 A 86 86 0 1 1 188 118';
      svgEl('path', { d: arcPath, class: 'ld-tach-bg', fill: 'none', 'stroke-width': '11', 'stroke-linecap': 'round' }, tachSvg);
      this.refs.tachFill = svgEl('path', {
        d: arcPath,
        class: 'ld-tach-fill',
        fill: 'none',
        'stroke-width': '11',
        'stroke-linecap': 'round',
        'stroke-dasharray': String(this.tachArcLen),
        'stroke-dashoffset': String(this.tachArcLen)
      }, tachSvg);

      /* Digital speed + gear center overlay */
      const readout = el('div', 'ld-cluster-readout', cluster);
      this.refs.speed = el('div', 'ld-speed-val', readout);
      this.refs.speed.textContent = '0';
      const subRow = el('div', 'ld-speed-sub', readout);
      this.refs.unit = el('span', 'ld-unit', subRow);
      this.refs.unit.textContent = this.unit === 'mph' ? 'MPH' : 'KM/H';
      this.refs.rpm = el('span', 'ld-rpm-val', subRow);
      this.refs.rpm.textContent = '0 RPM';

      const gearCol = el('div', 'ld-gear-col', botRight);
      this.refs.gear = el('div', 'ld-gear-val', gearCol);
      this.refs.gear.textContent = 'N';
      this.refs.manualBadge = el('span', 'ld-manual-badge hidden', gearCol);
      this.refs.manualBadge.textContent = 'MT';

      /* Fuel & Engine Temp footer bars */
      const auxRow = el('div', 'ld-aux-row', botRight);
      const fuelWrap = el('div', 'ld-aux-item', auxRow);
      const fuelLbl = el('span', 'ld-label', fuelWrap);
      fuelLbl.textContent = 'FUEL';
      const fuelTrack = el('div', 'ld-mini-bar', fuelWrap);
      this.refs.fuelFill = el('div', 'ld-mini-bar-fill ld-fuel-fill', fuelTrack);
      this.refs.fuelPct = el('span', 'ld-aux-val', fuelWrap);
      this.refs.fuelPct.textContent = '100%';

      const tempWrap = el('div', 'ld-aux-item', auxRow);
      const tempLbl = el('span', 'ld-label', tempWrap);
      tempLbl.textContent = 'TEMP';
      this.refs.tempVal = el('span', 'ld-aux-val', tempWrap);
      this.refs.tempVal.textContent = '--°C';
    }

    _buildDamageSilhouette(mode) {
      if (!this.refs.dmgSvgWrap || this.lastDmgMode === mode) return;
      this.lastDmgMode = mode;
      const wrap = this.refs.dmgSvgWrap;
      while (wrap.firstChild) wrap.removeChild(wrap.firstChild);
      this.refs.dmgZones = {};

      const svg = svgEl('svg', { viewBox: '0 0 80 110', class: 'ld-dmg-svg' }, wrap);

      if (mode === 'f1') {
        this.refs.dmgZones.aeroFront = svgEl('rect', { x: '12', y: '8', width: '56', height: '10', rx: '3' }, svg);
        this.refs.dmgZones.front = svgEl('path', { d: 'M 32 18 L 48 18 L 52 44 L 28 44 Z' }, svg);
        this.refs.dmgZones.left = svgEl('rect', { x: '18', y: '44', width: '10', height: '34', rx: '4' }, svg);
        this.refs.dmgZones.right = svgEl('rect', { x: '52', y: '44', width: '10', height: '34', rx: '4' }, svg);
        this.refs.dmgZones.engine = svgEl('rect', { x: '30', y: '46', width: '20', height: '30', rx: '5' }, svg);
        this.refs.dmgZones.rear = svgEl('path', { d: 'M 30 78 L 50 78 L 47 92 L 33 92 Z' }, svg);
        this.refs.dmgZones.aeroRear = svgEl('rect', { x: '16', y: '93', width: '48', height: '9', rx: '2' }, svg);
        /* Wheels decorative frame */
        [[10, 26], [59, 26], [10, 74], [59, 74]].forEach(([x, y]) => {
          svgEl('rect', { x: String(x), y: String(y), width: '11', height: '18', rx: '3', fill: 'rgba(255,255,255,0.22)' }, svg);
        });
      } else if (mode === 'bike') {
        this.refs.dmgZones.front = svgEl('rect', { x: '34', y: '8', width: '12', height: '24', rx: '6' }, svg);
        this.refs.dmgZones.left = svgEl('rect', { x: '22', y: '34', width: '10', height: '34', rx: '4' }, svg);
        this.refs.dmgZones.right = svgEl('rect', { x: '48', y: '34', width: '10', height: '34', rx: '4' }, svg);
        this.refs.dmgZones.engine = svgEl('rect', { x: '32', y: '34', width: '16', height: '36', rx: '6' }, svg);
        this.refs.dmgZones.rear = svgEl('rect', { x: '33', y: '74', width: '14', height: '28', rx: '6' }, svg);
      } else {
        /* Standard Car silhouette */
        this.refs.dmgZones.front = svgEl('rect', { x: '20', y: '8', width: '40', height: '18', rx: '8' }, svg);
        this.refs.dmgZones.windshield = svgEl('rect', { x: '22', y: '28', width: '36', height: '14', rx: '3' }, svg);
        this.refs.dmgZones.left = svgEl('rect', { x: '13', y: '28', width: '7', height: '54', rx: '3' }, svg);
        this.refs.dmgZones.right = svgEl('rect', { x: '60', y: '28', width: '7', height: '54', rx: '3' }, svg);
        this.refs.dmgZones.engine = svgEl('rect', { x: '24', y: '44', width: '32', height: '34', rx: '4' }, svg);
        this.refs.dmgZones.rear = svgEl('rect', { x: '20', y: '82', width: '40', height: '20', rx: '8' }, svg);
      }

      Object.keys(this.refs.dmgZones).forEach((k) => {
        this.refs.dmgZones[k].setAttribute('fill', '#22c55e');
        this.refs.dmgZones[k].setAttribute('stroke', 'rgba(0,0,0,0.55)');
        this.refs.dmgZones[k].setAttribute('stroke-width', '1.5');
      });
    }

    _mapPoint(x, z) {
      const b = this.trackBounds;
      if (!b) return { cx: 70, cy: 70 };
      const pad = 16;
      const span = Math.max(1, Math.max(b.maxX - b.minX, b.maxZ - b.minZ));
      const scale = (140 - pad * 2) / span;
      const ox = (140 - (b.maxX - b.minX) * scale) * 0.5;
      const oz = (140 - (b.maxZ - b.minZ) * scale) * 0.5;
      return {
        cx: ox + (x - b.minX) * scale,
        cy: 140 - (oz + (z - b.minZ) * scale)
      };
    }

    setTrack(pointsXZ) {
      if (!Array.isArray(pointsXZ) || pointsXZ.length < 2) return;
      const pts = [];
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (let i = 0; i < pointsXZ.length; i++) {
        const p = extractXZ(pointsXZ[i]);
        if (!p) continue;
        pts.push(p);
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.z < minZ) minZ = p.z;
        if (p.z > maxZ) maxZ = p.z;
      }
      if (pts.length < 2) return;
      this.trackPoints = pts;
      this.trackBounds = { minX: minX, maxX: maxX, minZ: minZ, maxZ: maxZ };

      if (!this.refs.mapTrack) return;
      let d = '';
      for (let i = 0; i < pts.length; i++) {
        const m = this._mapPoint(pts[i].x, pts[i].z);
        d += (i === 0 ? 'M ' : 'L ') + m.cx.toFixed(1) + ' ' + m.cy.toFixed(1) + ' ';
      }
      d += 'Z';
      this.refs.mapTrack.setAttribute('d', d);
      this.refs.mapTrackGlow.setAttribute('d', d);
    }

    setUnit(unit) {
      this.unit = unit === 'mph' ? 'mph' : 'kmh';
      if (this.refs.unit) this.refs.unit.textContent = this.unit === 'mph' ? 'MPH' : 'KM/H';
    }

    getUnit() {
      return this.unit;
    }

    setScale(scale) {
      this.scale = clamp(Number(scale) || 1, 0.75, 1.35);
      if (this.root) this.root.style.setProperty('--requested-hud-scale', this.scale.toFixed(2));
    }

    setVisible(visible) {
      if (this.root) this.root.classList.toggle('hidden', !visible);
    }

    _syncTireCells(count) {
      const grid = this.refs.tireGrid;
      if (!grid || this.refs.tireCells.length === count) return;
      while (grid.firstChild) grid.removeChild(grid.firstChild);
      this.refs.tireCells = [];
      grid.setAttribute('data-count', String(count));
      for (let i = 0; i < count; i++) {
        const cell = el('div', 'ld-tire-cell', grid);
        const block = el('div', 'ld-tire-block', cell);
        const txt = el('span', 'ld-tire-cell-val', cell);
        txt.textContent = '--';
        this.refs.tireCells.push({ cell: cell, block: block, txt: txt });
      }
    }

    update(telemetry) {
      if (!this.root || !telemetry) return;

      const cat = telemetry.category || (telemetry.type === 'bike' ? 'superbike' : 'car');
      if (cat !== this.category) {
        this.category = cat;
        this.root.setAttribute('data-category', cat);
      }

      const isBike = telemetry.type === 'bike' || cat === 'superbike' || cat === 'cruiser' || cat === 'motogp';
      const warn = telemetry.warnings || {};
      const race = telemetry.race || {};

      /* Speed & unit */
      const isMph = this.unit === 'mph';
      const speedVal = isMph
        ? (telemetry.speedMph != null ? telemetry.speedMph : (telemetry.speedKmh || 0) * 0.621371)
        : (telemetry.speedKmh || 0);
      this.refs.speed.textContent = String(Math.max(0, Math.round(speedVal)));
      this.refs.unit.textContent = isMph ? 'MPH' : 'KM/H';

      /* RPM arc & numeric */
      const rpm = Math.max(0, Math.round(telemetry.rpm || 0));
      const rpmFrac = clamp(telemetry.rpmFrac != null ? telemetry.rpmFrac : rpm / Math.max(1, telemetry.redlineRpm || 7000), 0, 1);
      this.refs.rpm.textContent = rpm + ' RPM';
      this.refs.tachFill.setAttribute('stroke-dashoffset', (this.tachArcLen * (1 - rpmFrac)).toFixed(2));
      this.refs.tachFill.classList.toggle('redline', rpmFrac > 0.86 || !!telemetry.overRev);

      /* Shift LEDs */
      const shiftFlash = !!(telemetry.overRev || warn.shift || (telemetry.shiftLight || 0) > 0.92);
      const blinkOn = Math.floor(performance.now() / 75) % 2 === 0;
      for (let i = 0; i < this.refs.shiftLeds.length; i++) {
        const thresh = 0.56 + (i / 11) * 0.40;
        const lit = shiftFlash ? blinkOn : (rpmFrac >= thresh);
        this.refs.shiftLeds[i].classList.toggle('on', lit);
      }

      /* Gear & Manual/Clutch indicator */
      const gearLabel = telemetry.gearLabel || 'N';
      this.refs.gear.textContent = gearLabel;
      this.refs.gear.classList.toggle('shift-warn', shiftFlash && blinkOn);
      this.refs.gear.classList.toggle('reverse', gearLabel === 'R');
      const isManual = !!(race.manualTransmission ?? race.manual ?? telemetry.manual);
      const clutchOpen = telemetry.clutch != null && telemetry.clutch < 0.85;
      this.refs.manualBadge.classList.toggle('hidden', !isManual);
      this.refs.manualBadge.textContent = clutchOpen ? 'CLUTCH' : 'MT';

      /* Race info (top-left) */
      const pos = race.position || 1;
      const totalRacers = race.totalRacers || (Array.isArray(race.opponents) ? race.opponents.length + (race.opponents.some((o) => o && o.isPlayer) ? 0 : 1) : 1);
      this.refs.pos.textContent = 'P' + pos;
      this.refs.posTotal.textContent = '/' + Math.max(pos, totalRacers);
      this.refs.lap.textContent = (race.lap || 1) + '/' + (race.totalLaps || 1);
      const statusText = (warn.fallen ? 'FALLEN' : (race.status || (warn.offroad ? 'OFF-TRACK' : 'LIVE'))).toString().toUpperCase();
      this.refs.status.textContent = statusText;
      this.refs.status.classList.toggle('warn', !!(warn.fallen || warn.offroad));
      this.refs.raceTime.textContent = formatTime(race.raceTime != null ? race.raceTime : race.time);
      this.refs.bestLap.textContent = formatTime(race.bestLap);
      this.refs.lastLap.textContent = formatTime(race.lastLap);

      /* Fuel & Engine Temp */
      const fuelPct = clamp(telemetry.fuelPct != null ? telemetry.fuelPct : 0, 0, 1);
      this.refs.fuelFill.style.width = (fuelPct * 100).toFixed(1) + '%';
      this.refs.fuelFill.classList.toggle('low', fuelPct < 0.15);
      this.refs.fuelPct.textContent = Math.round(fuelPct * 100) + '%';
      this.refs.tempVal.textContent = Math.round(telemetry.engineTempC || 0) + '°C';
      this.refs.tempVal.classList.toggle('hot', (telemetry.engineTempC || 0) > 106);

      /* Context-sensitive: Nitro (ONLY when nitroAllowed is true) */
      const boost = !telemetry.nitroAllowed && telemetry.boost;
      const showNitro = telemetry.nitroAllowed === true || !!boost;
      this.refs.boostLabel.textContent = boost ? (boost.cooling?'COOLING':boost.active?'OVERBOOST':'TURBO') : 'NITRO';
      this.refs.nitroWidget.classList.toggle('hidden', !showNitro);
      if (showNitro) {
        const nPct = clamp(boost ? boost.pressure || 0 : telemetry.nitro != null ? telemetry.nitro : 0, 0, 1);
        this.refs.nitroFill.style.width = (nPct * 100).toFixed(1) + '%';
        this.refs.nitroPct.textContent = Math.round(nPct * 100) + '%';
        this.refs.nitroWidget.classList.toggle('active', !!telemetry.nitroActive);
      }

      /* Context-sensitive: ERS & DRS (ONLY when ersEnabled is true) */
      const showErs = telemetry.ersEnabled === true;
      this.refs.ersWidget.classList.toggle('hidden', !showErs);
      if (showErs) {
        const soc = clamp(telemetry.ersSoC != null ? telemetry.ersSoC : 0, 0, 1);
        this.refs.ersFill.style.width = (soc * 100).toFixed(1) + '%';
        this.refs.ersPct.textContent = Math.round(soc * 100) + '%';
        const mode = (telemetry.ersMode || 'balanced').toUpperCase();
        this.refs.ersMode.textContent = mode;
        this.refs.ersMode.setAttribute('data-mode', mode.toLowerCase());
        const dep = telemetry.ersDeployingKw || 0;
        const reg = telemetry.ersRegenKw || 0;
        if (dep > 1) {
          this.refs.ersFlow.textContent = 'DEPLOY ' + Math.round(dep) + 'kW';
          this.refs.ersFlow.className = 'ld-ers-flow deploy';
        } else if (reg > 1) {
          this.refs.ersFlow.textContent = 'REGEN +' + Math.round(reg) + 'kW';
          this.refs.ersFlow.className = 'ld-ers-flow regen';
        } else {
          this.refs.ersFlow.textContent = 'IDLE';
          this.refs.ersFlow.className = 'ld-ers-flow';
        }
        const drsActive = !!telemetry.drsActive;
        const drsReady = !!warn.drs && !drsActive;
        this.refs.drsBadge.textContent = drsActive ? 'DRS OPEN' : (drsReady ? 'DRS RDY' : 'DRS');
        this.refs.drsBadge.classList.toggle('open', drsActive);
        this.refs.drsBadge.classList.toggle('ready', drsReady);
      }

      /* Context-sensitive: Tires (ONLY when tireSimActive is true) */
      const showTires = telemetry.tireSimActive === true;
      this.refs.tireWidget.classList.toggle('hidden', !showTires);
      if (showTires) {
        const wheels = Array.isArray(telemetry.wheels) ? telemetry.wheels : [];
        const optT = telemetry.tireOptimalTempC || 88;
        this.refs.tireAvgTemp.textContent = Math.round(telemetry.tireTempC || 0) + '°C';
        this._syncTireCells(wheels.length);
        for (let i = 0; i < wheels.length; i++) {
          const w = wheels[i];
          const c = this.refs.tireCells[i];
          const wear = clamp(w.wear || 0, 0, 1);
          const col = tireTempColor(w.tempC, optT);
          c.block.style.background = col;
          c.block.style.opacity = String(clamp(1 - wear * 0.55, 0.35, 1));
          c.txt.textContent = (w.id || '') + ' ' + Math.round(w.tempC || 0) + '°';
        }
      }

      /* Context-sensitive: Motorcycle lean angle (ONLY on bikes) */
      this.refs.leanWidget.classList.toggle('hidden', !isBike);
      if (isBike) {
        // The simulator points down +Z, so positive world roll is left on screen.
        const lean = -(telemetry.leanDeg || 0);
        const maxLean = Math.max(10, telemetry.maxLeanDeg || 55);
        const rad = clamp(lean / maxLean, -1, 1) * (Math.PI * 0.42);
        const nx = 80 + Math.sin(rad) * 42;
        const ny = 52 - Math.cos(rad) * 42;
        this.refs.leanNeedle.setAttribute('x2', nx.toFixed(1));
        this.refs.leanNeedle.setAttribute('y2', ny.toFixed(1));
        const extreme = Math.abs(lean) > maxLean * 0.86;
        this.refs.leanNeedle.setAttribute('stroke', extreme ? '#ef4444' : '#ffffff');
        this.refs.leanVal.textContent = (Math.round(lean) < 0 ? 'L ' : (Math.round(lean) > 0 ? 'R ' : '')) + Math.abs(Math.round(lean)) + '°';
        this.refs.leanWidget.classList.toggle('extreme', extreme);
        const whl = telemetry.wheelieDeg || 0;
        this.refs.wheelieVal.classList.toggle('hidden', whl <= 1.2);
        this.refs.wheelieVal.textContent = 'WHL ' + Math.round(whl) + '°';
      }

      /* Vehicle damage indicator silhouette */
      const dmgMode = cat === 'f1' ? 'f1' : (isBike ? 'bike' : 'car');
      this._buildDamageSilhouette(dmgMode);
      const dmg = telemetry.damage;
      const zones = (dmg && dmg.zones) || {};
      const overall = dmg && dmg.overall != null ? clamp(dmg.overall, 0, 1) : 0;
      Object.keys(this.refs.dmgZones).forEach((k) => {
        const val = zones[k] != null ? zones[k] : (k === 'engine' ? overall * 0.6 : overall * 0.4);
        this.refs.dmgZones[k].setAttribute('fill', damageColor(val));
      });
      this.refs.dmgPct.textContent = Math.round((1 - overall) * 100) + '%';

      /* Warning lights row */
      WARNING_DEFS.forEach((def) => {
        let on = !!warn[def.key];
        if (def.key === 'abs' && telemetry.absActive) on = true;
        if (def.key === 'tc' && telemetry.tcActive) on = true;
        if (def.key === 'overRev' && telemetry.overRev) on = true;
        if (def.key === 'offroad' && telemetry.offroad) on = true;
        if (def.key === 'fallen' && telemetry.fallen) on = true;
        if (def.key === 'drs' && (telemetry.drsActive || warn.drs)) on = true;
        const lamp = this.refs.warnings[def.key];
        if (lamp) {
          lamp.classList.toggle('on', on);
          if (def.key === 'drs') lamp.classList.toggle('open', !!telemetry.drsActive);
        }
      });

      /* Opponents standings panel */
      const opps = Array.isArray(race.opponents) ? race.opponents : [];
      const oppContainer = this.refs.oppList;
      if (oppContainer) {
        const maxRows = Math.min(opps.length, 6);
        while (oppContainer.children.length > maxRows) {
          oppContainer.removeChild(oppContainer.lastChild);
        }
        while (oppContainer.children.length < maxRows) {
          const row = el('div', 'ld-opp-row', oppContainer);
          el('span', 'ld-opp-pos', row);
          el('span', 'ld-opp-name', row);
          el('span', 'ld-opp-gap', row);
        }
        for (let i = 0; i < maxRows; i++) {
          const o = opps[i] || {};
          const row = oppContainer.children[i];
          row.classList.toggle('is-player', !!o.isPlayer);
          row.children[0].textContent = 'P' + (o.position != null ? o.position : (i + 1));
          row.children[1].textContent = String(o.name || o.id || ('RACER ' + (i + 1))).slice(0, 12);
          row.children[2].textContent = formatGap(o);
        }
        oppContainer.parentElement.classList.toggle('hidden', maxRows === 0);
      }

      /* Mini-map dots */
      if (this.trackBounds) {
        const pXZ = extractXZ(race.playerPosXZ || race.playerPos || race.playerPosition);
        if (pXZ) {
          const pm = this._mapPoint(pXZ.x, pXZ.z);
          this.refs.mapPlayer.setAttribute('cx', pm.cx.toFixed(1));
          this.refs.mapPlayer.setAttribute('cy', pm.cy.toFixed(1));
        }
        const g = this.refs.mapOppsGroup;
        const oppDots = opps.filter((o) => !o.isPlayer && extractXZ(o.posXZ || o.pos || o.position || o));
        while (g.children.length > oppDots.length) g.removeChild(g.lastChild);
        while (g.children.length < oppDots.length) {
          svgEl('circle', { r: '3.8', class: 'ld-map-opp' }, g);
        }
        for (let i = 0; i < oppDots.length; i++) {
          const o = oppDots[i];
          const xz = extractXZ(o.posXZ || o.pos || o.position || o);
          if (!xz) continue;
          const om = this._mapPoint(xz.x, xz.z);
          const dot = g.children[i];
          dot.setAttribute('cx', om.cx.toFixed(1));
          dot.setAttribute('cy', om.cy.toFixed(1));
          if (o.color) dot.setAttribute('fill', String(o.color));
        }
      }
    }

    destroy() {
      if (this.root && this.root.parentNode) {
        this.root.parentNode.removeChild(this.root);
      }
      this.root = null;
      this.refs = {};
    }
  }

  LD.Hud.HudRenderer = HudRenderer;
})();
