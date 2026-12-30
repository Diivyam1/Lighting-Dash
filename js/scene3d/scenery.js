/* Circuit scenery is seeded per map and instanced per material. */
(function(){
  'use strict';
  function scenery(T,env,rnd,density,shadows) {
    const {group,trackData,identity:id}=env;
    const {samples,barrierHalfWidth:edge}=trackData;
    const dummy=new T.Object3D(), batches=new Map();
    function batch(name,geometry,material,casts=false) {
      const entries=[];
      batches.set(name,{geometry,material,entries,casts});
      return (x,y,z,w,h,d,yaw,color=0xffffff)=>{
        dummy.position.set(x,y,z);
        dummy.rotation.set(0,yaw,0);
        dummy.scale.set(w,h,d);
        dummy.updateMatrix();
        entries.push([dummy.matrix.clone(),color]);
      };
    }
    function point(p,off,clearance=0) {
      const x=p.x+p.nx*off,z=p.z+p.nz*off;
      // Reject placements that would obstruct another section of a hairpin.
      const near=trackData.findNearest(x,z);
      if(Math.abs(near.lat)<edge+clearance)return null;
      return {x,z,y:p.y};
    }
    // Displace identical vertices identically so neighbouring faces share their seams.
    function weathered(geo,pine){
      const pos=geo.attributes.position;
      for(let i=0;i<pos.count;i++){
        const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
        const cut=Math.sin(x*17+z*13+y*9)*.064+Math.cos(z*11-x*7)*.048;
        const r=pine?1+cut*1.6:1+cut;
        pos.setXYZ(i,x*r+y*(pine?.082:.127),pine?y+cut*(.5-y):y*.92+Math.sin(y*29)*.02+cut*.28,z*r);
      }
      geo.computeVertexNormals();
      return geo;
    }
    if(id.props.city){
      const trim=batch('Roof plant',new T.BoxGeometry(),new T.MeshStandardMaterial({color:0x293644,metalness:.55,roughness:.5}));
      const lamps=batch('Skyline lights',new T.BoxGeometry(),new T.MeshBasicMaterial({color:0xffffff}));
      const facades=[];
      env.windows=[];
      for(let variant=0;variant<4;variant++){
        const w=128,h=256,data=new Uint8Array(w*h*4);
        for(let y=0;y<h;y+=16){
          const floor=rnd(),lit=rnd()>.3;
          for(let x=0;x<w;x+=16){
            const open=lit && rnd()>.64;
            const base=open?(rnd()>.5?[254,207,143]:[191,223,255]):[28,46,65];
            const shade=.48+floor*.25+rnd()*.27;
            const blind=rnd()>.5?11:7;
            for(let j=0;j<16;j++)for(let i=0;i<16;i++){
              const frame=i<2||j<3||j===14;
              const k=((y+j)*w+x+i)*4;
              // A recessed sill, a ceiling strip and occasional partitions break the lit grid.
              const divider=(x+y+variant*16)%48===0&&i===11;
              const sill=j===3?.36:j===4?.74:1;
              const interior=open&&j<7&&((x+y)%64===0&&i<6||divider);
              const f=shade*sill*(j>blind?.56:1)*(i===8?.48:1)*(interior?.18:1)*(j===12&&open?1.15:1);
              for(let c=0;c<3;c++)data[k+c]=frame?13+c*3:base[c]*f;
              data[k+3]=255;
            }
          }
        }
        const map=new T.DataTexture(data,w,h);
        map.colorSpace=T.SRGBColorSpace;
        map.generateMipmaps=true;
        map.minFilter=T.LinearMipmapLinearFilter;
        map.magFilter=T.LinearFilter;
        map.needsUpdate=true;
        const mat=new T.MeshStandardMaterial({map,roughness:.32,metalness:.58,emissiveMap:map,emissive:0xffffff});
        env.windows.push(mat);
        facades.push(batch('Glass offices '+variant,new T.BoxGeometry(),mat,true));
      }
      const city=id.id==='midnight-city';
      for(let i=2;i<samples.length;i+=Math.max(2,Math.round(3.7/density))){
        const p=samples[i],yaw=Math.atan2(p.tx,p.tz);
        for(const s of [-1,1])for(let row=0;row<3;row++){
          if(rnd()<(row===0?.36:.23))continue;
          const w=11+rnd()*9+row*3,d=11+rnd()*9;
          const loc=point(p,s*(edge+13+row*36+rnd()*(7+row*11)),w*.69);
          if(!loc)continue;
          const {x,y,z}=loc;
          const h=14+rnd()*(city?37:27)+row*rnd()*42;
          const top=y+h;
          if(row===0){
            // Podium trim and vertical facade seams reuse the rooftop equipment batch.
            const angleX=Math.cos(yaw),angleZ=-Math.sin(yaw);
            const offset=-s*(w*.5+.04);
            for(const fraction of [.18,.52,.84]){
              trim(x+angleX*offset,y+fraction*h,z+angleZ*offset,.26,.22,d+.18,yaw,0x9baebd);
            }
            trim(x,y+3.65,z,w+.66,.32,d+.74,yaw,0xc3cdd4);
            for(const dz of [-.32,.32]){
              trim(x+angleX*offset+Math.sin(yaw)*d*dz,y+h*.5,z+angleZ*offset+Math.cos(yaw)*d*dz,.31,h,.24,yaw);
            }
          }
          const levels=Math.ceil((top+2)/43);
          for(let level=0;level<levels;level++){
            const dy=(top+2)/levels;
            facades[Math.floor(rnd()*facades.length)](x,-2+(level+.5)*dy,z,w,dy,d,yaw);
          }
          trim(x,top+.68,z,w*.88,1.36,d*.9,yaw);
          trim(x,top+1.93,z,w*.52,1.5,d*.45,yaw);
          if(rnd()>.54) {
            const mast=4+rnd()*9;
            trim(x,top+mast*.5,z,.26,mast,.26,0);
            lamps(x,top+mast,z,.4,.5,.4,0,0xff3d30);
          }
          if (rnd()>.47)lamps(x,top-.54,z,w+.1,.27,d+.1,yaw,
            city?0x85d5ff:(rnd()>.57?0xff588c:0x55f0e0));
        }
      }
    } else {
      const ice=id.props.ice,mesa=id.props.scrub;
      const stone=batch('Escarpments',weathered(new T.DodecahedronGeometry(.5,1),false),
        new T.MeshStandardMaterial({flatShading:true,roughness:.94}),true);
      for(let i=0;i<samples.length;i+=Math.max(3,Math.round(4/density))) {
        const p=samples[i];
        for(const side of [-1,1]){
          if(id.props.ocean && side<0 || rnd()>.72)continue;
          const q=point(p,side*(edge+50+rnd()*72),31);
          if(!q)continue;
          const width=24+rnd()*39,h=(mesa?28:12)+rnd()*(ice?94:52);
          const base=mesa?0x994730:ice?0x526477:0x504940;
          const yaw=rnd()*6;
          stone(q.x,q.y-10,q.z,width,h+20,width*.8,yaw,base);
          if(ice || mesa)stone(q.x,q.y+h*.36,q.z,width*.8,h*.33,width*.63,yaw,ice?0xc2d5e5:0xae7152);
        }
      }
      if (id.props.trees){
        const trunk=batch('Pine trunks',new T.CylinderGeometry(.34,.55,1,6),new T.MeshStandardMaterial({color:0x513d30}));
        const pine=batch('Pine boughs',weathered(new T.ConeGeometry(1,1,9,2, true),true),new T.MeshStandardMaterial({flatShading:true}),true);
        for(let i=0;i<samples.length;i++){
          const p=samples[i];
          for(let j=0;j<Math.ceil(4*density);j++){
            const q=point(p,(rnd()>.5?1:-1)*(edge+4+rnd()*26),2.7);
            if(!q || rnd()<.25)continue;
            const h=4+rnd()*9;
            trunk(q.x,q.y+h*.19,q.z,h*.045,h*.51,h*.045,0);
            const tint=ice?0x274746:rnd()>.5?0x26452d:0x415529;
            for(let l=0;l<3;l++){
              const r=h*(.206-l*.041);
              pine(q.x,q.y+h*(.4+.19*l),q.z,r,h*.46,r,rnd()*6,ice&&l===2?0xabbdcc:tint);
            }
          }
        }
      }
    }
    for(const [name,{geometry,material,entries,casts}] of batches) {
      if(!entries.length){geometry.dispose();material.dispose();continue;}
      const mesh=new T.InstancedMesh(geometry,material,entries.length);
      mesh.name=name;
      mesh.castShadow=casts && shadows && density>.6;
      mesh.receiveShadow=!!shadows;
      const tint=new T.Color();
      entries.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,tint.set(color));});
      group.add(mesh);
    }
  }
  LD.Scene3D.scenery=scenery;
})();
