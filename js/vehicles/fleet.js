/* Shared catalogue selection and SI handling profiles for the simulator. */
(function () {
  'use strict';
  const models = LD.VehicleCatalogueData.vehicles;
  const sim = LD.Sim.VEHICLES;
  const key = 'lightingdash.garage';
  let selected = models[0];
  for (const v of models) {
    const p = structuredClone(sim.get(v.physics.profileId));
    const specs = v.specs;
    p.id = v.id;
    p.name = v.name;
    p.mass = specs.weightKg || p.mass;
    p.totalMass = p.mass + (p.riderMass || 0);
    p.maxSpeedKmh = specs.topSpeedKmh || p.maxSpeedKmh;
    p.theoreticalTopMs = p.maxSpeedKmh / 3.6;
    p.camera = {...p.camera, ...v.camera};
    p.colors = {...p.colors, body:v.preview.bodyColor, dark:v.preview.darkColor, accent:v.preview.accentColor};
    p.engine.turbo = /turbo/i.test(v.engineType);
    p.engine.peakPowerKw = Math.max(1, (specs.powerKw || p.engine.peakPowerKw) - (p.energy.ersPowerKw || 0));
    const gears = specs.gears || p.engine.gearRatios.length;
    const top = p.engine.redlineRpm * Math.PI * p.wheelRadius / (30 * p.engine.finalDrive * p.theoreticalTopMs);
    // Include the primary reduction in the effective first gear of high-revving engines.
    const firstLimit = {f1:118,superbike:132,motogp:146}[v.category];
    const first = firstLimit ? top * p.maxSpeedKmh / firstLimit : p.engine.gearRatios[0];
    p.engine.electric = specs.displacementCc === 0 && gears === 1;
    p.engine.gearRatios = Array.from({length:gears}, (_,i) => gears === 1 ? top :
      first * (top / first) ** (i / (gears - 1)));
    sim.PROFILES[p.id] = p;
  }
  try { selected = models.find(v => v.id === (LD.PlayerStorage || localStorage).getItem(key)) || selected; } catch {}
  LD.Fleet = {
    models, get current() { return selected; },
    choose(id) {
      const next = models.find(v => v.id === id);
      if (!next) return;
      selected = next;
      try { (LD.PlayerStorage || localStorage).setItem(key,id); } catch {}
      window.dispatchEvent(new CustomEvent('vehiclechange',{detail:next}));
    },
    rival(i) {
      const pool = models.filter(v => v.category === selected.category && v !== selected);
      return pool[i % pool.length];
    }
  };
})();
