export const VEHICLE_CATEGORIES = Object.freeze({
  F1: 'Formula 1',
  SUPERCAR: 'Supercar / Hypercar',
  SUPERBIKE: 'Superbike',
  MOTOGP: 'MotoGP'
});

export const VEHICLE_REGISTRY = Object.freeze([
  { id: 'f1-mclaren-mcl39', make: 'McLaren', model: 'MCL39', category: 'F1', year: 2025, available: false, asset: null, physicsProfile: 'f1-high-downforce', audioProfile: 'f1-v6-hybrid', camera: { chaseOffset: [0, 3.8, -10], cockpitOffset: [0, 0.95, -0.2] } },
  { id: 'f1-ferrari-sf25', make: 'Ferrari', model: 'SF-25', category: 'F1', year: 2025, available: false, asset: null, physicsProfile: 'f1-high-downforce', audioProfile: 'f1-v6-hybrid', camera: { chaseOffset: [0, 3.8, -10], cockpitOffset: [0, 0.95, -0.2] } },
  { id: 'f1-redbull-rb21', make: 'Red Bull', model: 'RB21', category: 'F1', year: 2025, available: false, asset: null, physicsProfile: 'f1-high-downforce', audioProfile: 'f1-v6-hybrid', camera: { chaseOffset: [0, 3.8, -10], cockpitOffset: [0, 0.95, -0.2] } },
  { id: 'f1-mercedes-w16', make: 'Mercedes', model: 'W16', category: 'F1', year: 2025, available: false, asset: null, physicsProfile: 'f1-high-downforce', audioProfile: 'f1-v6-hybrid', camera: { chaseOffset: [0, 3.8, -10], cockpitOffset: [0, 0.95, -0.2] } },
  { id: 'f1-astonmartin-amr25', make: 'Aston Martin', model: 'AMR25', category: 'F1', year: 2025, available: false, asset: null, physicsProfile: 'f1-high-downforce', audioProfile: 'f1-v6-hybrid', camera: { chaseOffset: [0, 3.8, -10], cockpitOffset: [0, 0.95, -0.2] } },
  { id: 'f1-alpine-a525', make: 'Alpine', model: 'A525', category: 'F1', year: 2025, available: false, asset: null, physicsProfile: 'f1-high-downforce', audioProfile: 'f1-v6-hybrid', camera: { chaseOffset: [0, 3.8, -10], cockpitOffset: [0, 0.95, -0.2] } },
  { id: 'f1-williams-fw47', make: 'Williams', model: 'FW47', category: 'F1', year: 2025, available: false, asset: null, physicsProfile: 'f1-high-downforce', audioProfile: 'f1-v6-hybrid', camera: { chaseOffset: [0, 3.8, -10], cockpitOffset: [0, 0.95, -0.2] } },
  { id: 'f1-haas-vf25', make: 'Haas', model: 'VF-25', category: 'F1', year: 2025, available: false, asset: null, physicsProfile: 'f1-high-downforce', audioProfile: 'f1-v6-hybrid', camera: { chaseOffset: [0, 3.8, -10], cockpitOffset: [0, 0.95, -0.2] } },
  { id: 'f1-racingbulls-vcarb02', make: 'Racing Bulls', model: 'VCARB 02', category: 'F1', year: 2025, available: false, asset: null, physicsProfile: 'f1-high-downforce', audioProfile: 'f1-v6-hybrid', camera: { chaseOffset: [0, 3.8, -10], cockpitOffset: [0, 0.95, -0.2] } },
  { id: 'f1-sauber-c45', make: 'Sauber', model: 'C45', category: 'F1', year: 2025, available: false, asset: null, physicsProfile: 'f1-high-downforce', audioProfile: 'f1-v6-hybrid', camera: { chaseOffset: [0, 3.8, -10], cockpitOffset: [0, 0.95, -0.2] } },
  { id: 'sc-ferrari-sf90', make: 'Ferrari', model: 'SF90 Stradale', category: 'SUPERCAR', year: 2020, available: false, asset: null, physicsProfile: 'awd-hybrid-supercar', audioProfile: 'v8-hybrid', camera: { chaseOffset: [0, 2.8, -9], cockpitOffset: [0, 1.1, -0.3] } },
  { id: 'sc-lamborghini-revuelto', make: 'Lamborghini', model: 'Revuelto', category: 'SUPERCAR', year: 2024, available: false, asset: null, physicsProfile: 'awd-v12-hybrid', audioProfile: 'v12-hybrid', camera: { chaseOffset: [0, 2.8, -9], cockpitOffset: [0, 1.1, -0.3] } },
  { id: 'sc-mclaren-750s', make: 'McLaren', model: '750S', category: 'SUPERCAR', year: 2024, available: false, asset: null, physicsProfile: 'rwd-twin-turbo-v8', audioProfile: 'v8-turbo', camera: { chaseOffset: [0, 2.8, -9], cockpitOffset: [0, 1.1, -0.3] } },
  { id: 'sc-bugatti-chiron-ss', make: 'Bugatti', model: 'Chiron Super Sport', category: 'SUPERCAR', year: 2022, available: false, asset: null, physicsProfile: 'awd-quad-turbo-w16', audioProfile: 'w16-quad-turbo', camera: { chaseOffset: [0, 2.8, -9], cockpitOffset: [0, 1.1, -0.3] } },
  { id: 'sc-koenigsegg-jesko-absolut', make: 'Koenigsegg', model: 'Jesko Absolut', category: 'SUPERCAR', year: 2023, available: false, asset: null, physicsProfile: 'rwd-twin-turbo-v8', audioProfile: 'v8-turbo', camera: { chaseOffset: [0, 2.8, -9], cockpitOffset: [0, 1.1, -0.3] } },
  { id: 'sc-rimac-nevera', make: 'Rimac', model: 'Nevera', category: 'SUPERCAR', year: 2023, available: false, asset: null, physicsProfile: 'awd-ev', audioProfile: 'ev', camera: { chaseOffset: [0, 2.8, -9], cockpitOffset: [0, 1.1, -0.3] } },
  { id: 'sc-mercedes-amg-one', make: 'Mercedes-AMG', model: 'One', category: 'SUPERCAR', year: 2023, available: false, asset: null, physicsProfile: 'awd-f1-hybrid', audioProfile: 'f1-v6-hybrid', camera: { chaseOffset: [0, 2.8, -9], cockpitOffset: [0, 1.1, -0.3] } },
  { id: 'sc-astonmartin-valkyrie', make: 'Aston Martin', model: 'Valkyrie', category: 'SUPERCAR', year: 2024, available: false, asset: null, physicsProfile: 'rwd-v12', audioProfile: 'v12', camera: { chaseOffset: [0, 2.8, -9], cockpitOffset: [0, 1.1, -0.3] } },
  { id: 'sc-porsche-911-gt2rs', make: 'Porsche', model: '911 GT2 RS', category: 'SUPERCAR', year: 2018, available: false, asset: null, physicsProfile: 'rwd-twin-turbo-flat6', audioProfile: 'flat6-turbo', camera: { chaseOffset: [0, 2.8, -9], cockpitOffset: [0, 1.1, -0.3] } },
  { id: 'sc-ford-gt', make: 'Ford', model: 'GT', category: 'SUPERCAR', year: 2017, available: false, asset: null, physicsProfile: 'rwd-twin-turbo-v6', audioProfile: 'v6-turbo', camera: { chaseOffset: [0, 2.8, -9], cockpitOffset: [0, 1.1, -0.3] } },
  { id: 'sb-ducati-panigale-v4r', make: 'Ducati', model: 'Panigale V4 R', category: 'SUPERBIKE', year: 2024, available: false, asset: null, physicsProfile: 'superbike-inline4', audioProfile: 'v4', camera: { chaseOffset: [0, 2.2, -6], cockpitOffset: [0, 1.05, -0.15] } },
  { id: 'sb-bmw-m1000rr', make: 'BMW', model: 'M 1000 RR', category: 'SUPERBIKE', year: 2024, available: false, asset: null, physicsProfile: 'superbike-inline4', audioProfile: 'inline4', camera: { chaseOffset: [0, 2.2, -6], cockpitOffset: [0, 1.05, -0.15] } },
  { id: 'sb-kawasaki-ninja-h2r', make: 'Kawasaki', model: 'Ninja H2R', category: 'SUPERBIKE', year: 2024, available: false, asset: null, physicsProfile: 'superbike-supercharged', audioProfile: 'supercharged-inline4', camera: { chaseOffset: [0, 2.2, -6], cockpitOffset: [0, 1.05, -0.15] } },
  { id: 'sb-aprilia-rsv4-factory', make: 'Aprilia', model: 'RSV4 Factory', category: 'SUPERBIKE', year: 2024, available: false, asset: null, physicsProfile: 'superbike-v4', audioProfile: 'v4', camera: { chaseOffset: [0, 2.2, -6], cockpitOffset: [0, 1.05, -0.15] } },
  { id: 'sb-honda-cbr1000rr-r', make: 'Honda', model: 'CBR1000RR-R Fireblade SP', category: 'SUPERBIKE', year: 2024, available: false, asset: null, physicsProfile: 'superbike-inline4', audioProfile: 'inline4', camera: { chaseOffset: [0, 2.2, -6], cockpitOffset: [0, 1.05, -0.15] } },
  { id: 'sb-yamaha-yzf-r1m', make: 'Yamaha', model: 'YZF-R1M', category: 'SUPERBIKE', year: 2024, available: false, asset: null, physicsProfile: 'superbike-crossplane', audioProfile: 'crossplane-inline4', camera: { chaseOffset: [0, 2.2, -6], cockpitOffset: [0, 1.05, -0.15] } },
  { id: 'sb-kawasaki-zx10rr', make: 'Kawasaki', model: 'ZX-10RR', category: 'SUPERBIKE', year: 2024, available: false, asset: null, physicsProfile: 'superbike-inline4', audioProfile: 'inline4', camera: { chaseOffset: [0, 2.2, -6], cockpitOffset: [0, 1.05, -0.15] } },
  { id: 'sb-ducati-panigale-v4s', make: 'Ducati', model: 'Panigale V4 S', category: 'SUPERBIKE', year: 2024, available: false, asset: null, physicsProfile: 'superbike-v4', audioProfile: 'v4', camera: { chaseOffset: [0, 2.2, -6], cockpitOffset: [0, 1.05, -0.15] } },
  { id: 'sb-suzuki-hayabusa', make: 'Suzuki', model: 'Hayabusa', category: 'SUPERBIKE', year: 2024, available: false, asset: null, physicsProfile: 'hyperbike-inline4', audioProfile: 'inline4', camera: { chaseOffset: [0, 2.2, -6], cockpitOffset: [0, 1.05, -0.15] } },
  { id: 'sb-mvagusta-f4rc', make: 'MV Agusta', model: 'F4 RC', category: 'SUPERBIKE', year: 2018, available: false, asset: null, physicsProfile: 'superbike-inline4', audioProfile: 'inline4', camera: { chaseOffset: [0, 2.2, -6], cockpitOffset: [0, 1.05, -0.15] } },
  { id: 'mg-ducati-gp25', make: 'Ducati', model: 'Desmosedici GP25', category: 'MOTOGP', year: 2025, available: false, asset: null, physicsProfile: 'motogp-prototype', audioProfile: 'motogp-v4', camera: { chaseOffset: [0, 2.1, -5.5], cockpitOffset: [0, 1.0, -0.1] } },
  { id: 'mg-ducati-gp24', make: 'Ducati', model: 'Desmosedici GP24', category: 'MOTOGP', year: 2024, available: false, asset: null, physicsProfile: 'motogp-prototype', audioProfile: 'motogp-v4', camera: { chaseOffset: [0, 2.1, -5.5], cockpitOffset: [0, 1.0, -0.1] } },
  { id: 'mg-yamaha-yzrm1', make: 'Yamaha', model: 'YZR-M1', category: 'MOTOGP', year: 2024, available: false, asset: null, physicsProfile: 'motogp-prototype', audioProfile: 'motogp-inline4', camera: { chaseOffset: [0, 2.1, -5.5], cockpitOffset: [0, 1.0, -0.1] } },
  { id: 'mg-honda-rc213v', make: 'Honda', model: 'RC213V', category: 'MOTOGP', year: 2024, available: false, asset: null, physicsProfile: 'motogp-prototype', audioProfile: 'motogp-v4', camera: { chaseOffset: [0, 2.1, -5.5], cockpitOffset: [0, 1.0, -0.1] } },
  { id: 'mg-ktm-rc16', make: 'KTM', model: 'RC16', category: 'MOTOGP', year: 2024, available: false, asset: null, physicsProfile: 'motogp-prototype', audioProfile: 'motogp-v4', camera: { chaseOffset: [0, 2.1, -5.5], cockpitOffset: [0, 1.0, -0.1] } },
  { id: 'mg-aprilia-rsgp', make: 'Aprilia', model: 'RS-GP', category: 'MOTOGP', year: 2024, available: false, asset: null, physicsProfile: 'motogp-prototype', audioProfile: 'motogp-v4', camera: { chaseOffset: [0, 2.1, -5.5], cockpitOffset: [0, 1.0, -0.1] } },
  { id: 'mg-suzuki-gsxrr', make: 'Suzuki', model: 'GSX-RR', category: 'MOTOGP', year: 2020, available: false, asset: null, physicsProfile: 'motogp-prototype', audioProfile: 'motogp-inline4', camera: { chaseOffset: [0, 2.1, -5.5], cockpitOffset: [0, 1.0, -0.1] } },
  { id: 'mg-honda-rc211v', make: 'Honda', model: 'RC211V', category: 'MOTOGP', year: 2002, available: false, asset: null, physicsProfile: 'motogp-prototype', audioProfile: 'motogp-v5', camera: { chaseOffset: [0, 2.1, -5.5], cockpitOffset: [0, 1.0, -0.1] } },
  { id: 'mg-ducati-gp7', make: 'Ducati', model: 'GP7', category: 'MOTOGP', year: 2007, available: false, asset: null, physicsProfile: 'motogp-prototype', audioProfile: 'motogp-v4', camera: { chaseOffset: [0, 2.1, -5.5], cockpitOffset: [0, 1.0, -0.1] } },
  { id: 'mg-yamaha-m1-2004', make: 'Yamaha', model: 'M1 (2004)', category: 'MOTOGP', year: 2004, available: false, asset: null, physicsProfile: 'motogp-prototype', audioProfile: 'motogp-inline4', camera: { chaseOffset: [0, 2.1, -5.5], cockpitOffset: [0, 1.0, -0.1] } }
]);

export function getVehicle(id) {
  return VEHICLE_REGISTRY.find((entry) => entry.id === id) || null;
}

export function getVehiclesByCategory(category) {
  return VEHICLE_REGISTRY.filter((entry) => entry.category === category);
}

export function getAvailableVehicles() {
  return VEHICLE_REGISTRY.filter((entry) => entry.available);
}