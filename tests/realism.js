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
  const T=await import('../vendor/three.module.js');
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
