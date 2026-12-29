// Append to an offline build for an interactive browser regression run.
window.addEventListener('load',()=>{
  const report=document.createElement('button');
  report.style.cssText='position:fixed;left:8px;top:32%;z-index:99999;background:#111;color:white;white-space:pre;font:14px monospace;padding:10px';
  document.body.append(report);
  report.textContent='Run Phase 4.1 checks';
  const log=t=>report.textContent+='\n'+t;
  const check=(v,m)=>{if(!v)throw Error(m)};
  window.addEventListener('error',e=>log(e.message+' '+e.lineno));
  const key=(code,down=true,repeat=false)=>window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code,key:code.slice(-1).toLowerCase(),repeat}));
  report.onclick=async()=>{
    report.disabled=true;
    const app=LD.simApp;
    const wait=async dt=>{
      const start=app.raceTime,deadline=performance.now()+18000;
      while(app.raceTime<start+dt){
        check(performance.now()<deadline,'frame timeout '+app.phase);
        await new Promise(requestAnimationFrame);
      }
    };
    try{
      for(const i of [0,10,20,30]){
        const vehicleId=LD.Fleet.models[i].id;
        log(vehicleId);
        check(await LD.SimBridge.launch({vehicleId,aiCount:1,modeId:'quick',circuitIndex:0}),'launch failed');
        const p=app.playerEntity,a=LD.getAudio();
        await wait(.45);
        check(!p.driver && p.dyn.speedMs<.05,'idle rollout');
        key('KeyD');key('KeyD',true,true);await wait(.12);
        check(p._lastControls.steer<0 && !p.driver && p.dyn.speedMs<.05,'D takeover');
        key('KeyD',false);await wait(.5);
        key('KeyW');await wait(2.4);
        check(p.dyn.speedMs>3 && !p.driver,'launch');
        const before=p.dyn.speedMs;
        check(a.ctx.state==='running' && a.running && a.graph.engine,'audio unavailable');
        check(Math.abs(a._drive.rpm-p.dyn.drivetrain.rpm)<1500,'rpm mismatch');
        check(a.opponents.size>0,'missing spatial audio');
        const analyser=a.ctx.createAnalyser();
        a.buses.engine.connect(analyser);
        await wait(.2);
        const data=new Float32Array(analyser.fftSize);
        analyser.getFloatTimeDomainData(data);
        a.buses.engine.disconnect(analyser);
        const peak=Math.max(...data.map(Math.abs));
        check(peak>0 && peak<1,'engine peak '+peak);
        key('KeyW',false);key('KeyA');await wait(.15);key('KeyA',false);
        check(p._lastControls.steer>0,'left');
        key('KeyS');await wait(.95);key('KeyS',false);
        check(p.dyn.speedMs<before && !p.driver,'braking');
        log('PASS '+a.profileId+' peak '+peak.toFixed(3));
        LD.SimBridge.exitToHome(app);
      }
      log('COMPLETE');
    }catch(e){log('FAIL '+e.message);LD.SimBridge.exitToHome(app);}
  };
});