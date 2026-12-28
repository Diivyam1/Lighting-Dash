import * as THREE from 'three';
import { EffectComposer } from '../../../vendor/addons/postprocessing/EffectComposer.js';
import { RenderPass } from '../../../vendor/addons/postprocessing/RenderPass.js';
import { ShaderPass } from '../../../vendor/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from '../../../vendor/addons/postprocessing/UnrealBloomPass.js';
import { SSAOPass } from '../../../vendor/addons/postprocessing/SSAOPass.js';
import { SMAAPass } from '../../../vendor/addons/postprocessing/SMAAPass.js';
import { OutputPass } from '../../../vendor/addons/postprocessing/OutputPass.js';

export class PostProcessing3D {
  constructor(renderer) {
    this.renderer = renderer;
    this.composer = null;
    this.renderPass = null;
    this.bloomPass = null;
    this.ssaoPass = null;
    this.smaaPass = null;
    this.outputPass = null;
    this.enabled = true;
    this.init();
  }

  init() {
    const r = this.renderer.renderer;
    this.composer = new EffectComposer(r);
    this.renderPass = new RenderPass(this.renderer.scene, this.renderer.camera);
    this.composer.addPass(this.renderPass);

    this.ssaoPass = new SSAOPass(this.renderer.scene, this.renderer.camera, 1, 1);
    this.ssaoPass.kernelRadius = 8;
    this.ssaoPass.minDistance = 0.005;
    this.ssaoPass.maxDistance = 0.1;
    this.ssaoPass.output = SSAOPass.OUTPUT.Default;
    this.composer.addPass(this.ssaoPass);

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.55, 0.4, 0.85
    );
    this.composer.addPass(this.bloomPass);

    this.smaaPass = new SMAAPass(window.innerWidth, window.innerHeight);
    this.composer.addPass(this.smaaPass);

    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);

    this.resize();
  }

  resize() {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    if (this.composer) this.composer.setSize(w, h);
    if (this.bloomPass) this.bloomPass.resolution.set(w, h);
    if (this.smaaPass) this.smaaPass.setSize(w, h);
    if (this.ssaoPass) this.ssaoPass.setSize(w, h);
  }

  render() {
    if (this.enabled && this.composer) {
      this.composer.render();
    } else {
      this.renderer.renderer.render(this.renderer.scene, this.renderer.camera);
    }
  }

  setQuality(q) {
    if (this.ssaoPass) this.ssaoPass.enabled = q === 'high' || q === 'ultra' || q === 'extreme';
    if (this.bloomPass) this.bloomPass.enabled = q !== 'low';
    if (this.smaaPass) this.smaaPass.enabled = q !== 'low';
  }

  dispose() {
    if (this.composer) this.composer.dispose();
  }
}
