/* Shared loader for the rotating studio and on-track cars. */
(function () {
  const cache = new Map();
  async function load(T, id, racing = false) {
    const vehicle = LD.Fleet.models.find(v => v.id === id);
    if (!vehicle) return LD.Scene3D.VehicleMeshes.build(T,LD.Sim.VEHICLES.get(id));
    const {GLTFLoader} = await import('../../vendor/addons/loaders/GLTFLoader.js');
    if (!cache.has(id)) {
      cache.set(id,new GLTFLoader().loadAsync(vehicle.asset.glb).catch(err => { cache.delete(id); throw err; }));
    }
    const source=(await cache.get(id)).scene;
    const model = source.clone(true);
    const shared = new Set();
    source.traverse(o=>{ if(o.isMesh) shared.add(o.geometry); });
    const root = new T.Group(), bodyGroup = new T.Group(), exterior = new T.Group();
    root.add(bodyGroup);
    bodyGroup.add(exterior);
    exterior.add(model);
    model.rotation.y = Math.PI/2; // Blender nose -X, simulator forward +Z
    const lights = {}, bodyPanels = {}, wheels = [];
    const bike = LD.Sim.VEHICLES.isBike(id);
    model.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = o.receiveShadow = true;
      if (o.material.name === 'Enamel') {
        const finish = new T.MeshPhysicalMaterial();
        T.MeshStandardMaterial.prototype.copy.call(finish,o.material);
        finish.defines = {STANDARD:'',PHYSICAL:''};
        finish.clearcoat=.95;
        finish.clearcoatRoughness=.115;
        finish.roughness=.31;
        finish.metalness=.47;
        o.material=finish;
      } else o.material = o.material.clone();
      const mat = o.material;
      mat.side = T.DoubleSide;
      if (mat.name === 'Enamel') {
        bodyPanels.front = o;
        // VisualDamage makes a private copy when a panel first deforms.
      }
      if (mat.name === 'Stop') lights.taillightL = o;
      if (mat.name === 'DRL') lights.headlightL = o;
    });
    const profile = LD.Sim.VEHICLES.get(id);
    for (const key of bike ? ['FrontR','RearR'] : ['FrontL','FrontR','RearL','RearR']) {
      const spin = model.getObjectByName(key);
      if (!spin) throw Error('Missing hub '+key);
      const pivot = new T.Group();
      pivot.position.copy(spin.position).applyQuaternion(model.quaternion);
      spin.position.set(0,0,0);
      spin.rotation.y = Math.PI/2;
      const axle = new T.Group();
      pivot.add(axle);
      axle.add(spin);
      exterior.add(pivot);
      const wheelWidth = bike ? (key === 'FrontR' ? 0.14 : 0.20) : 0.28;
      LD.Scene3D.VehicleMeshes.addWheelHardware(T, pivot, profile.wheelRadius, wheelWidth, axle);
      wheels.push({pivot,spin:axle,ride:pivot.position.y});
    }
    let contact;
    if (racing) {
      const p=LD.Sim.VEHICLES.get(id);
      const w=bike?1.3:p.trackWidth+1.6, h=p.length+1.7;
      const rgba=new Uint8Array(64*128*4);
      for (let i=0;i<64*128;i++) {
        const x=Math.abs((i%64+.5)/32-1),z=Math.abs(((i>>6)+.5)/64-1);
        const chassis=Math.exp(-6*(x**3+z**4));
        const tyre=Math.exp(-42*((x-(bike?0:p.trackWidth/w))**2+(z-p.wheelbase/h)**2));
        rgba[4*i+3]=Math.min(232,194*chassis+156*tyre);
      }
      const map=new T.DataTexture(rgba,64,128);
      map.magFilter=map.minFilter=T.LinearFilter;
      map.needsUpdate=true;
      const plane=new T.PlaneGeometry(w,h);
      plane.rotateX(-Math.PI/2);
      contact=new T.Mesh(plane,new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,
        polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-1}));
      contact.position.y=.054;
      contact.renderOrder=3;
      root.add(contact);
    }
    if (racing && bike) {
      const suit = new T.MeshStandardMaterial({color:0x151923,roughness:.54});
      const helmet = new T.MeshStandardMaterial({color:vehicle.preview.bodyColor,metalness:.32});
      const limb = (from,to,r,material=suit) => {
        const a=new T.Vector3(...from), b=new T.Vector3(...to), axis=b.clone().sub(a);
        const part=new T.Mesh(new T.CapsuleGeometry(r,axis.length(),4,10),material);
        part.position.copy(a.lerp(b,.5));
        part.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),axis.normalize());
        exterior.add(part);
      };
      limb([0,.89,-.21],[0,1.13,.16],.155);
      limb([0,1.23,.285],[0,1.24,.285],.149,helmet);
      limb([-.062,1.227,.398],[.062,1.227,.398],.049);
      for (const s of [-1,1]) {
        const elbow=[s*.29,.919,.131], knee=[s*.243,.565,.133];
        limb([s*.13,1.14,.15],elbow,.069);
        limb(elbow,[s*.287,.886,.39],.058);
        limb([s*.106,.872,-.212],knee,.097);
        limb(knee,[s*.205,.392,-.157],.073);
      }
    }
    function dispose(){
      const local=new Set();
      if(contact)local.add(contact.material.map);
      root.traverse(o=>{
        if(o.geometry && !shared.has(o.geometry)) local.add(o.geometry);
        if(o.material) for(const m of [o.material].flat()) {
          local.add(m);
          if(m.map?.isCanvasTexture && !m.userData._scuffApplied) local.add(m.map);
        }
      });
      for(const resource of local) resource.dispose();
    }
    return {root,contact,bodyGroup,exterior,lights,bodyPanels,wheels,originalPositions:new Map(),garage:true,dispose};
  }
  LD.GarageModel = {load};
})();
