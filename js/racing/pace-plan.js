/* Closed-lap racing path and braking envelope. Distances in m and speeds in m/s. */
(function () {
  'use strict';
  const colors = {
    'neon-bay':'#21eaff', 'aurora-coast':'#49ffab', 'sunset-ridge':'#d5ff45',
    'midnight-city':'#d3a1ff','red-mesa':'#63bbff','glacier-pass':'#ff77d7'
  };
  function smooth(values,radius) {
    const n = values.length;
    return values.map((_,i)=>{
      let total = 0;
      for (let j=-radius;j<=radius;j++) total += values[(n+i+j)%n]*(radius+1-Math.abs(j));
      return total / ((radius+1)**2);
    });
  }
  function path(track) {
    const pts=track.samples, n=pts.length;
    const curvature=pts.map(p=>p.curvature);
    const local=smooth(curvature,3), broad=smooth(curvature,17);
    const room=track.roadHalfWidth - 2.35;
    // N points outside a positive turn. Cross from the outside on approach,
    // clip the inside near the peak curvature, then open up on exit.
    const offsets=smooth(local.map((k,i)=>room*Math.tanh(19*(1.37*broad[i]-2*k))),4);
    const nodes=pts.map((p,i)=>({
      x:p.x+p.nx*offsets[i],y:p.y,z:p.z+p.nz*offsets[i],offset:offsets[i],s:p.s
    }));
    const bends=nodes.map((p,i)=>{
      const a=nodes[(i+n-1)%n],b=nodes[(i+1)%n];
      const x=p.x-a.x,z=p.z-a.z,u=b.x-p.x,v=b.z-p.z;
      p.ds=Math.hypot(u,v,p.y-b.y);
      return Math.abs(Math.atan2(x*v-z*u,x*u+z*v))/p.ds;
    });
    smooth(bends,1).forEach((k,i)=>nodes[i].bend=k);
    return nodes;
  }
  function speeds(nodes,profile,grip=1) {
    const mass=profile.totalMass || profile.mass, n=nodes.length;
    const mu=profile.tire.peakMu*grip;
    const brake=Math.min(mu*8.3,profile.brakes.maxForce/mass*.72)*.87;
    const aero=profile.aero;
    const lift=.5*1.225*(aero.clAFront+aero.clARear)/mass;
    const top=profile.maxSpeedKmh/3.6;
    const limits=nodes.map(p=>{
      // a = v^2 / r. Allow a fraction of aerodynamic load for a safety margin.
      const lat=profile.bike ? Math.min(mu*7.6,9.81*Math.tan(profile.bike.maxLeanDeg*Math.PI/180)*.76) : mu*8;
      return Math.min(top,Math.sqrt(lat/Math.max(.0001,p.bend-lift*mu*.43)));
    });
    const targets=limits.slice();
    // Two reverse sweeps propagate braking through the start/finish seam.
    for(let j=n*2-1;j>=0;j--) {
      const i=j%n, next=targets[(i+1)%n];
      targets[i]=Math.min(targets[i],Math.sqrt(next*next+2*brake*nodes[i].ds));
    }
    return {limits,targets,brake};
  }
  function cue(plan,i,speed) {
    const safe=plan.targets[i], future=plan.targets[(i+3)%plan.targets.length];
    const slowing=future<safe-.8;
    if(speed>safe+1 || (slowing && speed>safe-1.4))return 2;
    if((slowing && speed>safe-6) || (future<safe+1 && speed>safe-1.5))return 1;
    return 0;
  }
  LD.PacePlan={colors,path,speeds,cue};
})();
