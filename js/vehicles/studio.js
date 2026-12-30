/* One WebGL turntable shared between the home screen and garage. */
(async function () {
  const $ = id => document.getElementById(id);
  const fleet = LD.Fleet, home = $('home'), mount = $('turntable');
  let yaw = -.78, pitch = .26, spinning = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  let shadow, handle, renderer, camera, scene, rig, T, activeId, drag, last = 0;
  function refresh() {
    const v = fleet.current;
    $('hero-name').textContent = v.name;
    $('hero-class').textContent = v.categoryLabel + '   /   ' + v.modelYear;
    $('hero-data').textContent = v.specs.powerHp + ' HP    /    ' + v.specs.topSpeedKmh + ' KM/H';
    $('hero-index').textContent = String(fleet.models.indexOf(v)+1).padStart(2,'0');
    $('rotate-btn').textContent = spinning ? 'Ⅱ   Pause spin' : '▶   Auto spin';
  }
  for (const [id,dir] of [['hero-prev',-1],['hero-next',1]]) {
    $(id).onclick = () => fleet.choose(fleet.models[(fleet.models.indexOf(fleet.current)+dir+40)%40].id);
  }
  $('rotate-btn').onclick = () => {spinning=!spinning;refresh();};
  refresh();
  window.addEventListener('vehiclechange',refresh);
  async function show(id) {
    if (id === activeId) return;
    activeId = id;
    if (handle) {
      rig.remove(handle.root);
      handle.dispose();
      handle = null;
    }
    try {
      const next = await LD.GarageModel.load(T,id);
      if (id !== activeId) {
        next.dispose();
        return;
      }
      handle = next;
      const bounds = new T.Box3().setFromObject(handle.root);
      const size = bounds.getSize(new T.Vector3());
      rig.scale.setScalar((LD.Sim.VEHICLES.isBike(id)?4.34:4.87) / Math.hypot(size.x,size.z));
      handle.root.position.y = -bounds.min.y;
      rig.add(handle.root);
      $('studio-status').textContent = '';
    } catch (e) {
      if (id !== activeId) return;
      $('studio-status').textContent = 'Preview unavailable';
      console.warn(e);
    }
  }
  try {
    T = await import('../../vendor/three.module.js');
    renderer = new T.WebGLRenderer({alpha:true,antialias:true,canvas:$('show-car')});
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));
    renderer.toneMapping=T.ACESFilmicToneMapping;
    renderer.toneMappingExposure=1.19;
    scene=new T.Scene();
    camera=new T.PerspectiveCamera(31,1,.05,60);
    rig=new T.Group();
    scene.add(rig,new T.HemisphereLight(0xecf4ff,0x8f92a1,1.3));
    // Softbox highlights on the clearcoat.
    const studio = new T.Scene();
    studio.background=new T.Color(0x232b3b);
    for (const [x,y,z,w,h,color,power] of [[-4,4,4,7,2,0xffffff,3],[4,2,-4,10,1,0xb6dcff,3.3],[0,5,0,3,5,0xffffff,2],[-4,1,-3,3,2,0xffad84,.72]]) {
      const lamp=new T.DirectionalLight(color,power);
      lamp.position.set(x,y,z);
      scene.add(lamp);
      const box=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:new T.Color(color).multiplyScalar(6)}));
      box.position.copy(lamp.position);
      box.lookAt(0,0,0);
      studio.add(box);
    }
    const pmrem = new T.PMREMGenerator(renderer);
    scene.environment=pmrem.fromScene(studio,.03).texture;
    pmrem.dispose();
    for(const box of studio.children){box.geometry.dispose();box.material.dispose();}
    // Directional brushed-metal variation on the turntable, generated once.
    const grain=new Uint8Array(256*256*4);
    for(let y=0;y<256;y++)for(let x=0;x<256;x++){
      const r=Math.hypot(x-127.5,y-127.5);
      const value=Math.round(192+18*Math.sin(r*2.1)+14*Math.cos(r*.61+x*.04));
      grain.set([value,value,value,255],4*(y*256+x));
    }
    const brushed=new T.DataTexture(grain,256,256);
    brushed.generateMipmaps=true;
    brushed.minFilter=T.LinearMipmapLinearFilter;
    brushed.magFilter=T.LinearFilter;
    brushed.needsUpdate=true;
    const floor=new T.Mesh(new T.CircleGeometry(3.4,128),new T.MeshStandardMaterial({color:0x333c48,metalness:.68,roughness:.54,roughnessMap:brushed}));
    floor.rotation.x=-Math.PI/2;
    floor.position.y=-.022;
    scene.add(floor);
    for(const radius of [3.22,3.39]) {
      const rim=new T.Mesh(new T.RingGeometry(radius-.014,radius,128),new T.MeshBasicMaterial({color:0xa6c4df,transparent:true,opacity:.48}));
      rim.rotation.x=-Math.PI/2;
      rim.position.y=-.018;
      scene.add(rim);
    }
    const c=document.createElement('canvas');c.width=c.height=128;
    const ctx=c.getContext('2d'),shade=ctx.createRadialGradient(64,64,0,64,64,64);
    shade.addColorStop(0,'#000');shade.addColorStop(.62,'#000e');shade.addColorStop(1,'#0000');
    ctx.fillStyle=shade;ctx.fillRect(0,0,128,128);
    shadow=new T.Mesh(new T.PlaneGeometry(3,6),new T.MeshBasicMaterial({map:new T.CanvasTexture(c),transparent:true,depthWrite:false}));
    shadow.rotation.x=-Math.PI/2;shadow.position.y=-.008;scene.add(shadow);
  } catch (e) {
    $('studio-status').textContent='3D preview requires WebGL · Classic mode available';
    console.warn(e);return;
  }
  mount.onpointerdown=e=>{mount.setPointerCapture(e.pointerId);drag=e.clientX;};
  mount.onpointermove=e=>{
    if(drag==null)return;
    const delta=(e.clientX-drag)*.011;
    if(LD.GarageView) $('garage-stage').dispatchEvent(new CustomEvent('spinmodel',{detail:delta}));
    else yaw+=delta;
    drag=e.clientX;
  };
  mount.onlostpointercapture=()=>{drag=null;};
  function frame(now) {
    requestAnimationFrame(frame);
    const garage = !$('catalogue').classList.contains('hidden');
    if (!garage && home.classList.contains('hidden') || document.hidden || now-last<24) return;
    const host=garage?$('garage-stage'):$('hero-stage');
    if (mount.parentElement!==host) host.append(mount);
    const v = garage && LD.GarageView;
    show(v ? v.id : fleet.current.id);
    if (!v && spinning && drag==null) yaw-=.25*Math.min(.05,(now-last)*.001);
    last=now;
    const w=mount.clientWidth,h=mount.clientHeight;
    if(!w||!h)return;
    if (mount.dataset.size!==w+'x'+h) {
      renderer.setSize(w,h,false);mount.dataset.size=w+'x'+h;
      camera.aspect=w/h;camera.updateProjectionMatrix();
    }
    const angle=v?v.yaw:yaw, elevation=v?Math.max(.09,v.pitch):pitch;
    const dist=Math.max(7.18,11.3/camera.aspect);
    camera.position.set(0,dist*Math.sin(elevation)+.68,dist*Math.cos(elevation));
    camera.lookAt(0,.68,0);
    rig.rotation.y=shadow.rotation.z=angle;
    renderer.render(scene,camera);
  }
  requestAnimationFrame(frame);
})();
