import * as RAPIER from '@dimforge/rapier3d-compat';

export class Physics3D {
  constructor() {
    this.world = null;
    this.stepCount = 0;
  }

  async init() {
    await RAPIER.init();
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.world.timestep = 1 / 120;
    this.stepCount = 0;
  }

  step() {
    this.world.step();
    this.stepCount += 1;
  }

  addTrimesh(vertices, indices, description = {}) {
    const collider = this.world.createCollider(
      RAPIER.ColliderDesc.trimesh(vertices, indices)
        .setDensity(description.density ?? 1)
        .setFriction(description.friction ?? 0.9)
        .setRestitution(description.restitution ?? 0.1)
    );
    return collider;
  }

  addCuboid(x, y, z, hx, hy, hz, description = {}) {
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(x, y, z).setCcdEnabled(true)
    );
    const collider = this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(hx, hy, hz)
        .setDensity(description.density ?? 1)
        .setFriction(description.friction ?? 0.8)
        .setRestitution(description.restitution ?? 0.2),
      body
    );
    return collider;
  }

  removeCollider(collider) {
    if (!collider) return;
    try {
      this.world.removeRigidBody(collider.parent ?? collider);
    } catch (error) {
      // Colliders can already be detached when bodies are removed.
    }
  }

  free() {
    if (this.world) {
      this.world.free();
      this.world = null;
    }
  }
}