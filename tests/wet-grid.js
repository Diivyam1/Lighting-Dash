window.addEventListener('load',()=>{
  const check=(ok,msg)=>{if(!ok)throw Error(msg);};
  const b=document.createElement('button');document.body.append(b);b.style.cssText='position:fixed;z-index:99999;left:10px;top:28%;background:#112;color:white;white-space:pre;font:15px monospace;padding:10px';b.textContent='Run wet grid';
  const log=s=>b.textContent+='\n'+s;
  window.addEventListener('error',e=>log(e.message));
  b.onclick=async()=>{
    b.disabled=true;
    try{
      let a=LD.simApp,g=LD.Scene3D.GraphicsSettings;
      document.getElementById('sim-weather').value='rain';
      for(const preset of ['medium','low','high','ultra']){
        g.set({preset,autoOptimize:false,resolutionScale:preset==='high'?.9:preset==='low'?.8:1});
        await LD.SimBridge.launch({vehicleId:LD.Fleet.models[0].id,aiCount:1,circuitIndex:0,modeId:'quick'});
        const m=a.sceneMgr,r=m.renderer;
        m.applyGraphics(g.get());
        r.debug.onShaderError=()=>{throw Error('Shader compilation failed')};
        let t;
        for(let i=0;i<=75;i++){
          await new Promise(requestAnimationFrame);
          if(i===15)t=performance.now();
        }
        log('GRID '+m.quality.id+' '+r.domElement.width+'x'+r.domElement.height+' '+(60000/(performance.now()-t)).toFixed(2)+' fps '+m.getPerfStats().drawCalls+' calls '+r.info.memory.textures+' tex '+r.getContext().getError());
        if(preset==='ultra'){
          const f=m.featureReport(), o=m.reflection.overlay;
          check(f.pbr.asphalt&&f.volumetric.enabled&&o.visible&&o.material.uniforms.uWetness.value>0&&m.bloom.strength>0&&f.colorGrade.enabled&&f.detail.instances&&m.ssao,'Combined effects');
          log('COMBINED '+JSON.stringify([f.pbr.asphalt,f.volumetric.enabled,o.visible,o.material.uniforms.uWetness.value,m.bloom.strength,f.colorGrade.enabled,f.detail.instances,!!m.ssao]));
          const wait=async()=>{for(let i=0;i<12;i++)await new Promise(requestAnimationFrame);};
          for(const [k,v] of Object.entries({reflections:false,shadows:false,bloom:0,volumetric:false,grade:0,effects:false})){
            m.applyGraphics({preset:'ultra',[k]:v,autoOptimize:false});await wait();
            check(!m.quality[k] && !r.getContext().getError(), k);
            log('TOGGLE '+k+' '+[m.quality[k],r.getContext().getError(),r.info.memory.textures]);
          }
          m.applyGraphics({preset:'high',autoOptimize:false});await wait();
          const e=a.playerEntity,pos=e.body.position;
          a.effects.emitTyreSmoke(pos.x,pos.y,pos.z,0,1);
          const smoke=a.effects.smoke.find(p=>p.active&&Math.hypot(p.x-pos.x,p.z-pos.z)<1);
          check(smoke,'Smoke position');
          a.effects.emitImpact({point:pos,severity:'high',closingSpeed:25});
          check(a.effects.getStats().sparks>0&&a.effects.getStats().debris>0,'Collision particles');
          log('PUFF '+!!smoke);
          for(let i=0;i<3;i++){
            m.applyGraphics({preset:'medium',autoOptimize:false});await wait();
            log('CYCLE '+[r.info.memory.geometries,r.info.memory.textures,r.getContext().getError()]);
          }
        }

        LD.SimBridge.exitToHome(a);
      }
      log('FINISHED')
    }catch(e){log('FAIL '+e.message);LD.SimBridge.exitToHome(LD.simApp)}
  };
});
