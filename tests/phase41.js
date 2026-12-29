'use strict';
const assert=require('node:assert/strict');
require('../tools/train-drivers');
require('../js/racing/policy');
require('../js/damage/collision-system');
require('../js/scene3d/simulator-app');
const appProto=LD.SimApp.SimulatorApp.prototype;
const zero={throttle:0,brake:0,steer:0,player:true,manualTransmission:true};
const track=LD.Scene3D.Track3D.buildSpline(LD.CONFIG.tracks[0]);
const collisionSystem=new LD.Damage.CollisionSystem();
const w=new LD.Sim.PhysicsWorld({collisionSystem});
let hits=0;
w.onImpact=()=>hits++;
for (const idx of [0,10,20,30]){
  const vehicleId=LD.Fleet.models[idx].id;
  function spawn(yaw=.76) {
    w.clear();
    return w.spawnVehicle({id:'player',vehicleId,isPlayer:true,yaw});
  }
  function run(n,ctrl,fps=60){
    for(let i=0;i<n*fps;i++)w.advance(1/fps,()=>({...zero,...ctrl}));
  }
  const positions=[];
  for(const fps of [30,60,120,144]){
    const p=spawn();
    run(3,{},fps);
    assert.equal(p.dyn.speedMs,0);
    run(7,{throttle:.8,manualTransmission:false},fps);
    assert(p.dyn.speedMs>20);
    const {x,z}=p.body.position;
    assert(Math.abs(x*Math.cos(.76)-z*Math.sin(.76))<.01,vehicleId+' straight');
    positions.push(z);
    run(9,{brake:1},fps);
    assert(p.dyn.speedMs<.25,vehicleId+' brake '+p.dyn.speedMs);
    assert.equal(w.stepCount,19*120);
  }
  assert(Math.max(...positions)-Math.min(...positions)<1e-5);
  for(const speed of [9,30,65])for(const sign of [-1,1]){
    const p=spawn(0);
    p.body.velocity.z=speed;
    run(1,{steer:sign*.72});
    assert(p.body.yaw*sign>0,vehicleId+' turn');
    run(2,{});
    assert(Math.abs(p.dyn.steerAngle)<.003 && Math.abs(p.body.yawRate)<.09,vehicleId+' release');
  }
  const stops=[1,.8,.48].map(grip=>{
    const p=spawn(0);p.body.velocity.z=32;
    run(10,{brake:1,grip});return p.body.position.z;
  });
  assert(stops[0]<stops[1]&&stops[1]<stops[2],vehicleId+' '+stops);
  const p=spawn(0),o=w.spawnVehicle({id:'opponent',vehicleId,x:4});
  o.aiDef={skill:.9};const a=track.samples[0];
  const app=Object.assign(Object.create(appProto),{active:true,playerEntity:p,phase:'racing',world:w,
    trackData:track,controls:{sample:()=>({...zero})}});
  for(const [e,off] of [[p,-2],[o,2]]){
    Object.assign(e.body.position,{x:a.x+a.nx*off,z:a.z+a.nz*off});
    e.body.yaw=Math.atan2(a.tx,a.tz);
  }
  for(let j=0;j<180;j++)w.advance(1/60,(e,dt)=>app._controlsFor(e,dt));
  assert(!p.driver && o.driver && p.dyn.speedMs===0 && o.dyn.speedMs>1);
  const before=hits;
  for(let j=0;j<12;j++){
    Object.assign(p.body.position,{x:0,z:0});Object.assign(o.body.position,{x:0,z:p.profile.length*.76});
    p.body.yaw=o.body.yaw=0;p.body.velocity.z=18;o.body.velocity.z=0;
    run(1,{});
    assert(Number.isFinite(p.body.yaw+p.body.position.x+o.dyn.speedMs));
  }
  assert(hits>before+2);
  const long=spawn();
  for(let k=0;k<60;k++){
    run(5,{manualTransmission:false,throttle:.7});
    run(5,{brake:1});
    assert(Number.isFinite(long.dyn.speedMs+long.body.yaw));
    assert(Math.abs(long.body.yaw-.76)<.01,vehicleId+' long drift '+long.body.yaw);
  }
  console.log(vehicleId,'10 min, 4 frame rates, AI separation, repeated impacts, braking metres',stops.map(Math.round));
}
