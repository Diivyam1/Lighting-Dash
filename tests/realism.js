// Inspect generated pixel buffers, independent of a display and WebGL driver.
const assert=require('node:assert/strict');
require('../tools/train-drivers.js');
global.ImageData=class {constructor(data,width,height){Object.assign(this,{data,width,height});}};
global.document={createElement:()=>({
  getContext(){return {fillRect(){},createImageData:(w,h)=>new ImageData(new Uint8ClampedArray(w*h*4),w,h),
    putImageData:image=>{this.pixels=image.data;}};}
})};
require('../js/scene3d/pbr-textures.js');
(async()=>{
  require('../js/audio/audio-director.js');
  const {roadMix}=LD.AudioStream;
  const parked=roadMix(0,1,true,1,0,false);
  assert.equal(parked.road+parked.wind+parked.surface,0);
  const wet=roadMix(.7,1,false,.3,0,false);
  assert(wet.surface>roadMix(.7,0,false,.3,0,false).surface);
  assert(wet.wind>roadMix(.7,1,false,.3,0,true).wind);
  assert(wet.cutoff<roadMix(.7,1,false,.3,1,true).cutoff);
  console.log('Stationary, cabin, braking and wet tyre audio responses passed');
  const T=await import('../vendor/three.module.js');
  require('../js/scene3d/scene-manager.js');
  const m=new LD.Scene3D.SceneManager(null);
  const original=m.quality;
  m.sun=new T.DirectionalLight();
  let resizes=0;
  m.resize=()=>resizes++;
  m.reflection={enabled:true,updateInterval:2,setUpdateInterval(v){this.updateInterval=v;}};
  for(let i=0;i<300;i++)m.adaptQuality(i%15?16:120);
  assert.equal(resizes,0);
  for(let i=0;i<300;i++)m.adaptQuality(31);
  assert.equal(m.sun.shadow.mapSize.x,1024);
  assert.equal(m.reflection.updateInterval,3);
  assert.equal(resizes,1);
  assert.equal(original.resolutionScale,1);
  m.quality.autoOptimize=false;
  for(let i=0;i<240;i++)m.adaptQuality(50);
  assert.equal(resizes,1);
  console.log('Adaptation order, frame spike rejection and opt-out passed');
  require('../js/vehicles/garage-model.js');
  const fs=require('node:fs');
  const ids=new Set();
  for(const name of fs.readdirSync('assets/vehicles').filter(x=>x.endsWith('.glb'))){
    const bytes=fs.readFileSync('assets/vehicles/'+name);
    for(const def of JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12))).materials){
      const src=new T.MeshStandardMaterial({name:def.name});
      const m=LD.GarageModel.finishFor(T,src);
      assert.notEqual(m,src);assert.equal(m.name,def.name);
      assert(m.metalness<=1 && m.roughness>=0);
      if(def.name==='Enamel'||def.name==='Smoke')assert(m.clearcoat>.9);
      ids.add(def.name);
    }
  }
  console.log('Checked',ids.size,'surface types across fleet');
  const track=LD.Scene3D.Track3D.buildSpline(LD.CONFIG.tracks[0]);
  const group=LD.Scene3D.Track3D.buildMeshes(T,track);
  const {map,roughnessMap,normalMap}=group.getObjectByName('Asphalt').material;
  assert(normalMap && map.image.pixels);
  const tiles=map.repeat.y*track.samples.length/4;
  assert.equal(Math.round(tiles),Math.round(track.length/22));
  function mean(texture,u){
    const im=texture.image;
    let sum=0;
    for(let y=0;y<im.height;y++)sum+=im.pixels[4*(im.width*y+Math.round(u*im.width))];
    return sum/im.height;
  }
  const trackValue=mean(roughnessMap,.309);
  assert(mean(roughnessMap,.08)>trackValue+20);
  assert(mean(map,.08)>65 && mean(map,.08)<115);
  console.log('Asphalt',Math.round(tiles),'tiles, roughness on/off path',Math.round(trackValue),Math.round(mean(roughnessMap,.08)));
})().catch(e=>{console.error(e);process.exitCode=1;});
