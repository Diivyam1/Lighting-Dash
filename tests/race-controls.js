'use strict';
const assert = require('node:assert/strict');
require('../tools/train-drivers');
require('../js/racing/race-director');
require('../js/sim/input-controls');
require('../js/scene3d/simulator-app');

const director = new LD.RaceDirector({laps:1}, {length:1000});
const a = {id:'a',gridSlot:0,progress:{dist:-25}};
const b = {id:'b',gridSlot:1,progress:{dist:-25},isPlayer:true};
const field = [b,a];
director.attach(field,b);
assert.equal(director.playerPlace(field,b),2);
director.recordSplits(field,0);
a.progress.dist=25;
b.progress.dist=10;
director.recordSplits(field,2);
const gap = now => {
  const rows=director.standings(field);
  return director.gapText(rows[1],rows[0],now);
};
assert.equal(gap(2),'+0.60s');
a.progress.dist=50;
director.recordSplits(field,3);
assert.equal(gap(3),'+1.60s');
director.stateOf(b).eliminated=true;
assert.equal(gap(3),'OUT');
director.attach(field,b);
assert.equal(director.splits.length,0);
a.progress={dist:1000,finished:true,finishTime:68};
b.progress={dist:1001,finished:true,finishTime:70};
assert.equal(gap(88),'+2.00s');
console.log('Grid order, timing, elimination, restart and finish order passed');

// Exercise the input event handlers as well as the fixed-step sample path.
const events = {};
global.addEventListener=(key,cb)=>{events[key]=cb;};
global.document={
  hidden:false, addEventListener:global.addEventListener, querySelectorAll:()=>[],
  getElementById:()=>({classList:{toggle(){},add(){}}})
};
Object.defineProperty(global,'navigator',{value:{
  getGamepads:()=>[{axes:[.04],buttons:[]}]
},configurable:true});
const controls=new LD.Sim.InputControls();
const app=LD.simApp=Object.assign(Object.create(LD.SimApp.SimulatorApp.prototype),{
  phase:'racing',active:true,paused:false,controls,trackData:{grip:1}
});
controls.onAction=action=>app._handleAction(action);
const key=(code,repeat=false)=>events.keydown({code,repeat,preventDefault(){}});
const sample=()=>app._controlsFor({isPlayer:true,progress:{}},1/120);
assert(sample().steer===0);
key('KeyD');
key('KeyW');
key('KeyE');
const first=sample();
assert(first.steer<0 && first.throttle>0 && first.shiftUp);
assert.equal(sample().shiftUp,false);
key('KeyP');
assert(app.paused);
key('KeyP',true);
assert(app.paused);
key('KeyQ');
key('KeyP');
assert(!app.paused);
assert.equal(sample().shiftDown,false);
assert.equal(sample().throttle,0);
controls.touch.steerLeft=1;
assert(sample().steer>0);
document.hidden=true;
events.visibilitychange();
assert(app.paused && controls.touch.steerLeft===0);
events.visibilitychange();
assert(app.paused);
console.log('Keyboard, touch, controller dead zone, shifts and pause passed');

require('../js/sim/setups');
require('../js/racing/pace-plan');
require('../js/racing/racing-line');
const machine=LD.Fleet.current.id;
const gamepad={axes:[.63],buttons:[]};
navigator.getGamepads=()=>[gamepad];
key('KeyP');
document.hidden=false;
const rates=[];
for(const slot of [0,1,2]){
  LD.Setups.save(machine,slot,{});
  LD.Setups.apply(app,machine);
  controls.release();
  assert.equal(sample().steer,0,'held stick must rearm at neutral');
  gamepad.axes[0]=0; sample(); gamepad.axes[0]=.63;
  key('KeyS');
  const pedal=sample();
  assert(pedal.brake>0 && pedal.brake<1);
  assert(Number.isFinite(pedal.steer) && pedal.steer<0);
  assert.equal(pedal.ruleset,controls.settings.ruleset);
  controls.release();
  key('KeyD');
  rates.push(-sample().steer);
}
assert(rates[2]<rates[0] && rates[0]<rates[1]);
controls.release();
gamepad.axes[0]=0;
for(const mode of ['braking','off','full']){
  key('KeyL');
  assert.equal(controls.settings.lineMode,mode);
  key('KeyL',true);
  assert.equal(controls.settings.lineMode,mode);
}
app.tuning=true;
key('KeyD');key('KeyW');key('KeyL');
const idle=sample();
assert.equal(idle.throttle,0);
assert.equal(Math.abs(idle.steer),0);
assert.equal(controls.settings.lineMode,'full');
console.log('Per-vehicle brake, analogue axis, digital response, guide toggle and tuning lock passed');
