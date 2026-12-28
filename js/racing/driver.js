/* Closed-loop trajectory controller. Positive yaw turns toward the spline normal. */
(function () {
  const clamp=(x,l,h)=>Math.max(l,Math.min(x,h));
  function drive(entity, field, track, dt, grip=1, tune) {
    const ai=entity.aiDef || {}, bike=entity.isBike;
    const [lead, gain, corner, decel] = tune || LD.DriverPolicy[bike?'bike':'car'];
    const pos=entity.body.position, speed=Math.max(0,entity.dyn.forwardSpeedMs);
    const n=track.findNearest(pos.x,pos.z,entity.lastIndex);
    entity.lastIndex=n.index;
    const step=track.length/track.count;
    const sample=d=>track.samples[(n.index+Math.round((d+n.along)/step)+track.count)%track.count];
    const skill=clamp(ai.skill || .9,.55,.98);
    const margin=entity.profile.category==='f1'||entity.profile.category==='motogp'?1:.84;
    const control=entity.driver || (entity.driver={lane:n.lat,throttle:0,brake:0,steer:0,pass:0});
    const look=12+speed*lead;
    const u=(look+n.along)/step, frac=u-Math.floor(u);
    const a=track.samples[(n.index+Math.floor(u))%track.count], b=track.samples[(n.index+Math.floor(u)+1)%track.count];
    const target={};
    for(const key of ['x','z','nx','nz','curvature'])target[key]=a[key]+frac*(b[key]-a[key]);
    let limit=entity.profile.theoreticalTopMs*skill;
    // Bound entry speed by lateral acceleration and remaining stopping distance.
    for(let d=0;d<65+speed*speed/10;d+=step) {
      const bend=Math.abs(sample(d).curvature)/(2*step);
      const v2=corner*margin*grip*skill/Math.max(.0001,bend);
      limit=Math.min(limit, Math.sqrt(v2+2*decel*margin*grip*Math.max(0,d-speed*.42)));
    }
    let lane=(ai.latBias || 0)*.52 - clamp(target.curvature*7,-1.6,1.6);
    const traffic=[];
    for(const other of field) {
      if(other===entity)continue;
      const p=other.body.position;
      if(Math.hypot(p.x-pos.x,p.z-pos.z)>65)continue;
      const q=track.findNearest(p.x,p.z,n.index);
      const gap=(q.s-n.s+track.length*1.5)%track.length-track.length*.5;
      traffic.push({gap,lat:q.lat,speed:other.dyn.forwardSpeedMs});
    }
    const ahead=traffic.filter(o=>o.gap>0 && Math.abs(o.lat-n.lat)<2.35).sort((a,b)=>a.gap-b.gap)[0];
    control.pass=Math.max(0,control.pass-dt);
    if (ahead && ahead.gap<8+speed*.78) {
      if(!control.pass && speed>ahead.speed-1) {
        const free=[-4.3,4.3].filter(x=>!traffic.some(o=>Math.abs(o.lat-x)<2.7 && o.gap>-10 && o.gap<22));
        if(free.length) {
          control.passLane=free.sort((a,b)=>Math.abs(b-ahead.lat)-Math.abs(a-ahead.lat))[0];
          control.pass=1.8+(ai.overtakeAggro||1)*.65;
        }
      }
      const safeGap=5+speed*(control.pass ? .22:.6);
      limit=Math.min(limit,Math.max(0,ahead.speed+(ahead.gap-safeGap)*1.2));
    }
    if(control.pass)lane=control.passLane;
    for(const o of traffic)if(Math.abs(o.gap)<5 && Math.abs(o.lat-lane)<2.7)
      lane=clamp(o.lat+(n.lat<o.lat?-2.9:2.9),-5,5);
    control.lane+=clamp(lane-control.lane,-dt*3.8,dt*3.8);
    const bearing=Math.atan2(target.x+target.nx*control.lane-pos.x,target.z+target.nz*control.lane-pos.z);
    const err=Math.atan2(Math.sin(bearing-entity.body.yaw),Math.cos(bearing-entity.body.yaw));
    const steer=bike ? Math.atan(2*speed*speed*Math.sin(err)/(9.81*look))*gain + err*.6 :
      err*gain*(1+speed*.018) - entity.body.yawRate*.13;
    if(Math.abs(n.lat)>track.roadHalfWidth)limit=Math.min(limit,14);
    if(Math.abs(err)>.85)limit=Math.min(limit,8);
    const error=limit-speed;
    const smooth=(prev,next,rate)=>prev+(next-prev)*(1-Math.exp(-dt*rate));
    control.steer=smooth(control.steer,clamp(steer,-1,1),10);
    control.throttle=smooth(control.throttle,clamp(error*.26+.16,0,1),6);
    control.brake=smooth(control.brake,clamp(-error*.22,0,1),10);
    return {steer:control.steer,throttle:control.brake>.06?0:control.throttle,
      brake:control.brake,absEnabled:true,tcEnabled:true,grip};
  }
  LD.Driver={drive};
})();
