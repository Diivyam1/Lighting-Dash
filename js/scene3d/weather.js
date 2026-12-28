/* Time-of-day and storm lighting. All scene resources belong to the active environment. */
(function(){
  const $ = id=>document.getElementById(id);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  function settings() {
    const mgr=LD.simApp?.sceneMgr;
    if(!mgr?.ready || !mgr.trackData)return;
    mgr.environment=LD.Scene3D.Environment.apply(mgr,mgr.trackData);
    const id=mgr.environment.identity;
    LD.getAudio()?.setEnvironment?.({wetness:id.wetness,rain:id.rain,surface:id.rain?'wet':'asphalt'});
  }
  for(const key of ['weather','time','flashes']) {
    const el=$('sim-'+key);
    try {el.value=localStorage.getItem('lightingdash.'+key)||el.value;} catch {}
    el.onchange=()=>{
      try {localStorage.setItem('lightingdash.'+key,el.value);} catch {}
      settings();
    };
  }
  function configure(base){
    const id={...base}, weather=$('sim-weather').value;
    if(weather==='clear')Object.assign(id,{weather:'none',wetness:0,rain:0});
    if(weather==='rain'||weather==='storm')Object.assign(id,{weather:'rain',rain:1,wetness:.92});
    id.lightning=weather==='storm'||(weather==='local'&&id.id==='midnight-city');
    return id;
  }
  function build(mgr,env) {
    const T=mgr.THREE, id=env.identity, group=env.group;
    const mode=$('sim-time').value, effects=mgr.quality.effects>0;
    const horizon=new T.Color(), zenith=new T.Color();
    const sky=new T.Mesh(new T.SphereGeometry(1170,32,18),new T.ShaderMaterial({
      side:T.BackSide,depthWrite:false,
      uniforms:{topColor:{value:zenith},lowColor:{value:horizon}},
      vertexShader:'varying vec3 ray; void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`varying vec3 ray; uniform vec3 topColor,lowColor;
        void main(){
          vec3 d=normalize(ray);
          float f=pow(max(0.,d.y),.52);
          gl_FragColor=vec4(mix(lowColor,topColor,f),1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    }));
    sky.renderOrder=-1;
    group.add(sky);
    const head=new T.SpotLight(0xfff3db,0,78,.42,.65,1.45);
    group.add(head,head.target);
    const bolt=new T.Line(new T.BufferGeometry(),new T.LineBasicMaterial({color:0xecfaff,fog:false}));
    bolt.visible=false;
    group.add(bolt);
    let elapsed=0, strike=5,flash=0, cursor=0;
    const count=Math.ceil(210*mgr.quality.particles);
    const positions=new Float32Array(count*3).fill(-5000);
    const mist=new T.BufferGeometry();
    mist.setAttribute('position',new T.BufferAttribute(positions,3));
    const spray=new T.Points(mist,new T.PointsMaterial({size:.105,color:0xc4d8e7,transparent:true,opacity:.45,depthWrite:false}));
    spray.frustumCulled=false;
    spray.visible=effects && !!id.rain;
    group.add(spray);
    const phase={'neon-bay':.7,'midnight-city':.82,'sunset-ridge':.43,'aurora-coast':.04,'red-mesa':.3,'glacier-pass':.14}[id.id]??0;
    const night=new T.Color(id.skyTop), noon=new T.Color(0x307aca);
    const warm=new T.Color(id.skyBottom),cloud=new T.Color(0x7b93a8);
    env.trackData.grip=1-id.wetness*.2;
    return function(dt,c,motion) {
      sky.position.copy(c);
      elapsed+=dt;
      const solar=mode==='day'?1:mode==='night'?-1:Math.sin((elapsed/210+phase)*Math.PI*2);
      const day=Math.max(0,Math.min(1,.5+solar*1.3));
      const sunset=Math.pow(1-Math.abs(solar),5);
      const p=motion.player?.body;
      if(effects && id.lightning && !reduced.matches && $('sim-flashes').value==='on' && elapsed>strike){
        strike=elapsed+9+Math.random()*11;
        flash=1;
        const dir=mgr.camera.getWorldDirection(new T.Vector3());
        const start=c.clone().addScaledVector(dir,215);
        const points=Array.from({length:19},(_,i)=>new T.Vector3(
          start.x+Math.random()*11+i*.55,start.y+123-i*7,start.z+Math.random()*9-i*.38));
        bolt.geometry.dispose();bolt.geometry=new T.BufferGeometry().setFromPoints(points);
      }
      flash*=Math.exp(-dt*6.5);
      bolt.visible=flash>.23;
      zenith.copy(night).lerp(noon,day).lerp(cloud,id.rain*.34);
      horizon.set(id.skyMid).lerp(cloud,day).lerp(warm,sunset*.82).multiplyScalar(1+flash);
      mgr.scene.fog.color.copy(horizon);
      mgr.hemi.color.copy(horizon).lerp(cloud,.55);
      mgr.hemi.intensity=1.27+day*.72+flash*1.8;
      mgr.rim.intensity=1.28-day*.64;
      mgr.rim.color.set(0xb7dcff);
      mgr.sun.intensity=(1.32+day*1.85)*(1-id.rain*.34)+flash*3;
      mgr.sun.color.set(0xfff5de).lerp(warm,sunset*.32);
      mgr.scene.environmentIntensity=.83+day*.2;
      if(!p)return;
      const dx=Math.sin(p.yaw),dz=Math.cos(p.yaw), pos=p.position;
      head.intensity=(1-day)*105;
      head.position.set(pos.x+dx*2.6,pos.y+.43,pos.z+dz*2.6);
      head.target.position.set(pos.x+dx*24,pos.y-1,pos.z+dz*24);
      if(spray.visible) {
        for(let i=0;i<count;i++)positions[3*i+1]-=dt*1.8;
        for(const e of motion.field) {
          if(e.dyn.speedMs<6)continue;
          const {position:a,yaw}=e.body;
          if(Math.hypot(a.x-c.x,a.z-c.z)>95)continue;
          const x=Math.sin(yaw),z=Math.cos(yaw);
          for(let i=0;i<Math.ceil(150*dt);i++){
            const side=(Math.random()-.5)*(e.isBike ? .75:2.3),back=e.profile.length*.48+Math.random()*1.5;
            const k=(cursor++%count)*3;
            positions[k]=a.x-back*x+side*z;positions[k+1]=a.y+Math.random()*.8-.35;positions[k+2]=a.z-back*z-side*x;
          }
        }
        mist.attributes.position.needsUpdate=true;
      }
    };
  }
  LD.Weather={configure,build};
})();
