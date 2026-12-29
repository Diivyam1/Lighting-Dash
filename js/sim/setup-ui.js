window.addEventListener('DOMContentLoaded', () => {
  'use strict';
  const byId = id => document.getElementById(id);
  const app = LD.simApp, setups = LD.Setups;
  setups.migrate(app.controls.settings);
  const drawer = byId('sim-drawer');
  const machine = () => app.active ? app.playerEntity.vehicleId : LD.Fleet.current.id;
  const multiplier = v => v.toFixed(2) + 'x';
  const percent = v => Math.round(v*100) + '%';
  const signed = v => (v > 0 ? '+' : '') + v + '%';
  const fields = [
    ['steerSensitivity','Steering response',.5,1.8,.05,multiplier],
    ['steerDeadzone','Stick dead zone',0,.25,.01,percent],
    ['throttleRamp','Throttle response',3,12,.5,v=>multiplier(v/6)],
    ['brakePower','Brake pressure',75,120,1],
    ['bias','Front brake bias',-8,8,1,(v,p)=>percent(p.brakes.biasFront+v/100)],
    ['stability','Stability assist',0,1,.05,percent,'car'],
    ['aero','Downforce trim',-25,25,1,signed,'car'],
    ['leanRate','Lean response',70,140,5,null,'bike'],
    ['antiWheelie','Wheelie control',0,100,5,null,'bike'],
    ['distance','Chase distance',85,145,5,(v,p)=>((p.camera.chaseDist||6)*v/100).toFixed(1)+' m'],
    ['fov','Field of view',55,85,1,v=>v+'\u00b0']
  ];
  function change(patch, slot = setups.read(machine()).active, reset = false) {
    const ok = setups.save(machine(),slot,patch,reset);
    app.refreshSetup();
    byId('pit-save').textContent = ok ? 'Saved on this device' : 'Session only. Storage unavailable.';
  }
  const slots = setups.slots.map((name,index)=>{
    const button = document.createElement('button');
    button.textContent = name;
    button.onclick = () => change({},index);
    byId('pit-slots').append(button);
    return button;
  });
  const trims = fields.map(([key,title,min,max,step,format,kind])=>{
    const label = document.createElement('label');
    const span = document.createElement('span'), value = document.createElement('output');
    span.textContent = title;
    const control = document.createElement('input');
    Object.assign(control,{type:'range',min,max,step,id:({steerSensitivity:'sim-steer-sens',steerDeadzone:'sim-steer-dz'})[key] || 'pit-'+key});
    control.oninput = () => change({[key]:control.valueAsNumber});
    label.className = 'sim-row pit-trim';
    label.append(span,control,value);
    byId('pit-trims').append(label);
    return (s,p)=>{
      label.hidden = !!kind && kind !== (p.bike ? 'bike':'car');
      control.value = s[key];
      value.value = format ? format(s[key],p) : s[key] + '%';
      control.setAttribute('aria-valuetext',value.value);
    };
  });
  byId('sim-abs').onchange = e=>change({absEnabled:e.target.checked});
  byId('sim-tc').onchange = e=>change({tcEnabled:e.target.checked});
  byId('sim-transmission').onchange = e=>change({manualTransmission:e.target.value==='manual'});
  byId('pit-reset').onclick = ()=>change({},undefined,true);
  let previous;
  app.refreshSetup = () => {
    const id = machine(), sheet = setups.read(id);
    const p = app.active && app.playerEntity.raceBuild || LD.Sim.VEHICLES.get(id);
    const s = setups.apply(app,id);
    if (previous !== id) byId('pit-save').textContent = 'Saved per vehicle';
    previous = id;
    byId('sim-repair-btn').hidden=!app.active;
    byId('sim-perf-test-btn').hidden=!app.active;
    byId('pit-machine').textContent = p.name;
    slots.forEach((b,i)=>b.setAttribute('aria-pressed',i===sheet.active));
    trims.forEach(sync=>sync(s,p));
    byId('sim-transmission').value = s.manualTransmission ? 'manual' : 'auto';
    byId('sim-abs').checked = s.absEnabled;
    byId('sim-tc').checked = s.tcEnabled;
  };
  const pages = drawer.querySelectorAll('[data-page]');
  pages.forEach(b=>b.onclick=()=>{
    pages.forEach(tab=>tab.setAttribute('aria-pressed',tab===b));
    drawer.querySelectorAll('[data-panel]').forEach(p=>p.hidden=p.dataset.panel!==b.dataset.page);
    drawer.scrollTop = 0;
  });
  drawer.addEventListener('keydown',e=>{
    if (e.key === 'Escape') {
      e.stopPropagation();
      byId('sim-close-btn').click();
    }
  });
  window.addEventListener('vehiclechange',app.refreshSetup);
  app.refreshSetup();
});
