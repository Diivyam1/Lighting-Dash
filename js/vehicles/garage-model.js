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
    const model = (await cache.get(id)).scene.clone(true);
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
      o.material = o.material.clone();
      const mat = o.material;
      mat.side = T.DoubleSide;
      if (mat.name === 'Enamel') {
        bodyPanels.front = o;
        if (racing) o.geometry = o.geometry.clone();
      }
      if (mat.name === 'Stop') lights.taillightL = o;
      if (mat.name === 'DRL') lights.headlightL = o;
    });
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
      wheels.push({pivot,spin:axle,ride:pivot.position.y});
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
    return {root,bodyGroup,exterior,lights,bodyPanels,wheels,originalPositions:new Map(),garage:true};
  }
  LD.GarageModel = {load};
})();
