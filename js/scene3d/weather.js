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
    try {el.value=(LD.PlayerStorage || localStorage).getItem('lightingdash.'+key)||el.value;} catch {}
    el.onchange=()=>{
      try {(LD.PlayerStorage || localStorage).setItem('lightingdash.'+key,el.value);} catch {}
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
    const sunRay = new T.Vector3();
    const sky=new T.Mesh(new T.SphereGeometry(1170,32,18),new T.ShaderMaterial({
      side:T.BackSide,depthWrite:false,
      uniforms:{topColor:{value:zenith},lowColor:{value:horizon},sunRay:{value:sunRay},
        terrain:{value:id.props.city?0:id.props.ice?1:id.props.ocean?.29:id.props.scrub?.58:.84},
        wind:{value:0},daylight:{value:1},visibility:{value:1-id.rain*.87}},
      vertexShader:'varying vec3 ray; void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`varying vec3 ray; uniform vec3 topColor,lowColor,sunRay;
        uniform float daylight,visibility,wind,terrain;
        float hash2(vec2 p) {
          vec3 q=fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
          q+=dot(q,q.yzx+19.19);
          return fract((q.x+q.y)*q.z);
        }
        float noise2(vec2 p) {
          vec2 i=floor(p), f=fract(p);
          f=f*f*(3.-2.*f);
          return mix(mix(hash2(i),hash2(i+vec2(1,0)),f.x),
            mix(hash2(i+vec2(0,1)),hash2(i+1.),f.x),f.y);
        }
        float layers(vec2 p) {
          float value=0.,amp=.53;
          for(int i=0;i<4;i++){
            value+=amp*noise2(p);
            p=mat2(1.62,1.24,-1.24,1.62)*p+5.4;
            amp*=.51;
          }
          return value;
        }
        void main(){
          vec3 d=normalize(ray);
          float f=pow(max(0.,d.y),.52);
          vec3 color=mix(lowColor,topColor,f);
          float spot=max(0.,dot(d,sunRay));
          vec3 tint=mix(vec3(.54,.7,1.),vec3(1.,.81,.54),daylight);
          color+=tint*visibility*(.22+.78*daylight)*
            (pow(spot,25.)*.32+pow(spot,390.)*1.2+smoothstep(.99976,.99982,spot)*3.);
          vec3 cell=floor(d*260.);
          float seed=fract(sin(dot(cell,vec3(12.76,27.51,18.2)))*4387.91);
          float size=.12+.24*seed*seed;
          float star=1.-smoothstep(.025,size,length(fract(d*260.)-.5));
          color+=vec3(.9,.92,1.)*max(0.,seed-.983)*80.*star*(1.-daylight)*visibility*f;
          if(d.y>.008) {
            vec2 point=d.xz*2.5/(.075+d.y)+vec2(wind,-wind*.32);
            float density=layers(point);
            float cover=smoothstep(.37+.18*visibility,.76,density+.12*(1.-visibility))
              *smoothstep(.008,.14,d.y);
            float lining=smoothstep(.76,.995,spot)*(1.-cover);
            vec3 grey=mix(lowColor,vec3(.40,.51,.64),daylight*.75);
            vec3 lit=mix(grey*.52,vec3(.88,.91,.97),daylight*visibility);
            float silver=pow(spot,12.)*4.*cover*(1.-cover);
            vec3 clouds=mix(lit,grey*.48,smoothstep(.46,.90,density));
            clouds+=tint*silver*.37*visibility;
            clouds*=mix(.73,1.,smoothstep(.01,.36,d.y));
            color=mix(color,clouds+tint*lining*(.45+daylight),cover*.96);
          }
          // Distant atmospheric layers are locked to the horizon in world space.
          if(d.y<.38 && terrain>0.){
            vec2 bearing=normalize(d.xz+.0001);
            for(int k=0;k<2;k++){
              float depth=float(k);
              vec2 uvR=bearing*(6.+depth*3.)+18.*depth;
              float ridge=layers(uvR);
              float h=(.07+ridge*.33-depth*.082)*terrain;
              vec3 rock=mix(lowColor,topColor,.28)*(.86-.34*depth);
              float ridgeLight=.5+.5*dot(bearing,sunRay.xz);
              rock*=vec3(.86,.95,1.)+vec3(.34,.22,.13)*ridgeLight;
              float snow=smoothstep(.225,.28,h)*smoothstep(.9,1.,terrain);
              vec3 face=mix(rock,mix(vec3(.32,.48,.69),vec3(.94,.91,.84),ridgeLight)*(.19+.76*daylight),snow);
              face*=.88+.27*noise2(uvR*9.);
              color=mix(color,face,(1.-smoothstep(h-.004,h,d.y))*smoothstep(-.09,.065,d.y));
            }
          }
          gl_FragColor=vec4(color,1.);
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
    const velocity=new Float32Array(count*3),life=new Float32Array(count);
    const emission=new WeakMap();
    const mist=new T.BufferGeometry();
    mist.setAttribute('position',new T.BufferAttribute(positions,3));
    const rgba=new Uint8Array(32*32*4).fill(255);
    for(let i=0;i<1024;i++){
      const r=Math.hypot(i%32-15.5,Math.floor(i/32)-15.5)/16;
      rgba[i*4+3]=Math.round(255*Math.max(0,1-r*r)**3);
    }
    const soft=new T.DataTexture(rgba,32,32);
    soft.needsUpdate=true;
    const spray=new T.Points(mist,new T.PointsMaterial({size:.48,map:soft,color:0xc4d8e7,transparent:true,opacity:.22,depthWrite:false}));
    spray.name='Tyre spray';
    spray.frustumCulled=false;
    spray.visible=effects && !!id.rain;
    group.add(spray);
    const phase={'neon-bay':.7,'midnight-city':.82,'sunset-ridge':.43,'aurora-coast':.04,'red-mesa':.3,'glacier-pass':.14}[id.id]??0;
    const night=new T.Color(id.skyTop), noon=new T.Color(0x307aca);
    const nightKey=new T.Color(0xadc9fa);
    const warm=new T.Color(0xffac73),cloud=new T.Color(0x94adc8);
    const twilight=new T.Color(0x162844).lerp(new T.Color(id.skyMid),.24);
    const mistColor=new T.Color(0xbed4e6);
    env.trackData.grip=1-id.wetness*.2;
    return function(dt,c,motion) {
      sky.position.copy(c);
      elapsed+=dt;
      sky.material.uniforms.wind.value=reduced.matches?0:elapsed*(.008+id.rain*.014);
      const solar=mode==='day'?1:mode==='night'?-1:Math.sin((elapsed/210+phase)*Math.PI*2);
      const day=Math.max(0,Math.min(1,.5+solar*1.3));
      const angle=mode==='cycle'?(elapsed/210+phase)*Math.PI*2:mode==='night'?4.22:1.09;
      // Keep a usable shadow direction after sunset, with a lower key on the ridge.
      const elevation=mode==='day'&&id.id==='sunset-ridge'?.31:.105+.74*Math.abs(Math.sin(angle));
      sunRay.set(Math.cos(angle),elevation,.4).normalize();
      sky.material.uniforms.daylight.value=day;
      mgr.sun.position.copy(c).addScaledVector(sunRay,220);
      mgr.sun.target.position.copy(c);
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
      horizon.copy(twilight).lerp(mistColor,day).lerp(cloud,id.rain*day*.72).lerp(warm,sunset*.82).multiplyScalar(1+flash);
      mgr.scene.fog.color.copy(horizon);
      mgr.hemi.color.copy(horizon).lerp(cloud,.55);
      const overcast=id.rain*(.6+.4*day);
      mgr.hemi.intensity=1.24+day*.67+overcast*.37+flash*1.8;
      mgr.hemi.groundColor.set(id.props.ice?0x8da4bb:id.props.scrub?0x855643:0x393948);
      if(mgr.scene.fog)mgr.scene.fog.density=(.00165+.00145*overcast+.0006*sunset)
        *(id.fogDensityMul||1)*(mgr.quality.fogDensityMul||1);
      env.daylight=day;
      if (mgr.bloom) {
        mgr.bloom.threshold=1.06+day*.47+id.wetness*.32;
        const userBloom=mgr.bloomUser!=null?mgr.bloomUser:.8;
        mgr.bloom.strength=userBloom*(.42-day*.16)*(1-.44*id.wetness);
      }
      mgr.rim.intensity=1.28-day*.64;
      mgr.rim.color.set(0xb7dcff);
      mgr.sun.intensity=(1.32+day*1.85)*(1-id.rain*.62)+flash*3;
      mgr.sun.color.set(0xfff5de).lerp(warm,Math.max(sunset*.55,day*(1-sunRay.y)*.36))
        .lerp(cloud,overcast*.46).lerp(nightKey,(1-day)*.78);
      mgr.scene.environmentIntensity=.83+day*.2;
      if(!p)return;
      const dx=Math.sin(p.yaw),dz=Math.cos(p.yaw), pos=p.position;
      head.intensity=(1-day)*105;
      head.position.set(pos.x+dx*2.6,pos.y+.43,pos.z+dz*2.6);
      head.target.position.set(pos.x+dx*24,pos.y-1,pos.z+dz*24);
      if(spray.visible) {
        // Integrate an existing pool. Fractional emission keeps density independent of FPS.
        const drag=Math.exp(-4.8*dt);
        for(let i=0;i<count;i++){
          if(life[i]<=0)continue;
          const k=i*3;
          life[i]-=dt;
          if(life[i]<=0){positions[k+1]=-5000;continue;}
          positions[k]+=velocity[k]*dt;positions[k+1]+=velocity[k+1]*dt;positions[k+2]+=velocity[k+2]*dt;
          velocity[k]*=drag;velocity[k+1]-=dt*7;velocity[k+2]*=drag;
        }
        for(const e of motion.field){
          const speed=e.dyn.speedMs;
          if(speed<6)continue;
          const {position:a,yaw}=e.body;
          if(Math.hypot(a.x-c.x,a.z-c.z)>95)continue;
          const x=Math.sin(yaw),z=Math.cos(yaw);
          const pending=(emission.get(e)||0)+dt*Math.min(195,(speed-5)*4.8)*(e.isBike?.56:1);
          const n=Math.floor(pending);
          emission.set(e,pending-n);
          for(let i=0;i<n;i++){
            const slot=cursor++%count,k=slot*3;
            const sign=slot%2?1:-1;
            const side=sign*(e.isBike?.05:(e.profile.trackWidth||1.6)*.5);
            const back=e.profile.wheelbase*.5+Math.random()*.37;
            const outward=sign*(.7+Math.random()*1.7),trail=Math.min(8,speed*.16);
            positions[k]=a.x-back*x+side*z;positions[k+1]=a.y-(e.rideOffset||.35)+.11;positions[k+2]=a.z-back*z-side*x;
            velocity[k]=outward*z-trail*x;velocity[k+1]=.8+Math.random()*2;velocity[k+2]=-outward*x-trail*z;
            life[slot]=.26+Math.random()*.25;
          }
        }
        env.sprayCount=0;
        for(let i=0;i<count;i++)if(life[i]>0)env.sprayCount++;
        mist.attributes.position.needsUpdate=true;
      }
    };
  }
  LD.Weather={configure,build};
})();
