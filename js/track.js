/* Lighting Dash — builds each circuit from a seed: road shape, hills, props. */
(function () {
  'use strict';

  const C = LD.CONFIG;
  const U = LD.Utils;
  const SL = C.segmentLength;

  function build(def) {
    const segs = [];
    const palette = LD.PALETTES[def.theme];
    const rand = U.rng(def.seed);

    function lastY() {
      return segs.length ? segs[segs.length - 1].p2.world.y : 0;
    }

    function addSegment(curve, y) {
      const n = segs.length;
      const band = Math.floor(n / C.rumbleLength) % 2;
      segs.push({
        index: n,
        curve: curve,
        p1: { world: { y: lastY(), z: n * SL }, camera: {}, screen: {} },
        p2: { world: { y: y, z: (n + 1) * SL }, camera: {}, screen: {} },
        colorIndex: n < 2 ? 'start' : (band ? 'dark' : 'light'),
        start: n < 2,
        sprites: [],
        clip: 0,
        fogAlpha: 0,
        looped: false
      });
    }

    function addRoad(enter, hold, leave, curve, hill) {
      const startY = lastY();
      const endY = startY + hill * SL;
      const total = enter + hold + leave;
      for (let n = 0; n < enter; n++) {
        addSegment(U.easeIn(0, curve, n / enter), U.easeInOut(startY, endY, n / total));
      }
      for (let n = 0; n < hold; n++) {
        addSegment(curve, U.easeInOut(startY, endY, (enter + n) / total));
      }
      for (let n = 0; n < leave; n++) {
        addSegment(U.easeInOut(curve, 0, n / leave), U.easeInOut(startY, endY, (enter + hold + n) / total));
      }
    }

    /* Home straight with the start line. */
    addRoad(30, 70, 30, 0, 0);

    /* Mixed sections: curves, crests, dips and short straights. */
    let dir = 1;
    for (let s = 0; s < 11; s++) {
      const enter = 20 + Math.floor(rand() * 10);
      const hold = 28 + Math.floor(rand() * 30);
      const leave = 20 + Math.floor(rand() * 10);
      const r = rand();
      let curve, hill;
      if (r < 0.2) {
        curve = 0;
        hill = (rand() * 2 - 1) * 14;
      } else {
        dir = rand() < 0.72 ? -dir : dir;
        curve = dir * (1.3 + rand() * 2.9);
        hill = (rand() * 2 - 1) * (rand() < 0.45 ? 8 : 16);
        if (rand() < 0.3) hill = 0;
      }
      const yNow = lastY();
      if (Math.abs(yNow) > 4200) {
        /* Pull the road back toward ground level so the lap closes smoothly. */
        const target = (rand() * 2 - 1) * 1000;
        addRoad(enter, hold, leave, curve * 0.6, -(yNow + target) / SL);
      } else {
        addRoad(enter, hold, leave, curve, hill);
      }
      if (rand() < 0.25) {
        addRoad(12, 16 + Math.floor(rand() * 12), 12, 0, (rand() * 2 - 1) * 6);
      }
    }

    /* Close the loop at y = 0. */
    addRoad(20, 34, 20, 0, -lastY() / SL);

    const total = segs.length;

    /* Street lamps along both sides. */
    for (let i = 6; i < total; i += 9) {
      segs[i].sprites.push({ type: 'lamp', offset: 1.32 + rand() * 0.1, worldW: 520, pct: 0.5 });
      segs[i].sprites.push({ type: 'lamp', offset: -1.32 - rand() * 0.1, worldW: 520, pct: 0.5 });
    }

    /* Palms near the road and far from it. */
    for (let i = 4; i < total; i += 6) {
      if (rand() < 0.72) {
        const side = rand() < 0.5 ? -1 : 1;
        segs[i].sprites.push({
          type: 'palm',
          offset: side * (1.75 + rand() * 1.6),
          worldW: 900 + rand() * 500,
          pct: 0.5
        });
      }
      if (rand() < 0.4) {
        const side = rand() < 0.5 ? -1 : 1;
        segs[i].sprites.push({
          type: 'palm',
          offset: side * (2.8 + rand() * 2.4),
          worldW: 1200 + rand() * 700,
          pct: 0.5
        });
      }
    }

    /* Billboards at wide gaps. */
    for (let i = 60; i < total - 20; i += 120 + Math.floor(rand() * 50)) {
      const side = rand() < 0.5 ? -1 : 1;
      segs[i].sprites.push({
        type: 'billboard' + Math.floor(rand() * 4),
        offset: side * (1.95 + rand() * 0.3),
        worldW: 1650,
        pct: 0.5
      });
    }

    /* Curve warning signs at the start of sharp turns. */
    for (let i = 2; i < total; i++) {
      const c = segs[i].curve;
      const prev = segs[i - 1].curve;
      if (Math.abs(c) > 2.2 && Math.abs(prev) <= 2.2) {
        segs[i].sprites.push({
          type: c > 0 ? 'signR' : 'signL',
          offset: c > 0 ? -1.55 : 1.55,
          worldW: 480,
          pct: 0.2
        });
      }
    }

    return {
      def: def,
      id: def.id,
      name: def.name,
      theme: def.theme,
      palette: palette,
      segments: segs,
      totalSegments: total,
      length: total * SL
    };
  }

  LD.Track = { build };
})();
