/* A single track-bound mesh. Its vertices follow the asphalt cross sections,
   including the repeated endpoint, so the arrows stay aligned over hills. */
(function () {
  'use strict';
  const modes = ['full','braking','off'];
  const plan = LD.PacePlan;
  function mount(mgr,track) {
    const T=mgr.THREE, nodes=plan.path(track), n=nodes.length;
    const tint=plan.colors[track.def.id] || '#48ffbd';
    document.documentElement.style.setProperty('--race-color',tint);
    const chip=document.getElementById('pace-chip');
    const positions=[],uv=[],indices=[];
    for (let i=0;i<=n;i++) {
      const p=nodes[i%n], sample=track.samples[i%n];
      for (const side of [-1,1]) {
        positions.push(p.x+sample.nx*side*.73,p.y+.044,p.z+sample.nz*side*.73);
        uv.push(side,i===n?track.length:p.s);
      }
      const a=2*i;
      if(i<n)indices.push(a,a+2,a+1,a+1,a+2,a+3);
    }
    const geo=new T.BufferGeometry();
    const limits=new T.BufferAttribute(new Float32Array(4*(n+1)),2);
    geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geo.setAttribute('limits',limits);
    geo.setIndex(indices);
    const u={tint:{value:new T.Color(tint)},lap:{value:track.length},cursor:{value:0},
      speed:{value:0},brakingOnly:{value:0},pitch:{value:track.length/Math.round(track.length/4.1)}};
    const mat=new T.ShaderMaterial({
      uniforms:u,transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
      polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
      vertexShader:`
        attribute vec2 limits;
        varying vec4 data;
        void main(){
          data=vec4(uv,limits);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader:`
        varying vec4 data;
        uniform vec3 tint;
        uniform float lap,cursor,speed,brakingOnly,pitch;
        void main(){
          float ahead=mod(data.y-cursor+lap+12.,lap)-12.;
          if(ahead < -8. || ahead > 215.) discard;
          float edge=abs(data.x);
          float fade=smoothstep(-8.,1.,ahead)*(1.-smoothstep(108.,212.,ahead));
          float corner=1.-smoothstep(-1.,-.6,data.w-data.z);
          float excess=speed-data.z;
          float lift=smoothstep(-6.,-4.,excess)*corner;
          float red=smoothstep(-1.4,0.,excess)*corner;
          red=max(red,smoothstep(.1,1.,excess));
          vec3 ink=mix(tint,vec3(1.,.49,.025),lift);
          ink=mix(ink,vec3(1.,.025,.012),red);
          float v=fract(data.y/pitch+edge*.246);
          float arrow=smoothstep(.12,.18,v)*(1.-smoothstep(.51,.58,v));
          // Dark backing keeps the chevrons readable on sunlit pavement.
          float backing=smoothstep(.045,.115,v)*(1.-smoothstep(.59,.67,v));
          ink=mix(vec3(.012,.021,.032),ink,max(1.-backing,arrow)*(1.-smoothstep(.74,.89,edge)));
          float alpha=(.29+.69*backing)*(1.-smoothstep(.89,1.,edge));
          gl_FragColor=vec4(ink,alpha*fade*mix(1.,max(red,lift),brakingOnly));
          #include <colorspace_fragment>
        }`
    });
    const mesh=new T.Mesh(geo,mat);
    mesh.name='Apex guide';
    mesh.renderOrder=2;
    mgr.trackGroup.add(mesh);
    let profile, grip, envelope;
    return function update(app) {
      const player=app.playerEntity, settings=app.controls.settings;
      const mode=settings.lineMode;
      mesh.visible=mode!=='off' && app.phase!=='finished';
      if(!mesh.visible){chip.hidden=true;return;}
      if(profile!==player.profile || grip!==track.grip) {
        profile=player.profile;grip=track.grip;
        envelope=plan.speeds(nodes,profile,grip);
        for(let i=0;i<=n;i++){
          const a=envelope.targets[i%n],b=envelope.targets[(i+3)%n];
          limits.setXY(i*2,a,b);limits.setXY(i*2+1,a,b);
        }
        limits.needsUpdate=true;
      }
      const s=player.progress.s, speed=player.dyn.speedMs;
      u.cursor.value=s;u.speed.value=speed;
      u.brakingOnly.value=mode==='braking'?1:0;
      const i=Math.round(s*n/track.length)%n;
      const cue=plan.cue(envelope,i,speed);
      chip.hidden=app.phase!=='racing' || (!cue && mode==='braking');
      const mph=settings.unit==='mph';
      const target=Math.round(envelope.targets[i]*(mph?2.23694:3.6));
      const input=player._lastControls;
      const steer=Math.round(-(input?.steer||0)*100);
      const readout=input && !app.spectatorTarget ?
        '   /   '+(steer<0?'L':steer>0?'R':'C')+' '+Math.abs(steer)+'%  BRK '+Math.round(input.brake*100)+'%' : '';
      const text=['LINE','LIFT','BRAKE'][cue]+'   /   '+target+(mph?' MPH':' KM/H')+readout;
      if(chip.textContent!==text) {
        chip.textContent=text;
        chip.style.color=[tint,'#ffc35b','#ff8075'][cue];
      }
    };
  }
  LD.RacingLine={mount,modes};
})();
