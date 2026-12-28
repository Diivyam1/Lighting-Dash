import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VEHICLE_REGISTRY, getVehicle } from './VehicleRegistry.js';

const ASSET_ROOT = 'assets/vehicles';

export class VehicleAssetError extends Error {
  constructor(id, message, code) {
    super(`[Vehicle ${id}] ${message}`);
    this.name = 'VehicleAssetError';
    this.vehicleId = id;
    this.code = code; // 'missing-asset' | 'load-failed' | 'unavailable'
  }
}

export class VehicleAssetLoader {
  constructor() {
    this.cache = new Map();
    this.loader = new GLTFLoader();
  }

  assetPath(id) {
    const vehicle = getVehicle(id);
    if (!vehicle) throw new VehicleAssetError(id, 'Vehicle is not in the catalogue', 'unknown-vehicle');
    if (!vehicle.available || !vehicle.asset) {
      throw new VehicleAssetError(id, 'This vehicle has no verified 3D asset yet and is unavailable.', 'unavailable');
    }
    return `${ASSET_ROOT}/${vehicle.asset}`;
  }

  async load(id) {
    const vehicle = getVehicle(id);
    if (!vehicle) throw new VehicleAssetError(id, 'Vehicle is not in the catalogue', 'unknown-vehicle');

    if (this.cache.has(id)) return this.cache.get(id);

    if (!vehicle.available || !vehicle.asset) {
      const err = new VehicleAssetError(id, `No verified asset for ${vehicle.make} ${vehicle.model} (${vehicle.year}). Asset path: ${vehicle.asset || 'none'}.`, 'unavailable');
      this.cache.set(id, { error: err });
      return { error: err };
    }

    const path = this.assetPath(id);
    try {
      const gltf = await this.loader.loadAsync(path);
      const scene = gltf.scene;
      scene.name = `vehicle-${id}`;
      scene.traverse((object) => {
        if (object.isMesh) {
          object.castShadow = true;
          object.receiveShadow = true;
          if (object.material) object.material.side = THREE.FrontSide;
        }
      });

      const result = { vehicle, scene, source: vehicle.assetSource, license: vehicle.license };
      this.cache.set(id, result);
      return result;
    } catch (error) {
      const err = new VehicleAssetError(id, `Failed to load verified asset "${path}": ${error?.message || String(error)}`, 'load-failed');
      this.cache.set(id, { error: err });
      return { error: err };
    }
  }

  previewNode(id, scene) {
    // Return a node suitable for orbit/inspection preview; falls back to scene root.
    if (!scene) return scene;
    const candidates = ['body', 'chassis', 'fairing', 'frame'];
    for (const name of candidates) {
      const node = scene.getObjectByName(name);
      if (node) return node;
    }
    return scene;
  }

  dispose(id) {
    const entry = this.cache.get(id);
    if (!entry || entry.error) return;
    entry.scene.traverse((object) => {
      if (object.geometry) object.geometry.dispose();
      if (object.material) {
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach((m) => m.dispose());
      }
    });
    this.cache.delete(id);
  }
}

export const vehicleLoader = new VehicleAssetLoader();