/* node tools/offline.js out.html - self-contained file for a local browser. */
const fs=require('node:fs'),path=require('node:path').posix;
const read=f=>fs.readFileSync(f,'utf8');
const modules={};
function collect(file){
  if(file in modules)return;
  modules[file]='';
  modules[file]=read(file).replace(/(from\s+['"])(\.{1,2}\/[^'"]+)(['"])/g,(_,prefix,dep,q)=>{
    const key=path.join(path.dirname(file),dep);
    collect(key);
    return prefix+key+q;
  });
}
for(const name of ['three.module.js','rapier.mjs','addons/loaders/GLTFLoader.js'])collect('vendor/'+name);
for(const name of fs.readdirSync('vendor/addons/postprocessing'))collect('vendor/addons/postprocessing/'+name);
const files=Object.fromEntries(fs.readdirSync('assets/vehicles').filter(f=>f.endsWith('.glb')).map(f=>{
  const key='assets/vehicles/'+f;
  return [key,fs.readFileSync(key).toString('base64')];
}));
const script=src=>'<script>'+src.replace(/<\/script/gi,'<\\/script')+'\n</script>';
const bootstrap=script('const sources='+JSON.stringify(modules)+';\nconst glbs='+JSON.stringify(files)+';\n'+
  'const imports={}; for(const name in sources)imports[name]=URL.createObjectURL(new Blob([sources[name]],{type:"text/javascript"}));'+
  'imports.three=imports["vendor/three.module.js"];const map=document.createElement("script");map.type="importmap";map.textContent=JSON.stringify({imports});document.head.append(map);'+
  'const localModel=key=>URL.createObjectURL(new Blob([Uint8Array.from(atob(glbs[key]),ch=>ch.charCodeAt(0))],{type:"model/gltf-binary"}));');
const html=read('index.html')
  .replace(/<link rel="stylesheet" href="([^"]+)">/g,(_,f)=>'<style>'+read(f)+'</style>')
  .replace(/<script type="importmap">.*?<\/script>/,()=>bootstrap)
  .replace(/<script src="([^"]+)"><\/script>/g,(_,f)=>script(read(f)
    .replaceAll('../../vendor/','vendor/')
    .replace('loadAsync(vehicle.asset.glb)','loadAsync(localModel(vehicle.asset.glb))')
    .replace('fetch(status.glb','fetch(localModel(status.glb)')));
const graphics=process.argv.includes('--graphics-checks');
const checks=graphics||process.argv.includes('--checks');
const output=checks ? html.replace('</body>',()=>script(read(graphics?'tests/wet-grid.js':'tests/browser41.js'))+'</body>') : html;
const destination=process.argv.slice(2).find(arg=>!arg.startsWith('--'));
fs.writeFileSync(destination||(checks?'check41.html':'Lighting-Dash.html'),output);
