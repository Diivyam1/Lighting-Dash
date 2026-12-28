/* Run from the project root with node tests/storm.js. No network or GPU required. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const lap = require('../tools/train-drivers.js');
require('../js/racing/policy.js');
const html = fs.readFileSync('index.html','utf8');
for (const [,file] of html.matchAll(/<script src="([^"]+)"/g)) {
  new vm.Script(fs.readFileSync(file,'utf8'),{filename:file});
}
const models=LD.Fleet.models;
assert.equal(new Set(models.map(v=>v.id)).size,40);
assert.equal(new Set(models.map(v=>v.asset.glb)).size,40);
for (const category of ['f1','hypercar','superbike','motogp']) {
  assert.equal(models.filter(v=>v.category===category).length,10);
}
const manifest=JSON.parse(fs.readFileSync('data/vehicles/assets.manifest.json')).assets;
assert.equal(manifest.length,40);
for (const v of models) {
  assert.equal(manifest.find(a=>a.vehicleId===v.id).expectedGlb,v.asset.glb);
  const profile=LD.Sim.VEHICLES.get(v.id);
  assert.equal(profile.id,v.id);
  assert.equal(profile.engine.gearRatios.length,v.specs.gears);
  const b=fs.readFileSync(v.asset.glb);
  assert.equal(b.toString('ascii',0,4),'glTF',v.id);
  assert.equal(b.readUInt32LE(4),2);
  assert.equal(b.readUInt32LE(8),b.length);
  const doc=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)));
  const names=doc.nodes.map(node=>node.name);
  for (const name of ['Body','FrontR','RearR']) assert(names.includes(name),v.id);
  if (profile.type==='car') assert(names.includes('RearL') && names.includes('FrontL'),v.id);
  const w=new LD.Sim.PhysicsWorld();
  const e=w.spawnVehicle({id:'test',vehicleId:v.id});
  const drive=(frames,input)=>{
    for(let j=0;j<frames;j++) w.advance(1/60,()=>({steer:0,brake:0,throttle:0,...input}));
    return e.dyn.forwardSpeedMs;
  };
  const speed=drive(300,{throttle:1});
  assert(speed>12,v.id+' launch');
  assert(drive(60,{brake:1})<speed-3,v.id+' braking');
}
console.log('40 GLBs, wheel rigs, launch and braking passed');

const gearbox=LD.Sim.Drivetrain;
const car=LD.Sim.VEHICLES.get(models[0].id);
const state=gearbox.createDrivetrainState(car);
const step=(input,count=1)=>{
  for(let i=0;i<count;i++) gearbox.stepDrivetrain(state,car,{manual:true,...input},1/120);
};
step({shiftUp:true});
assert.equal(state.gear,2);
step({},60);
step({shiftDown:true,speedMs:70});
assert.equal(state.gear,2,'unsafe downshift');
step({shiftDown:true,speedMs:12});
assert.equal(state.gear,1);
step({nitro:true,throttle:1,speedMs:26},240);
assert(state.overboost);
step({nitro:true,throttle:1,speedMs:26},540);
assert(state.cooling && !state.overboost);
step({},1200);
assert(!state.cooling && state.boostPressure<.01);
console.log('Manual shift protection, turbo spool and cooling passed');

const tracks=LD.CONFIG.tracks.map(t=>LD.Scene3D.Track3D.buildSpline(t));
assert.equal(new Set(tracks.map(t=>Math.floor(t.length))).size,6);
for(const [r,t] of tracks.entries()){
  assert(t.length>3600);
  for(const p of t.samples){
    const q=t.query(p.x,p.z);
    assert(Math.abs(q.y-p.y)<.01 && Math.abs(q.centerOffset)<.01);
    assert(Number.isFinite(q.grade));
  }
  for (const i of [0,10,20,30]) {
    const result=lap(i,r,LD.DriverPolicy[i<20?'car':'bike'],210);
    assert(result.metres>=Math.floor(t.length) && result.off===0,JSON.stringify(result));
  }
  console.log(t.def.name, Math.round(t.length)+' m, four solo AI laps passed');
}
