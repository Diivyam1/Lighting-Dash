/* Run with node tests/apex.js. Uses the game's actual dynamics and Three.js. */
'use strict';
const assert=require('node:assert/strict');
require('../tools/train-drivers');
const store=new Map();
global.localStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
require('../js/sim/setups');
require('../js/racing/pace-plan');
require('../js/racing/racing-line');
require('../js/scene3d/scene-manager');

const {Setups:S,Fleet,Sim,PacePlan:P}=LD;
const profile=i=>Sim.VEHICLES.get(Fleet.models[i].id);
const car=profile(0),bike=profile(20);
S.migrate({steerSensitivity:1.1,manualTransmission:true,bindings:{line:'A'}});
assert.equal(S.read(car.id).values[0].steerSensitivity,1.1);
assert.equal(S.read(car.id).values[0].bindings,undefined);
S.save(car.id,1,{brakePower:105,fov:70,steerDeadzone:4,aero:20});
S.save(bike.id,2,{leanRate:125,antiWheelie:0});
assert.equal(S.read(car.id).values[0].brakePower,100);
assert.equal(S.read(car.id).values[1].steerDeadzone,.25);
assert.equal(S.read(bike.id).values[1].brakePower,108);
const mock={active:true,controls:{},playerEntity:{raceBuild:car,vehicleId:car.id}};
const original=structuredClone(car);
for(let i=0;i<5;i++)S.apply(mock,car.id);
assert.deepEqual(car,original);
assert.equal(mock.playerEntity.profile.brakes.maxForce,car.brakes.maxForce*1.05);
assert(mock.playerEntity.profile.aero.cdA>car.aero.cdA);
assert.equal(mock.playerEntity.profile.camera.chaseFov,70);
const tuned=S.tune(bike,S.read(bike.id).values[2]);
assert.equal(tuned.bike.antiWheelieDefault,0);
assert.equal(tuned.bike.leanRate,bike.bike.leanRate*1.25);
// Load a fresh copy so the in-memory cache cannot mask a persistence error.
delete require.cache[require.resolve('../js/sim/setups')];
require('../js/sim/setups');
assert.deepEqual(LD.Setups.read(car.id),S.read(car.id));
LD.Setups.save(car.id,1,{},true);
assert.equal(LD.Setups.read(car.id).values[1].brakePower,108);
assert.equal(LD.Setups.read(car.id).values[0].steerSensitivity,1.1);
assert.equal(LD.Setups.read(bike.id).active,2);
console.log('Setup isolation, upgrades, storage reload, reset and range checks passed');

for(const v of Fleet.models){
  const p=Sim.VEHICLES.get(v.id);
  for(const settings of S.read(v.id).values) {
    const t=S.tune(p,settings);
    assert(Number.isFinite(t.brakes.maxForce+t.camera.chaseDist+t.camera.chaseFov));
  }
  for(const speed of [60,130,220]) {
    const world=new Sim.PhysicsWorld();
    const e=world.spawnVehicle({id:'player',vehicleId:v.id,isPlayer:true});
    e.body.velocity.z=speed/3.6;
    e.dyn.drivetrain.gear=Math.max(1,Math.round(speed/p.maxSpeedKmh*p.engine.gearRatios.length));
    let max=0,release;
    for(let t=0;t<390;t++){
      world.advance(1/120,()=>({player:true,grip:.82,throttle:.86,brake:0,steer:t<204?1:0,stability:.75}));
      if(t===204)release=e.body.yaw;
      max=Math.max(max,Math.abs(Math.atan2(e.dyn.lateralSpeedMs,e.dyn.forwardSpeedMs)));
    }
    assert(max<.21 && release>.04 && Math.abs(e.body.yaw-release)<.24,v.name+' at '+speed+' km/h: '+[release,max,e.body.yaw]);
  }
}
console.log('120 wet steering and release scenarios passed across all 40 vehicles');

for (const v of Fleet.models.slice(0,20)) {
  const w=new Sim.PhysicsWorld(), e=w.spawnVehicle({id:'player',vehicleId:v.id,isPlayer:true});
  const step=(throttle,brake,seconds)=>{
    for(let i=0;i<120*seconds;i++)w.advance(1/120,()=>({player:true,steer:0,brake,throttle}));
  };
  step(0,1,.4);
  assert.equal(e.dyn.drivetrain.gear,1);
  step(0,1,5);
  assert.equal(e.dyn.drivetrain.gear,-1);
  assert(e.dyn.forwardSpeedMs< -1 && e.dyn.forwardSpeedMs>= -7.1,v.name);
  step(1,0,2);
  assert(e.dyn.forwardSpeedMs>0 && e.dyn.drivetrain.gear>=1,v.name);
}
console.log('Automatic reverse hold, speed limit and forward recovery passed for 20 cars');

const tracks=LD.CONFIG.tracks.map(t=>LD.Scene3D.Track3D.buildSpline(t));
assert.equal(new Set(tracks.map(t=>P.colors[t.def.id])).size,6);
for(const track of tracks){
  const nodes=P.path(track);
  assert(nodes.some(p=>p.offset>2)&&nodes.some(p=>p.offset< -2));
  for(const p of nodes){
    assert(Math.abs(p.offset)<track.roadHalfWidth-2);
    assert(Number.isFinite(p.x+p.y+p.z+p.bend)&&p.ds>2&&p.ds<12);
  }
  for(const v of Fleet.models){
    const p=Sim.VEHICLES.get(v.id),dry=P.speeds(nodes,p,1),wet=P.speeds(nodes,p,.8);
    assert(Math.min(...wet.targets)<Math.min(...dry.targets));
    for(const [i,speed] of wet.targets.entries()){
      const next=wet.targets[(i+1)%nodes.length];
      assert(speed>0 && speed<=dry.targets[i]+1e-6);
      assert(speed**2-next**2<=2*wet.brake*nodes[i].ds+1e-6);
      assert.equal(P.cue(wet,i,speed+4),2);
      assert.equal(P.cue(wet,i,0),0);
    }
    assert(wet.targets.some((v,i)=>P.cue(wet,i,v-3)===1));
  }
}
console.log('240 dry/wet vehicle and track pairs passed, including the finish-line seam');

(async()=>{
  const T=await import('../vendor/three.module.js');
  require('../js/damage/effects');
  const fx=new LD.Damage.EffectsSystem({THREE:T,scene:new T.Scene()});
  assert(!fx.emitSkidMark('FL',0,0,0,0,1));
  assert(fx.emitSkidMark('FL',.5,.1,.5,0,1));
  fx.emitSmoke({x:0,y:0,z:0},1);
  const plume=fx.smoke.find(p=>p.active);
  const mask=plume.mesh.material.map.image.data;
  assert.equal(mask[3],0);
  assert(mask[(32*64+32)*4+3]>155);
  const lens=new T.PerspectiveCamera();
  lens.position.set(plume.x,plume.y,plume.z);
  fx.update(.01,lens);
  assert.equal(plume.mesh.material.opacity,0);
  lens.position.z+=5;
  fx.update(.01,lens);
  assert(plume.mesh.material.opacity>0);
  const skid=fx.skids[0].mesh;
  assert(skid.material.map && skid.rotation.x<0 && skid.position.x===.25);
  fx.emitSkidMark('FL',0,0,0,0,0);
  assert(!fx.emitSkidMark('FL',1,.1,1,0,1));
  const chip={style:{}};
  global.document={getElementById:()=>chip,documentElement:{style:{setProperty(){}}}};
  const mgr=Object.assign(Object.create(LD.Scene3D.SceneManager.prototype),{
    THREE:T,ready:true,camera:new T.PerspectiveCamera(),cameraMode:Sim.CONSTANTS.CAMERA_MODE.CHASE,
    trackGroup:new T.Group()
  });
  const e={dyn:{speedMs:67},progress:{s:0},profile:car};
  const app={playerEntity:e,phase:'racing',controls:{settings:{lineMode:'full'}}};
  let z=0;
  for(const step of [1/30,1/120,1/60])for(const v of [67,-14]){
    e.dyn.speedMs=Math.abs(v);
    for(let i=0;i<60;i++){
      z+=v*step;
      mgr.updateCamera(e,{x:0,y:1,z,yaw:0},null,step);
      const gap=z-mgr.camera.position.z;
      assert(gap>car.length/2 && gap<car.camera.chaseDist+1);
    }
  }
  for(const circuit of tracks)for(const side of [-1,1]){
    mgr.trackData=circuit;
    const a=circuit.samples[0],yaw=Math.atan2(a.tx,a.tz)-side*.85;
    const pose={x:a.x+side*10*a.nx,z:a.z+side*10*a.nz,y:a.y+car.height*.5,yaw};
    mgr.boomYaw=yaw;
    mgr.updateCamera(e,pose,null,1/60);
    const eye=mgr.camera.position;
    assert(circuit.query(eye.x,eye.z).barrierDist>1);
    mgr.camera.updateMatrixWorld();
    const screen=new T.Vector3(pose.x,a.y+.9,pose.z).project(mgr.camera);
    assert(Math.abs(screen.x)<.8 && Math.abs(screen.y)<.8);
  }
  const track=tracks[0];
  const update=LD.RacingLine.mount(mgr,track), mesh=mgr.trackGroup.children[0];
  update(app);
  assert(mesh.visible&&!chip.hidden&&chip.textContent.includes('KM/H'));
  e._lastControls={steer:-.65,brake:.31};
  update(app);
  assert(chip.textContent.includes('R 65%  BRK 31%'));
  const limits=mesh.geometry.getAttribute('limits');
  assert.equal(limits.getX(0),limits.getX(track.count*2));
  const version=limits.version;
  track.grip=.8;
  app.controls.settings.lineMode='braking';
  app.controls.settings.unit='mph';
  update(app);
  assert(limits.version>version && mesh.material.uniforms.brakingOnly.value===1);
  e.dyn.speedMs=132;
  update(app);
  assert(!chip.hidden&&chip.textContent.includes('BRAKE')&&chip.textContent.includes('MPH'));
  app.controls.settings.lineMode='off';
  update(app);
  assert(chip.hidden&&!mesh.visible);
  console.log('Chase framing, line visibility, speed units and wet-mode refresh passed');
})().catch(err=>{console.error(err);process.exitCode=1;});
