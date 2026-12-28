import * as THREE from 'three';

const CAMERA_MODES = [
  {
    id: 'chase',
    label: 'CHASE',
    offset: new THREE.Vector3(0, 4.8, -13.5),
    look: new THREE.Vector3(0, 1.2, 9)
  },
  {
    id: 'cockpit',
    label: 'COCKPIT',
    offset: new THREE.Vector3(0, 1.52, -0.35),
    look: new THREE.Vector3(0, 0.2, 11)
  },
  {
    id: 'hood',
    label: 'HOOD',
    offset: new THREE.Vector3(0, 1.9, 2.6),
    look: new THREE.Vector3(0, 1.0, 16)
  },
  {
    id: 'side',
    label: 'SIDE',
    offset: new THREE.Vector3(-5.6, 2.2, -1.4),
    look: new THREE.Vector3(4, 0.8, 6)
  },
  {
    id: 'top',
    label: 'TOP',
    offset: new THREE.Vector3(0, 16, -4),
    look: new THREE.Vector3(0, 0.4, 12)
  },
  {
    id: 'front',
    label: 'FRONT',
    offset: new THREE.Vector3(0, 3.4, 10),
    look: new THREE.Vector3(0, 1.0, -12)
  }
];

export class CameraController {
  constructor(camera, vehicle) {
    this.camera = camera;
    this.vehicle = vehicle;
    this.modeIndex = 0;
    this.mode = CAMERA_MODES[0].id;
    this.position = new THREE.Vector3();
    this.lookTarget = new THREE.Vector3();
    this.initialized = false;
    this.tmpOffset = new THREE.Vector3();
    this.tmpLook = new THREE.Vector3();
  }

  getMode() {
    return this.mode;
  }

  getModeLabel() {
    const entry = CAMERA_MODES.find((m) => m.id === this.mode);
    return entry ? entry.label : this.mode.toUpperCase();
  }

  setMode(mode) {
    const entry = CAMERA_MODES.find((m) => m.id === mode);
    if (!entry) return;
    this.mode = mode;
    this.modeIndex = CAMERA_MODES.indexOf(entry);
  }

  cycleMode() {
    this.modeIndex = (this.modeIndex + 1) % CAMERA_MODES.length;
    this.mode = CAMERA_MODES[this.modeIndex].id;
  }

  update(dt) {
    const pose = this.vehicle.getPose();
    const quaternion = pose.quaternion;
    const entry = CAMERA_MODES.find((m) => m.id === this.mode);
    const offset = entry ? entry.offset : CAMERA_MODES[0].offset;
    const look = entry ? entry.look : CAMERA_MODES[0].look;

    this.tmpOffset.copy(offset).applyQuaternion(quaternion).add(pose.position);
    this.tmpLook.copy(look).applyQuaternion(quaternion).add(pose.position);

    if (!this.initialized) {
      this.position.copy(this.tmpOffset);
      this.lookTarget.copy(this.tmpLook);
      this.initialized = true;
    } else {
      const chase = 1 - Math.exp(-Math.max(0, dt) * 9);
      this.position.lerp(this.tmpOffset, chase);
      this.lookTarget.lerp(this.tmpLook, chase);
    }

    this.camera.position.copy(this.position);
    this.camera.lookAt(this.lookTarget);
  }
}