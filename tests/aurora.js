'use strict';
const assert=require('node:assert/strict');
require('../tools/train-drivers');
require('../js/sim/input-controls');
require('../js/scene3d/simulator-app');
require('../js/scene3d/scene-manager');
require('../js/damage/collision-system');
const events={};
global.addEventListener=(name,handler)=>events[name]=handler;
global.document={querySelectorAll:()=>[],addEventListener:global.addEventListener};
const track=LD.Scene3D.Track3D.buildSpline(LD.CONFIG.tracks.find(t=>t.id==='aurora-coast'));
track.grip=.816;
function setup(speed,offset=0,index=0,angle=0){
  const a=track.samples[index],yaw=Math.atan2(a.tx,a.tz)+angle;
  const controls=new LD.Sim.InputControls();
  controls.settings.manualTransmission=true;
  const w=new LD.Sim.PhysicsWorld({trackQuery:track.query,collisionSystem:new LD.Damage.CollisionSystem()});
  const p=w.spawnVehicle({id:'player',isPlayer:true,vehicleId:'ferrari-sf90-stradale-2020',
    x:a.x+a.nx*offset,z:a.z+a.nz*offset,y:a.y,yaw});
  p.body.velocity.x=Math.sin(yaw)*speed;
  p.body.velocity.z=Math.cos(yaw)*speed;
  p.dyn.drivetrain.gear=speed>14?2:1;
  const app=LD.simApp=Object.assign(Object.create(LD.SimApp.SimulatorApp.prototype),
    {controls,active:true,trackData:track,playerEntity:p,phase:'racing'});
  let keys='';
  function drive(next,ticks){
    for(const k of 'WASD')if(next.includes(k)!==keys.includes(k))
      events[next.includes(k)?'keydown':'keyup']({code:'Key'+k,preventDefault(){}});
    keys=next;
    for(let i=0;i<ticks;i++)w.advance(1/120,e=>app._controlsFor(e,1/120));
    const {x,z}=p.body.position;
    return {wheel:p.dyn.steerAngle*180/Math.PI,heading:(p.body.yaw-yaw)*180/Math.PI,
      rate:p.body.yawRate,offset:track.query(x,z).centerOffset,speed:p.dyn.speedMs*3.6};
  }
  return {p,drive};
}
for(const speed of [12.5,19.72,35])for(const key of ['A','D']){
  const {drive}=setup(speed);
  const sign=key==='D'?-1:1;
  const tap=drive(key,18);
  assert(tap.wheel*sign>(speed===35?2:4.5));
  assert(tap.heading*sign>0);
  drive(key,42);
  const counter=key==='A'?'D':'A';
  let ticks=0,step;
  do {step=drive(counter,1);ticks++;}while(step.wheel*sign>=0 && ticks<24);
  assert(ticks<=9);
  assert(drive(counter,8).rate*sign<0);
  assert(Math.abs(drive('',84).wheel)<.05);
  console.log(speed,key,'150ms wheel degrees',tap.wheel.toFixed(2),'counter ticks',ticks);
}
// Known inputs on a clean car, not a reconstruction of the reported collisions.
for(const side of [-1,1]){
  const {drive}=setup(71/3.6,9*side);
  const into=side===1?'D':'A',counter=side===1?'A':'D';
  const braking=drive('S'+into,150);
  assert(braking.speed<52 && braking.speed>40);
  assert(Math.abs(drive('W'+into,55).offset)<6);
  for(let i=0;i<18;i++){
    const step=drive((i<12?'W':'')+counter,10);
    assert(Math.abs(step.offset)<7.5);
  }
}
