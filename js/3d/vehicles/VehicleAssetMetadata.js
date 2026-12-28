export const VEHICLE_ASSET_METADATA = Object.freeze({
  // Populate these fields only when a verified, license-cleared GLB is added for a vehicle.
  // Do not invent sources, creators, or licenses. "unsourced" means no asset has been
  // acquired and the vehicle must remain unavailable.
  default: {
    source: 'unsourced',
    creator: 'none',
    license: 'none',
    attribution: 'none',
    redistribution: 'none',
    notes: 'No verified 3D asset. Vehicle is unavailable until a license-cleared GLB is sourced.',
  },
});