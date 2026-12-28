/* Lighting Dash — Phase 8 progression: credits, ownership, upgrades, cosmetics,
 * achievements, statistics and local save (with a documented server-migration path).
 *
 * - The original seven vehicles (plus the three 3D extras) are owned from the
 *   start: nothing is locked behind a grind wall.
 * - Upgrades have explicit trade-offs so there is no single "best" build.
 * - Save data is versioned so it can later move to server-side profiles.
 */
(function () {
  'use strict';

  window.LD = window.LD || {};

  const STORAGE_KEY = 'lightingdash.profile.v1';
  const SAVE_VERSION = 1;

  const ORIGINAL_OWNED = ['vortex-gt', 'thunder-ss', 'apex-rs', 'rally-x', 'neon-r1', 'shadow-cruiser', 'volt-rx'];
  const EXTRA_OWNED = ['civic-fwd', 'apex-f1', 'motogp-gp26'];

  const UPGRADES = [
    {
      id: 'engine', label: 'Engine tune', maxLevel: 3, costs: [1200, 2400, 4200],
      effect: '+6% peak power per level',
      tradeoff: '+8 kg per level, +4% fuel burn per level and +8% engine-heat risk per level'
    },
    {
      id: 'tyres', label: 'Track tyres', maxLevel: 3, costs: [800, 1600, 2800],
      effect: '+4% peak tyre grip per level',
      tradeoff: '+1.5% aero drag per level (wider compound), slightly lower top speed'
    },
    {
      id: 'brakes', label: 'Brake package', maxLevel: 3, costs: [700, 1400, 2500],
      effect: '+6% maximum brake force per level',
      tradeoff: '+1.2% vehicle mass per level (larger discs and calipers)'
    },
    {
      id: 'weight', label: 'Weight reduction', maxLevel: 3, costs: [1500, 3000, 5200],
      effect: '-3% vehicle mass per level',
      tradeoff: '-1.5% peak tyre grip per level (less vertical load)'
    }
  ];

  const COSMETICS = [
    { id: 'factory', label: 'Factory colours', unlock: null },
    { id: 'midnight', label: 'Midnight chrome', unlock: 'first_win', colors: { body: '#1b2440', dark: '#05070f', accent: '#22e3ff' } },
    { id: 'chrome', label: 'Liquid chrome', unlock: 'speed_300', colors: { body: '#cfd8e3', dark: '#4a5568', accent: '#ff2e88' } },
    { id: 'neon', label: 'Neon fade', unlock: 'drift_king', colors: { body: '#ff2e88', dark: '#3b0630', accent: '#7cf03d' } }
  ];

  const ACHIEVEMENTS = [
    { id: 'first_race', label: 'First race', desc: 'Finish your first race.', reward: 150, test: function (s) { return s.stats.races >= 1; } },
    { id: 'first_win', label: 'Race winner', desc: 'Win a race.', reward: 400, test: function (s) { return s.stats.wins >= 1; } },
    { id: 'podium', label: 'On the podium', desc: 'Finish in the top three.', reward: 200, test: function (s) { return s.stats.podiums >= 1; } },
    { id: 'clean_win', label: 'Clean win', desc: 'Win with less than 5% vehicle damage.', reward: 500, test: function (s) { return s.stats.wins >= 1 && s.stats.cleanRaces >= 1; } },
    { id: 'speed_300', label: '300 km/h club', desc: 'Reach 300 km/h.', reward: 350, test: function (s) { return s.stats.topSpeedKmh >= 300; } },
    { id: 'drift_king', label: 'Drift king', desc: 'Score 5,000 drift points.', reward: 450, test: function (s) { return s.stats.driftBest >= 5000; } },
    { id: 'endurance', label: 'Long hauler', desc: 'Finish an Endurance race.', reward: 600, test: function (s) { return (s.stats.modesFinished || []).indexOf('endurance') >= 0; } },
    { id: 'champion', label: 'Champion', desc: 'Win a Championship.', reward: 900, test: function (s) { return (s.stats.championshipsWon || 0) >= 1; } },
    { id: 'hot_lap', label: 'Hot lap', desc: 'Set a personal best lap.', reward: 150, test: function (s) { return !!s.stats.hotLap; } }
  ];

  const REWARD_BASE = {
    quick: 400, championship: 650, 'time-trial': 300,
    elimination: 500, drift: 400, endurance: 950
  };
  const PLACE_BONUS = [500, 320, 220, 140, 90, 60, 40, 30];

  function deepClone(o) { return JSON.parse(JSON.stringify(o)); }
  function nowIso() { return new Date().toISOString(); }

  function defaultProfile() {
    return {
      version: SAVE_VERSION,
      createdAt: nowIso(),
      credits: 2500,
      ownedVehicles: ORIGINAL_OWNED.concat(EXTRA_OWNED),
      upgrades: {},
      paint: {},
      achievements: {},
      stats: {
        races: 0, wins: 0, podiums: 0, cleanRaces: 0, distanceKm: 0, topSpeedKmh: 0,
        driftBest: 0, creditsEarned: 0, modesFinished: [], championshipsWon: 0,
        bestLaps: {}, hotLap: false
      }
    };
  }

  class Progression {
    constructor() {
      this.storageKey = STORAGE_KEY;
      this.profile = defaultProfile();
      this.load();
    }

    load() {
      try {
        const raw = localStorage.getItem(this.storageKey);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && parsed.version === SAVE_VERSION) {
            this.profile = Object.assign(defaultProfile(), parsed);
            this.profile.stats = Object.assign(defaultProfile().stats, parsed.stats || {});
            return this.profile;
          }
        }
      } catch (e) { /* corrupted or unavailable storage: start clean */ }
      this.profile = defaultProfile();
      this.save();
      return this.profile;
    }

    save() {
      try { localStorage.setItem(this.storageKey, JSON.stringify(this.profile)); } catch (e) { /* ignore */ }
    }

    reset() {
      this.profile = defaultProfile();
      this.save();
    }

    /* ---------- ownership ---------- */
    get credits() { return this.profile.credits; }

    ownedVehicles() { return this.profile.ownedVehicles.slice(); }

    isOwned(vehicleId) { return this.profile.ownedVehicles.indexOf(vehicleId) >= 0; }

    addCredits(amount) {
      const n = Math.round(Number(amount) || 0);
      this.profile.credits = Math.max(0, this.profile.credits + n);
      if (n > 0) this.profile.stats.creditsEarned += n;
      this.save();
      return this.profile.credits;
    }

    spend(amount) {
      const n = Math.round(Number(amount) || 0);
      if (n <= 0) return { ok: false, reason: 'invalid amount' };
      if (this.profile.credits < n) return { ok: false, reason: 'not enough credits', credits: this.profile.credits, needed: n };
      this.profile.credits -= n;
      this.save();
      return { ok: true, credits: this.profile.credits };
    }

    /* ---------- upgrades ---------- */
    static get UPGRADES() { return UPGRADES; }

    upgradeLevel(vehicleId, upgradeId) {
      const row = this.profile.upgrades[vehicleId];
      return row && row[upgradeId] ? row[upgradeId] : 0;
    }

    upgradeCost(vehicleId, upgradeId) {
      const def = UPGRADES.find(function (u) { return u.id === upgradeId; });
      if (!def) return null;
      const lvl = this.upgradeLevel(vehicleId, upgradeId);
      if (lvl >= def.maxLevel) return null;
      return def.costs[lvl];
    }

    buyUpgrade(vehicleId, upgradeId) {
      if (!this.isOwned(vehicleId)) return { ok: false, reason: 'vehicle not owned' };
      const def = UPGRADES.find(function (u) { return u.id === upgradeId; });
      if (!def) return { ok: false, reason: 'unknown upgrade' };
      const lvl = this.upgradeLevel(vehicleId, upgradeId);
      if (lvl >= def.maxLevel) return { ok: false, reason: 'max level reached' };
      const cost = def.costs[lvl];
      const pay = this.spend(cost);
      if (!pay.ok) return pay;
      if (!this.profile.upgrades[vehicleId]) this.profile.upgrades[vehicleId] = {};
      this.profile.upgrades[vehicleId][upgradeId] = lvl + 1;
      this.save();
      return { ok: true, level: lvl + 1, cost: cost, credits: this.profile.credits };
    }

    /* Returns a modified clone of a physics profile with purchased upgrades.
     * Trade-offs are applied here explicitly. Original PROFILES are untouched. */
    applyUpgrades(profile, vehicleId) {
      const p = deepClone(profile);
      p.upgradeApplied = { engine: 0, tyres: 0, brakes: 0, weight: 0 };
      p.paintApplied = this.getPaint(vehicleId) || 'factory';
      const row = this.profile.upgrades[vehicleId] || {};
      const eng = row.engine || 0, tyre = row.tyres || 0, brake = row.brakes || 0, wt = row.weight || 0;
      if (!eng && !tyre && !brake && !wt) return p;

      if (eng > 0) {
        p.engine.peakPowerKw = Math.round(p.engine.peakPowerKw * (1 + 0.06 * eng) * 10) / 10;
        p.mass += 8 * eng;
        p.energy.fuelBurnPerKm = Number((p.energy.fuelBurnPerKm * (1 + 0.04 * eng)).toFixed(3));
        p.upgradeHeat = 8 * eng; /* reliability trade-off exposed for damage/heat systems */
      }
      if (tyre > 0) {
        p.tire.peakMu = Number((p.tire.peakMu * (1 + 0.04 * tyre)).toFixed(3));
        p.tire.D = p.tire.peakMu;
        p.aero.cdA = Number((p.aero.cdA * (1 + 0.015 * tyre)).toFixed(3));
      }
      if (brake > 0) {
        p.brakes.maxForce = Math.round(p.brakes.maxForce * (1 + 0.06 * brake));
        p.mass *= (1 + 0.012 * brake);
      }
      if (wt > 0) {
        p.mass *= (1 - 0.03 * wt);
        p.tire.peakMu = Number((p.tire.peakMu * (1 - 0.015 * wt)).toFixed(3));
        p.tire.D = p.tire.peakMu;
      }
      p.mass = Math.round(p.mass * 10) / 10;
      p.totalMass = p.mass + (p.riderMass || 0);
      /* Keep the published top speed in step with the modified drag/power. */
      if (p.theoreticalTopMs) {
        p.maxSpeedKmh = Math.round(p.theoreticalTopMs * 3.6);
      }
      p.upgradeApplied = { engine: eng, tyres: tyre, brakes: brake, weight: wt };
      return p;
    }

    /* ---------- cosmetics ---------- */
    getPaint(vehicleId) {
      return this.profile.paint[vehicleId] || 'factory';
    }

    cosmeticUnlocked(id) {
      const c = COSMETICS.find(function (x) { return x.id === id; });
      if (!c) return false;
      if (!c.unlock) return true;
      return !!this.profile.achievements[c.unlock];
    }

    setPaint(vehicleId, cosmeticId) {
      if (!this.cosmeticUnlocked(cosmeticId)) return { ok: false, reason: 'cosmetic locked' };
      this.profile.paint[vehicleId] = cosmeticId;
      this.save();
      return { ok: true };
    }

    cosmeticColors(cosmeticId) {
      const c = COSMETICS.find(function (x) { return x.id === cosmeticId; });
      return c && c.colors ? Object.assign({}, c.colors) : null;
    }

    /* ---------- race rewards + achievements ---------- */
    static get ACHIEVEMENTS() { return ACHIEVEMENTS; }
    static get COSMETICS() { return COSMETICS; }

    estimateReward(modeId, place, laps) {
      const base = REWARD_BASE[modeId] || 300;
      const placeBonus = PLACE_BONUS[Math.max(0, Math.min(PLACE_BONUS.length - 1, (place || 1) - 1))];
      return base + placeBonus + Math.round(25 * Math.max(1, laps || 3));
    }

    /**
     * result: { mode, place, laps, circuitId, vehicleId, bestLapMs, timeSec,
     *           topSpeedKmh, driftScore, damageOverall, distanceKm, championshipWon }
     */
    recordRace(result) {
      result = result || {};
      const s = this.profile.stats;
      const mode = result.mode || 'quick';
      const place = Math.max(1, Number(result.place) || 1);
      const laps = Math.max(1, Number(result.laps) || 3);
      const clean = (Number(result.damageOverall) || 0) < 0.05;

      s.races += 1;
      if (place === 1) s.wins += 1;
      if (place <= 3) s.podiums += 1;
      if (place === 1 && clean) s.cleanRaces += 1;
      s.distanceKm = Number((s.distanceKm + (Number(result.distanceKm) || laps * 2)).toFixed(2));
      s.topSpeedKmh = Math.max(s.topSpeedKmh, Number(result.topSpeedKmh) || 0);
      s.driftBest = Math.max(s.driftBest, Math.round(Number(result.driftScore) || 0));
      if ((s.modesFinished || []).indexOf(mode) < 0) s.modesFinished.push(mode);
      if (result.championshipWon) s.championshipsWon = (s.championshipsWon || 0) + 1;

      let newBest = false;
      if (result.bestLapMs && result.circuitId && result.vehicleId) {
        const key = result.circuitId + '.' + result.vehicleId;
        const prev = s.bestLaps[key];
        if (prev == null || result.bestLapMs < prev) {
          s.bestLaps[key] = Math.round(result.bestLapMs);
          newBest = true;
          s.hotLap = true;
        }
      }

      let reward = this.estimateReward(mode, place, laps);
      if (mode === 'drift') reward += Math.round((Number(result.driftScore) || 0) / 100) * 10;
      if (clean && place <= 3) reward += 120;
      if (result.championshipWon) reward += 1500;
      this.addCredits(reward);
      const newAchievements = this._checkAchievements();
      const bonus = newAchievements.reduce(function (sum, a) { return sum + a.reward; }, 0);
      if (bonus > 0) this.addCredits(bonus);
      this.save();
      return {
        reward: reward,
        achievementBonus: bonus,
        newAchievements: newAchievements,
        newBestLap: newBest,
        credits: this.profile.credits
      };
    }

    _checkAchievements() {
      const unlocked = [];
      const self = this;
      ACHIEVEMENTS.forEach(function (a) {
        if (self.profile.achievements[a.id]) return;
        let ok = false;
        try { ok = !!a.test(self.profile); } catch (e) { ok = false; }
        if (ok) {
          self.profile.achievements[a.id] = nowIso();
          unlocked.push({ id: a.id, label: a.label, desc: a.desc, reward: a.reward });
        }
      });
      return unlocked;
    }

    achievementList() {
      const self = this;
      return ACHIEVEMENTS.map(function (a) {
        return { id: a.id, label: a.label, desc: a.desc, reward: a.reward, unlocked: !!self.profile.achievements[a.id], at: self.profile.achievements[a.id] || null };
      });
    }

    statsSummary() {
      const s = this.profile.stats;
      return {
        races: s.races, wins: s.wins, podiums: s.podiums, cleanRaces: s.cleanRaces,
        winRate: s.races ? Math.round((s.wins / s.races) * 100) : 0,
        distanceKm: s.distanceKm, topSpeedKmh: s.topSpeedKmh, driftBest: s.driftBest,
        creditsEarned: s.creditsEarned, modesFinished: (s.modesFinished || []).slice(),
        championshipsWon: s.championshipsWon || 0,
        bestLaps: Object.assign({}, s.bestLaps)
      };
    }

    /* ---------- local save / server migration design ---------- */
    exportProfile() {
      return JSON.stringify(this.profile);
    }

    importProfile(json) {
      try {
        const obj = typeof json === 'string' ? JSON.parse(json) : json;
        if (!obj || obj.version !== SAVE_VERSION) return { ok: false, reason: 'unsupported save version' };
        this.profile = Object.assign(defaultProfile(), obj);
        this.profile.stats = Object.assign(defaultProfile().stats, obj.stats || {});
        this.save();
        return { ok: true };
      } catch (e) { return { ok: false, reason: 'invalid JSON' }; }
    }

    /* Server-side profile migration is intentionally not enabled yet: there is
     * no account backend in this project. This stub documents the intended flow
     * and merges a remote profile defensively when a backend is added. */
    migrateToServer(apiBase) {
      const payload = {
        version: SAVE_VERSION,
        profile: this.exportProfile(),
        note: 'Versioned local profile ready for upload to a future /profiles endpoint.'
      };
      if (!apiBase) {
        return Promise.resolve({ ok: false, offline: true, payload: payload, reason: 'No server profile backend configured. Local save remains authoritative.' });
      }
      if (typeof fetch !== 'function') return Promise.resolve({ ok: false, reason: 'fetch unavailable' });
      return fetch(String(apiBase).replace(/\/$/, '') + '/profiles', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
      }).then(function (res) {
        return { ok: res.ok, status: res.status };
      }).catch(function (err) {
        return { ok: false, reason: err && err.message ? err.message : 'network error' };
      });
    }

    /* Merge rule for online play: keep the larger credits value, union owned
     * vehicles/achievements, keep the best lap per key. */
    mergeRemoteProfile(remote) {
      if (!remote || remote.version !== SAVE_VERSION) return { ok: false, reason: 'version mismatch' };
      const local = this.profile;
      local.credits = Math.max(local.credits, Number(remote.credits) || 0);
      const owned = new Set(local.ownedVehicles.concat(remote.ownedVehicles || []));
      local.ownedVehicles = Array.from(owned);
      Object.assign(local.achievements, remote.achievements || {});
      Object.keys(remote.stats && remote.stats.bestLaps || {}).forEach(function (k) {
        const rv = remote.stats.bestLaps[k];
        if (local.stats.bestLaps[k] == null || rv < local.stats.bestLaps[k]) local.stats.bestLaps[k] = rv;
      });
      this.save();
      return { ok: true };
    }
  }

  const progression = new Progression();
  LD.ProgressionStore = Progression;
  LD.Progression = progression;
})();
