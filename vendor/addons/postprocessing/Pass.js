// Lighting Dash implements the shared surface used by the bundled render passes.
import { Mesh, PlaneGeometry, OrthographicCamera } from 'three';

export class Pass {
  constructor(){
    this.isPass = this.enabled = this.needsSwap = true;
    this.renderToScreen = this.clear = false;
  }
  setSize() {}
  dispose() {}
}

export class FullScreenQuad {
  constructor(material){
    this.camera = new OrthographicCamera(-1,1,1,-1,0,2);
    this.mesh = new Mesh(new PlaneGeometry(2,2),material);
    this.mesh.position.z = -1;
    this.mesh.frustumCulled = false;
  }
  get material(){return this.mesh.material;}
  set material(m){this.mesh.material=m;}
  render(renderer){renderer.render(this.mesh,this.camera);}
  dispose(){this.mesh.geometry.dispose();}
}
