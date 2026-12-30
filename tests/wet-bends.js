'use strict';
const assert=require('node:assert/strict');
require('../tools/train-drivers');
require('../js/scene3d/simulator-app');
const sample=LD.SimApp.SimulatorApp.prototype._controlsFor;
function replay(sign,offset,speed,program,seconds=3,radius=85,idx=10){
  const lateral=(x,z)=>Math.hypot(radius+sign*x,z)-radius;
  const trackQuery=(x,z)=>{
    const dist=Math.abs(lateral(x,z));
    return {y:0,normalY:1,surface:dist>9.3?'grass':dist>8.3?'gravel':dist>6.9?'curb':'asphalt'};
  };
  const world=new LD.Sim.PhysicsWorld({trackQuery});
  const p=world.spawnVehicle({id:'player',vehicleId:LD.Fleet.models[idx].id,isPlayer:true,x:offset*sign,yaw:0});
  p.body.velocity.z=speed;
  const app={playerEntity:p,phase:'racing',trackData:{grip:.816},controls:{sample(){
    const [steer,brake=0,throttle=0]=program(world.simTime);
    return {player:true,manualTransmission:true,steer:sign*steer,brake,throttle};
  }}};
  let trace=[];
  for(let i=0;i<seconds*120;i++){
    world.advance(1/120,e=>sample.call(app,e,1/120));
    const {x,z}=p.body.position;
    trace.push(lateral(x,z));
  }
  return trace;
}
for(const sign of [1,-1]){
  // Positive input is screen-right. Keep the commands identical on both sides.
  const bend=replay(sign,0,26,()=>[.65]);
  assert(Math.max(...bend.map(Math.abs))<6.1);
  const recover=t=>[t<2.2?1:t<2.65?-.4:.3,t<1?.45:0];
  const back=replay(sign,9.7,17,recover,4);
  const mirror=replay(-sign,9.7,17,recover,4);
  assert(back.every((x,i)=>Math.abs(x-mirror[i])<.001));
  assert(back.at(-1)<4 && Math.min(...back)>-6 && Math.max(...back)<10);
  const straight=replay(sign,0,26,()=>[0]);
  assert(straight.at(-1)>10,'no hidden path following');
  console.log({sign,peakOffset:Math.max(...bend),reentry:(back.findIndex(x=>x<7.5)+1)/120,finish:back.at(-1)});
}
