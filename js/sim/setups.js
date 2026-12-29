/* Three local setup sheets per machine. All trims are relative to the race build. */
(function () {
  'use strict';
  const slots = ['Road','Attack','Rain'];
  const ranges = {
    steerSensitivity:[.5,1.8], steerDeadzone:[0,.25], throttleRamp:[3,12],
    brakePower:[75,120], bias:[-8,8], stability:[0,1], aero:[-25,25],
    leanRate:[70,140], antiWheelie:[0,100], distance:[85,145], fov:[55,85]
  };
  const presets = [
    {steerSensitivity:1,steerDeadzone:.06,throttleRamp:6,brakePower:100,bias:0,
     stability:.75,aero:0,leanRate:100,antiWheelie:35,distance:100,fov:66,manualTransmission:false,absEnabled:true,tcEnabled:true},
    {steerSensitivity:1.3,throttleRamp:10,brakePower:108,bias:-2,stability:.5,aero:16,leanRate:120,antiWheelie:22},
    {steerSensitivity:.75,throttleRamp:4,brakePower:89,bias:3,stability:1,aero:24,leanRate:90,antiWheelie:65}
  ];
  const key = id => 'lightingdash.setups.v1.' + id;
  const memory = new Map();
  let legacy = {};
  function sanitize(index, values) {
    const result = {...presets[0],...presets[index]};
    for (const k of Object.keys(result)) {
      const v = values?.[k];
      if (ranges[k] && Number.isFinite(v)) {
        result[k] = Math.max(ranges[k][0], Math.min(ranges[k][1], v));
      } else if (!ranges[k] && typeof v === 'boolean') result[k] = v;
    }
    return result;
  }
  function read(id) {
    if (memory.has(id)) return memory.get(id);
    let saved;
    try { saved = JSON.parse((LD.PlayerStorage || localStorage).getItem(key(id))); } catch {}
    const sheet = {
      active: [0,1,2].includes(saved?.active) ? saved.active : 0,
      values: slots.map((_,i)=>sanitize(i, saved?.values?.[i] ?? (i ? null : legacy)))
    };
    memory.set(id,sheet);
    return sheet;
  }
  function save(id, slot, patch, reset=false) {
    const sheet = read(id);
    if (![0,1,2].includes(slot)) throw new RangeError('Unknown setup');
    sheet.active = slot;
    sheet.values[slot] = sanitize(slot, reset ? null : {...sheet.values[slot],...patch});
    try { (LD.PlayerStorage || localStorage).setItem(key(id), JSON.stringify(sheet)); return true; }
    catch { return false; }
  }
  function tune(base, settings) {
    const p = structuredClone(base);
    p.camera.chaseDist = (p.camera.chaseDist || 6) * settings.distance/100;
    p.camera.chaseFov = settings.fov;
    p.brakes.maxForce *= settings.brakePower / 100;
    p.brakes.biasFront = Math.max(.4,Math.min(.9,p.brakes.biasFront + settings.bias / 100));
    if (p.bike) {
      p.bike.leanRate *= settings.leanRate / 100;
      p.bike.antiWheelieDefault = settings.antiWheelie / 100;
    } else {
      const trim = settings.aero / 100;
      p.aero.clAFront *= 1 + trim;
      p.aero.clARear *= 1 + trim;
      p.aero.cdA *= 1 + trim * .45;
    }
    return p;
  }
  function apply(app, id) {
    const sheet = read(id);
    const settings = sheet.values[sheet.active];
    // Assign only input parameters. Do not persist per-machine settings globally.
    app.controls.setup = settings;
    if (app.active && app.playerEntity?.vehicleId === id && app.playerEntity.raceBuild) {
      app.playerEntity.profile = tune(app.playerEntity.raceBuild,settings);
    }
    return settings;
  }
  LD.Setups = {slots,read,save,tune,apply, migrate(controls){legacy=sanitize(0,controls);}};
})();
