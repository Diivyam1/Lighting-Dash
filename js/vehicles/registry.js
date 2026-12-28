/* Lighting Dash — Phase 2 central vehicle registry.
 *
 * Reads the generated master catalogue (40 exact vehicles: 10 F1, 10
 * supercars/hypercars, 10 superbikes, 10 MotoGP prototypes) and exposes:
 *   - lookup, category lists, exact-name search
 *   - asset status, licence record and clear missing-asset reporting
 *   - graceful asset loading (never shows a different vehicle under a name)
 *   - audio / physics / camera profile lookup for the rest of the game
 */
(function () {
  'use strict';

  window.LD = window.LD || {};

  /* Audio profiles for the vehicles that are currently playable in the game.
   * Every value must exist in LD.AudioDirector.PROFILES. */
  const PLAYABLE_AUDIO = {
    'vortex-gt': 'v6-twin-turbo',
    'thunder-ss': 'v8-naturally-aspirated',
    'apex-rs': 'v8-twin-turbo',
    'rally-x': 'inline4-turbo',
    'civic-fwd': 'inline4-naturally-aspirated',
    'apex-f1': 'f1-v6-hybrid-turbo',
    'neon-r1': 'inline4-superbike',
    'shadow-cruiser': 'v2-cruiser',
    'volt-rx': 'v4-road-superbike',
    'motogp-gp26': 'motogp-v4'
  };

  const CATEGORY_ORDER = ['f1', 'hypercar', 'superbike', 'motogp'];
  const FALLBACK = {
    id: 'unknown', name: 'Unknown vehicle', make: 'Unknown', model: 'Unknown',
    category: 'unknown', categoryLabel: 'Unknown', modelYear: 0, engineType: 'unknown',
    specs: {}, physics: { profileId: null }, audio: { profileId: 'v6-twin-turbo', approximation: true },
    camera: { preset: 'default' },
    preview: { shape: 'supercar', label: 'PLACEHOLDER', bodyColor: '#94a3b8', darkColor: '#1e293b', accentColor: '#e2e8f0' },
    asset: { status: 'unavailable', placeholder: true, glb: null, source: null, creator: null, license: null, licenseVerified: false },
    status: 'unavailable',
    statusNote: 'Vehicle not found in the catalogue.'
  };

  function data() {
    return LD.VehicleCatalogueData || { vehicles: [], categories: [], counts: {} };
  }

  const Registry = {
    categoryOrder: CATEGORY_ORDER.slice(),
    assetLoadLog: [],

    all: function () {
      return data().vehicles.slice();
    },

    categories: function () {
      return (data().categories || []).slice();
    },

    byCategory: function (cat) {
      return data().vehicles.filter(function (v) { return v.category === cat; });
    },

    get: function (id) {
      const found = data().vehicles.find(function (v) { return v.id === id; });
      return found || Object.assign({}, FALLBACK, { id: String(id) });
    },

    has: function (id) {
      return data().vehicles.some(function (v) { return v.id === id; });
    },

    findByName: function (name) {
      const wanted = String(name || '').trim().toLowerCase();
      const found = data().vehicles.find(function (v) { return v.name.toLowerCase() === wanted; });
      return found || null;
    },

    /* Audio profile for any playable vehicle id or catalogue vehicle id. */
    audioProfileFor: function (vehicleId) {
      if (PLAYABLE_AUDIO[vehicleId]) return PLAYABLE_AUDIO[vehicleId];
      const entry = data().vehicles.find(function (v) { return v.id === vehicleId; });
      if (entry && entry.audio) return entry.audio.profileId;
      return 'v6-twin-turbo';
    },

    physicsProfileFor: function (vehicleId) {
      if (PLAYABLE_AUDIO[vehicleId]) return vehicleId;
      const entry = data().vehicles.find(function (v) { return v.id === vehicleId; });
      return entry && entry.physics ? entry.physics.profileId : 'vortex-gt';
    },

    /* Returns a plain, honest asset status record. */
    assetStatus: function (id) {
      const v = this.get(id);
      const a = v.asset || {};
      return {
        id: v.id,
        name: v.name,
        available: a.status === 'available' && !!a.glb,
        placeholder: !!a.placeholder,
        status: a.status || 'unavailable',
        expectedGlb: a.expectedGlb || null,
        glb: a.glb || null,
        source: a.source || null,
        creator: a.creator || null,
        license: a.license || null,
        licenseVerified: !!a.licenseVerified,
        attribution: a.attribution || null,
        redistribution: a.redistribution || null,
        message: a.status === 'available'
          ? 'Verified asset recorded.'
          : 'No verified, legally redistributable GLB/glTF model is available for this vehicle. Placeholder preview only. No other vehicle is shown under this name.'
      };
    },

    summary: function () {
      const all = this.all();
      let available = 0;
      let placeholder = 0;
      all.forEach(function (v) {
        if (v.asset && v.asset.status === 'available') available++;
        if (v.asset && v.asset.placeholder) placeholder++;
      });
      return {
        total: all.length,
        available: available,
        placeholder: placeholder,
        missing: all.length - available,
        perCategory: CATEGORY_ORDER.map(function (c) {
          return { id: c, count: all.filter(function (v) { return v.category === c; }).length };
        }),
        sourceReference: data().sourceReference || null,
        sourceReferenceNote: data().sourceReferenceNote || null
      };
    },

    report: function () {
      const s = this.summary();
      return 'Vehicle asset report: ' + s.available + '/' + s.total + ' GLB models available, ' +
        s.placeholder + ' labelled placeholders, ' + s.missing + ' missing assets. ' +
        'No manufacturer-accurate geometry is claimed without a verified licence record.';
    },

    /* Graceful asset loading. Never throws, never substitutes a different model.
     * Resolves to { ok, status, id, name, path, message }. */
    loadAsset: function (id) {
      const self = this;
      const status = this.assetStatus(id);
      if (!status.available || !status.glb) {
        const result = {
          ok: false, status: 'unavailable', placeholder: true,
          id: status.id, name: status.name, path: status.expectedGlb,
          message: status.message
        };
        self.assetLoadLog.push({ id: status.id, at: Date.now(), ok: false, reason: 'unavailable' });
        return Promise.resolve(result);
      }
      return fetch(status.glb, { method: 'GET', cache: 'no-store' }).then(function (res) {
        if (!res.ok) {
          const miss = {
            ok: false, status: 'missing-file', placeholder: true,
            id: status.id, name: status.name, path: status.glb,
            message: 'Asset file could not be loaded (HTTP ' + res.status + '). Showing labelled placeholder.'
          };
          self.assetLoadLog.push({ id: status.id, at: Date.now(), ok: false, reason: 'http-' + res.status });
          return miss;
        }
        return res.arrayBuffer().then(function (buf) {
          const okFile = {
            ok: true, status: 'loaded', placeholder: false,
            id: status.id, name: status.name, path: status.glb, bytes: buf.byteLength,
            message: 'Loaded ' + status.glb + ' (' + buf.byteLength + ' bytes).'
          };
          self.assetLoadLog.push({ id: status.id, at: Date.now(), ok: true, reason: 'loaded' });
          return okFile;
        });
      }).catch(function (err) {
        const failed = {
          ok: false, status: 'load-error', placeholder: true,
          id: status.id, name: status.name, path: status.glb,
          message: 'Asset load failed: ' + (err && err.message ? err.message : String(err)) + '. Showing labelled placeholder.'
        };
        self.assetLoadLog.push({ id: status.id, at: Date.now(), ok: false, reason: 'error' });
        return failed;
      });
    }
  };

  LD.VehicleRegistry = Registry;
})();
