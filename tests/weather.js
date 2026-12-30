// Exercise the scene graph without opening a browser or creating a WebGL context.
const assert=require('node:assert/strict');
require('../tools/train-drivers.js');
const settings={'sim-weather':{value:'local'},'sim-time':{value:'cycle'},'sim-flashes':{value:'on'}};
global.document={getElementById:id=>settings[id]};
global.matchMedia=()=>({matches:false});
require('../js/scene3d/weather.js');
require('../js/scene3d/scenery.js');
require('../js/scene3d/environment.js');
(async()=>{
const T=await import('../vendor/three.module.js');
const m={THREE:T,scene:new T.Scene(),ground:new T.Group(),sun:new T.DirectionalLight(),hemi:new T.HemisphereLight(),rim:new T.DirectionalLight(),camera:new T.PerspectiveCamera(),quality:{effects:1,particles:1,reflections:true,propDensity:.4}};
m.scene.fog=new T.FogExp2(0x123456,.002);
for(const def of LD.CONFIG.tracks){
 m.bloom={};
 const track=LD.Scene3D.Track3D.buildSpline(def);
 m.trackGroup=LD.Scene3D.Track3D.buildMeshes(T,track);
 for(const preset of ['local','storm','clear']){
  settings['sim-weather'].value=preset;
  const env=LD.Scene3D.Environment.apply(m,track);
  for(let i=0;i<120;i++)env.update(.05,m.camera.position,{field:[]});
  assert(Number.isFinite(m.sun.intensity) && Number.isFinite(m.sun.position.y));
  assert.equal(m.ground.visible,def.id!=='aurora-coast');
  if(preset==='storm'){
    const road=m.trackGroup.getObjectByName('Asphalt').material;
    assert(road.roughness>=.5 && road.metalness<.05);
    assert(m.bloom.strength<.21);
    assert(m.trackGroup.getObjectByName('WetSheen').renderOrder<2);
    assert.equal(env.puddles.length,0);
  }
  const landmark=env.identity.props.city?'Glass offices 0':'Escarpments';
  assert(env.group.getObjectByName(landmark)?.count>0,landmark);
  assert(m.trackGroup.getObjectByName('Asphalt').material.map);
  for(const name of ['Roof plant','Glass offices 0','Escarpments','Pine boughs']){
    const obj=env.group.getObjectByName(name);
    if(!obj)continue;
    assert(obj.instanceMatrix.array.every(Number.isFinite),name);
    assert(obj.geometry.attributes.position.array.every(Number.isFinite),name);
    assert(obj.geometry.attributes.normal.array.every(Number.isFinite),name);
  }
  if(preset==='storm'){
    assert.equal(env.weather.kind,'rain');
    assert(env.weather.attr.version>0);
    assert(env.weather.pos.every(Number.isFinite));
    assert(track.grip<.9);
    const player={body:{position:new T.Vector3(0,.4,0),yaw:0},profile:{wheelbase:3,trackWidth:1.7},dyn:{speedMs:35}};
    const motion={player,field:[player]};
    for(let j=0;j<6;j++)env.update(1/60,m.camera.position,motion);
    assert.equal(env.sprayCount,14);
    const spray=env.group.getObjectByName('Tyre spray');
    assert(spray.geometry.attributes.position.array.every(Number.isFinite));
    player.dyn.speedMs=0;
    for(let j=0;j<40;j++)env.update(1/60,m.camera.position,motion);
    assert.equal(env.sprayCount,0);
  }else if(preset==='clear'){
    assert.equal(env.weather,null);
    assert.equal(track.grip,1);
  }else if(def.id==='red-mesa')assert.equal(env.weather.kind,'dust');
  else if(def.id==='glacier-pass')assert.equal(env.weather.kind,'snow');
 }
}
 console.log('18 circuit and weather combinations passed');
})().catch(err=>{console.error(err);process.exitCode=1;});
