import * as THREE from 'three';
import * as RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const CHASSIS_HALF = { x: 1.0, y: 0.7, z: 2.1 };
const CHASSIS_CENTER_Y = 0.75;
const MODEL_OFFSET_Y = -1.0;
const MASS = 1176;
const MAX_SPEED = 40;

export class Vehicle3D {
  constructor({ scene, physics, circuit, glbUrl, start, model, isCatalogueVehicle = false }) {
    this.scene = scene;
    this.physics = physics;
    this.circuit = circuit;
    this.glbUrl = glbUrl;
    this.preloadedModel = model;
    this.isCatalogueVehicle = Boolean(isCatalogueVehicle);
    this.start = start;
    this.group = new THREE.Group();
    this.group.name = isCatalogueVehicle ? 'catalogue-vehicle' : 'prototype-vehicle';
    this.model = null;
    this.wheelAxles = [];
    this.body = null;
    this.chassis = null;
    this.steerAngle = 0;
    this.steerTarget = 0;
    this.grounded = false;
    this.groundPoint = new THREE.Vector3();
    this.raycastFailures = 0;
    this.ready = false;
    this.loading = null;
  }

  async load() {
    if (this.preloadedModel) {
      this.model = this.preloadedModel.clone();
      this.model.name = this.isCatalogueVehicle ? 'catalogue-vehicle-glb' : 'prototype-vehicle-glb';
      this.model.position.y = MODEL_OFFSET_Y;
      this.group.add(this.model);
    } else {
      this.loading = new GLTFLoader().loadAsync(this.glbUrl);
      const gltf = await this.loading;
      this.model = gltf.scene;
      this.model.name = 'prototype-vehicle-glb';
      this.model.position.y = MODEL_OFFSET_Y;
      this.group.add(this.model);
    }

    this.scene.add(this.group);

    this.model.traverse((object) => {
      if (object.name && object.name.endsWith('Axle')) this.wheelAxles.push(object);
    });

    const start = this.start || { x: 0, y: 1.1, z: -110, yaw: -Math.PI / 2 };
    const quaternion = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, start.yaw || 0, 0));
    this.body = this.physics.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(start.x, start.y, start.z)
        .setRotation({ x: quaternion.x, y: quaternion.y, z: quaternion.z, w: quaternion.w })
        .setLinearDamping(0.08)
        .setAngularDamping(0.35)
        .setCcdEnabled(true)
        .setCanSleep(false)
    );
    this.chassis = this.physics.world.createCollider(
      RAPIER.ColliderDesc.cuboid(CHASSIS_HALF.x, CHASSIS_HALF.y, CHASSIS_HALF.z)
        .setDensity(MASS / (CHASSIS_HALF.x * 2 * CHASSIS_HALF.y * 2 * CHASSIS_HALF.z * 2))
        .setFriction(0.9)
        .setRestitution(0.12),
      this.body
    );
    this.ready = true;
    return this;
  }

  getPose() {
    const translation = this.body.translation();
    const rotation = this.body.rotation();
    return {
      position: new THREE.Vector3(translation.x, translation.y, translation.z),
      quaternion: new THREE.Quaternion(rotation.x, rotation.y, rotation.z, rotation.w)
    };
  }

  raycastGround() {
    if (!this.body) return null;
    try {
      const translation = this.body.translation();
      // Start the ray just below the chassis bottom so it cannot hit the car's own collider.
      const origin = new RAPIER.Vector3(translation.x, translation.y - 0.5, translation.z);
      const ray = new RAPIER.Ray(origin, new RAPIER.Vector3(0, -1, 0));
      const hit = this.physics.world.castRay(ray, 8.0, true);
      if (hit && hit.timeOfImpact !== undefined && hit.timeOfImpact >= 0) {
        const hitY = origin.y - hit.timeOfImpact;
        this.groundPoint.set(origin.x, hitY, origin.z);
        this.grounded = true;
        return this.groundPoint;
      }
      // Fallback: use circuit height sampling when raycast misses (e.g. trimesh collider gap)
      const fallback = this.circuit.sampleHeight ? this.circuit.sampleHeight(translation.x, translation.z) : null;
      if (fallback !== null && fallback !== undefined) {
        this.groundPoint.set(translation.x, fallback, translation.z);
        this.grounded = true;
        return this.groundPoint;
      }
      this.grounded = false;
      return null;
    } catch (error) {
      this.raycastFailures += 1;
      if (this.raycastFailures === 1) console.warn('Rapier raycast unavailable; using road height fallback.', error);
      const bodyTranslation = this.body.translation();
      const fallback = this.circuit.sampleHeight ? this.circuit.sampleHeight(bodyTranslation.x, bodyTranslation.z) : null;
      if (fallback !== null && fallback !== undefined) {
        this.groundPoint.set(bodyTranslation.x, fallback, bodyTranslation.z);
        this.grounded = true;
        return this.groundPoint;
      }
      this.grounded = false;
      return null;
    }
  }

  applyInput(input, dt) {
    if (!this.body) return;
    this.raycastGround();
    const translation = this.body.translation();
    const rotation = this.body.rotation();
    const velocity = this.body.linvel();
    const quaternion = new THREE.Quaternion(rotation.x, rotation.y, rotation.z, rotation.w);
    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(quaternion);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(quaternion);
    const speed = velocity.x * forward.x + velocity.y * forward.y + velocity.z * forward.z;
    const throttle = input.throttle ? 1 : 0;
    const brake = input.brake ? 1 : 0;
    const steering = THREE.MathUtils.clamp(input.steer || 0, -1, 1);

    this.steerTarget = steering;
    this.steerAngle += (this.steerTarget - this.steerAngle) * Math.min(1, dt * 7);

    const grounded = this.grounded;
    const speedFactor = THREE.MathUtils.clamp(Math.abs(speed) / 18, 0, 1);
    const yawTarget = this.steerAngle * 1.8 * Math.sign(speed || 1) * speedFactor;
    this.body.addTorque({ x: 0, y: yawTarget * 2200, z: 0 }, true);

    const throttleForce = throttle * 12500;
    const brakeForce = brake * (speed >= 0 ? 26000 : 12000);
    const drag = 240 * Math.abs(speed) * Math.sign(speed || 1);
    let longitudinal = throttleForce + brakeForce - drag;
    if (throttle && brake) longitudinal = -drag;
    if (Math.abs(speed) > MAX_SPEED) longitudinal -= Math.sign(speed) * 9000;

    this.body.addForce(
      { x: forward.x * longitudinal, y: 0, z: forward.z * longitudinal },
      true
    );

    const lateral = velocity.x * right.x + velocity.y * right.y + velocity.z * right.z;
    const lateralForce = -lateral * (grounded ? 12000 : 1800);
    this.body.addForce({ x: right.x * lateralForce, y: 0, z: right.z * lateralForce }, true);

    if (grounded) {
      const distance = translation.y - this.groundPoint.y;
      const targetHeight = 0.38;
      const compression = Math.max(0, targetHeight - distance);
      const springForce = compression * MASS * 500;
      const damper = -velocity.y * MASS * 25;
      this.body.addForce({ x: 0, y: springForce + damper, z: 0 }, true);
      const rolling = -120 * Math.sign(speed || 1);
      this.body.addForce(
        { x: forward.x * rolling, y: 0, z: forward.z * rolling },
        true
      );
    }

    this.speed = speed;
  }

  syncVisual(dt) {
    if (!this.body) return;
    const translation = this.body.translation();
    const rotation = this.body.rotation();
    this.group.position.set(translation.x, translation.y, translation.z);
    this.group.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w);
    const speed = this.speed || 0;
    const spin = (speed / 0.36) * dt;
    for (const axle of this.wheelAxles) axle.rotation.y += spin;
  }

  reset(start) {
    if (!this.body) return;
    const pose = start || this.start;
    const quaternion = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, pose.yaw || 0, 0));
    this.body.setTranslation({ x: pose.x, y: pose.y, z: pose.z }, true);
    this.body.setRotation({ x: quaternion.x, y: quaternion.y, z: quaternion.z, w: quaternion.w }, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.steerAngle = 0;
    this.steerTarget = 0;
    this.grounded = false;
    this.speed = 0;
  }

  getSpeedKmh() {
    if (!this.body) return 0;
    const velocity = this.body.linvel();
    return Math.sqrt(velocity.x * velocity.x + velocity.y * velocity.y + velocity.z * velocity.z) * 3.6;
  }

  async dispose() {
    if (this.body) {
      this.physics.removeCollider(this.chassis);
      this.body = null;
    }
    this.group.removeFromParent();
    if (this.model) {
      this.model.traverse((object) => {
        if (object.geometry) object.geometry.dispose();
        if (object.material) {
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          materials.forEach((material) => material.dispose());
        }
      });
      this.model = null;
    }
    this.wheelAxles = [];
    this.ready = false;
  }
}