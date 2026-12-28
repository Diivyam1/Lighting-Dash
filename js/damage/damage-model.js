/* Lighting Dash 3D — Per-Zone Damage State & Handling Degradation Model.
 *
 * Tracks distinct damage zones for cars/F1 vs motorcycles, applies thresholded
 * handling/power/aero/cooling penalties (> 0.25), detaches supported cosmetic parts
 * (> 0.72), keeps a non-graphic impact history (last 10), and supports clean garage repair.
 */
(function () {
  'use strict';

  window.LD = window.LD || {};
  LD.Damage = LD.Damage || {};

  const CAR_ZONES = [
    'frontBumper', 'rearBumper', 'leftSide', 'rightSide',
    'hood', 'roof', 'windshield',
    'headlightL', 'headlightR', 'taillightL', 'taillightR',
    'suspensionFL', 'suspensionFR', 'suspensionRL', 'suspensionRR',
    'engine', 'aeroFront', 'aeroRear'
  ];

  const BIKE_ZONES = [
    'frontFairing', 'leftFairing', 'rightFairing',
    'tail', 'fork', 'engine', 'tires'
  ];

  const GAMEPLAY_THRESHOLD = 0.25;
  const DETACH_THRESHOLD = 0.72;
  const MAX_HISTORY = 10;

  function clamp01(v) {
    if (!Number.isFinite(v)) return 0;
    return v < 0 ? 0 : (v > 1 ? 1 : v);
  }

  function resolveProfile(vehicleOrEntity) {
    if (!vehicleOrEntity) return { type: 'car', detachableParts: [] };
    return vehicleOrEntity.profile ? vehicleOrEntity.profile : vehicleOrEntity;
  }

  function isBikeProfile(profile) {
    return !!profile && profile.type === 'bike';
  }

  function isF1Profile(profile) {
    return !!profile && (profile.category === 'f1' || profile.style === 'f1');
  }

  function makeZeroZones(isBike) {
    const list = isBike ? BIKE_ZONES : CAR_ZONES;
    const zones = {};
    for (let i = 0; i < list.length; i++) {
      zones[list[i]] = 0;
    }
    return zones;
  }

  function makeZeroWheelGripLoss(isBike) {
    return isBike
      ? { F: 0, R: 0 }
      : { FL: 0, FR: 0, RL: 0, RR: 0 };
  }

  /**
   * Scales penalty smoothly from 0 at threshold up to maxPenalty at zone = 1.0.
   */
  function thresholdPenalty(zoneValue, threshold, maxPenalty) {
    const v = clamp01(zoneValue);
    if (v <= threshold) return 0;
    return ((v - threshold) / (1 - threshold)) * maxPenalty;
  }

  class DamageModel {
    constructor(options) {
      options = options || {};
      this.gameplayThreshold = options.gameplayThreshold != null ? options.gameplayThreshold : GAMEPLAY_THRESHOLD;
      this.detachThreshold = options.detachThreshold != null ? options.detachThreshold : DETACH_THRESHOLD;
    }

    /**
     * Creates a pristine damage state for a vehicle profile (or entity).
     * @param {object} vehicle - Vehicle profile or entity containing `.profile`.
     * @returns {object}
     */
    createState(vehicle) {
      const profile = resolveProfile(vehicle);
      const isBike = isBikeProfile(profile);
      return {
        isBike: isBike,
        zones: makeZeroZones(isBike),
        overall: 0,
        steeringPull: 0,
        powerLoss: 0,
        aeroLoss: 0,
        engineHeatBonus: 0,
        wheelGripLoss: makeZeroWheelGripLoss(isBike),
        detachedParts: [],
        history: []
      };
    }

    /**
     * Applies a collision impact event to an entity's damage state.
     * Mutates `entity.damage` in place (creating it first if absent) and never mutates `entity.profile`.
     * @param {object} entity - Target vehicle entity.
     * @param {object} impact - Event from CollisionSystem.resolveAll.
     * @returns {object|null} Updated damage state.
     */
    applyImpact(entity, impact) {
      if (!entity || !impact) return null;
      const profile = resolveProfile(entity);
      if (!entity.damage) {
        entity.damage = this.createState(profile);
      }

      const dmg = entity.damage;
      const isBike = isBikeProfile(profile);
      const isA = impact.entityA === entity;
      const dirZone = isA ? impact.zoneA : (impact.entityB === entity ? impact.zoneB : impact.zoneA);
      const zone = dirZone || 'front';

      const closingSpeed = Math.max(0, Number.isFinite(impact.closingSpeed) ? impact.closingSpeed : 0);
      if (closingSpeed < 0.8) return dmg;

      /* Scale base damage from closing speed (0..~1.0 around 35 m/s) and severity multiplier */
      let sevMul = 1.0;
      if (impact.severity === 'high') sevMul = 1.35;
      else if (impact.severity === 'medium') sevMul = 1.0;
      else if (impact.severity === 'low') sevMul = 0.55;

      /* Motorcycles are lighter & more exposed; F1 open-wheel aero is fragile */
      const classMul = isBike ? 1.18 : (isF1Profile(profile) ? 1.12 : 1.0);
      const base = clamp01(((closingSpeed - 0.8) / 36) * sevMul * classMul);

      if (isBike) {
        this._applyMotoZones(dmg.zones, zone, base);
      } else {
        this._applyCarZones(dmg.zones, zone, base, isF1Profile(profile));
      }

      /* Recompute derived gameplay penalties strictly above threshold (> 0.25) */
      this._recomputeDerived(dmg, profile);

      /* Check detachable cosmetic parts strictly supported by profile.detachableParts (> 0.72) */
      const allowed = Array.isArray(profile.detachableParts) ? profile.detachableParts : [];
      for (let i = 0; i < allowed.length; i++) {
        const part = allowed[i];
        if (dmg.detachedParts.indexOf(part) !== -1) continue;
        const zoneVal = this._getDetachZoneValue(dmg.zones, part);
        if (zoneVal > this.detachThreshold) {
          dmg.detachedParts.push(part);
        }
      }

      /* Record concise, non-graphic history entry (capped to last 10) */
      dmg.history.push({
        kind: impact.kind || 'unknown',
        severity: impact.severity || 'low',
        zone: zone,
        closingSpeed: Math.round(closingSpeed * 100) / 100,
        overallAfter: Math.round(dmg.overall * 1000) / 1000
      });
      if (dmg.history.length > MAX_HISTORY) {
        dmg.history.splice(0, dmg.history.length - MAX_HISTORY);
      }

      return dmg;
    }

    _addZone(zones, key, delta) {
      if (zones[key] == null || !Number.isFinite(delta) || delta <= 0) return;
      zones[key] = clamp01(zones[key] + delta);
    }

    _applyCarZones(z, dir, base, isF1) {
      if (dir === 'front') {
        this._addZone(z, 'frontBumper', base * 1.15);
        this._addZone(z, 'hood', base * 0.65);
        this._addZone(z, 'headlightL', base * 0.75);
        this._addZone(z, 'headlightR', base * 0.75);
        this._addZone(z, 'windshield', base * 0.42);
        this._addZone(z, 'engine', base * 0.68);
        this._addZone(z, 'suspensionFL', base * 0.48);
        this._addZone(z, 'suspensionFR', base * 0.48);
        this._addZone(z, 'aeroFront', base * (isF1 ? 1.35 : 0.72));
      } else if (dir === 'rear') {
        this._addZone(z, 'rearBumper', base * 1.12);
        this._addZone(z, 'taillightL', base * 0.72);
        this._addZone(z, 'taillightR', base * 0.72);
        this._addZone(z, 'suspensionRL', base * 0.42);
        this._addZone(z, 'suspensionRR', base * 0.42);
        this._addZone(z, 'aeroRear', base * (isF1 ? 1.25 : 0.65));
        this._addZone(z, 'engine', base * 0.25);
      } else if (dir === 'left') {
        this._addZone(z, 'leftSide', base * 1.08);
        this._addZone(z, 'suspensionFL', base * 0.72);
        this._addZone(z, 'suspensionRL', base * 0.62);
        this._addZone(z, 'headlightL', base * 0.38);
        this._addZone(z, 'taillightL', base * 0.32);
        this._addZone(z, 'windshield', base * 0.24);
        this._addZone(z, 'roof', base * 0.12);
      } else if (dir === 'right') {
        this._addZone(z, 'rightSide', base * 1.08);
        this._addZone(z, 'suspensionFR', base * 0.72);
        this._addZone(z, 'suspensionRR', base * 0.62);
        this._addZone(z, 'headlightR', base * 0.38);
        this._addZone(z, 'taillightR', base * 0.32);
        this._addZone(z, 'windshield', base * 0.24);
        this._addZone(z, 'roof', base * 0.12);
      }
    }

    _applyMotoZones(z, dir, base) {
      if (dir === 'front') {
        this._addZone(z, 'frontFairing', base * 1.20);
        this._addZone(z, 'fork', base * 0.92);
        this._addZone(z, 'tires', base * 0.45);
        this._addZone(z, 'engine', base * 0.38);
      } else if (dir === 'rear') {
        this._addZone(z, 'tail', base * 1.15);
        this._addZone(z, 'tires', base * 0.55);
        this._addZone(z, 'engine', base * 0.22);
      } else if (dir === 'left') {
        this._addZone(z, 'leftFairing', base * 1.22);
        this._addZone(z, 'fork', base * 0.46);
        this._addZone(z, 'engine', base * 0.44);
        this._addZone(z, 'tires', base * 0.28);
      } else if (dir === 'right') {
        this._addZone(z, 'rightFairing', base * 1.22);
        this._addZone(z, 'fork', base * 0.46);
        this._addZone(z, 'engine', base * 0.44);
        this._addZone(z, 'tires', base * 0.28);
      }
    }

    _getDetachZoneValue(zones, part) {
      if (zones[part] != null) return zones[part];
      /* Map cosmetic spoiler name onto rear aero / rear bumper zones */
      if (part === 'spoiler') {
        return Math.max(zones.aeroRear || 0, zones.rearBumper || 0);
      }
      return 0;
    }

    _recomputeDerived(dmg, profile) {
      const z = dmg.zones;
      const thr = this.gameplayThreshold;

      if (dmg.isBike) {
        const pullR = thresholdPenalty(z.rightFairing, thr, 0.45);
        const pullL = thresholdPenalty(z.leftFairing, thr, 0.45);
        const forkBias = thresholdPenalty(z.fork, thr, 0.35) * (z.rightFairing >= z.leftFairing ? 1 : -1);
        dmg.steeringPull = Math.max(-1, Math.min(1, pullR - pullL + forkBias));

        dmg.powerLoss = thresholdPenalty(z.engine, thr, 0.40);
        dmg.aeroLoss = thresholdPenalty(Math.max(z.frontFairing, z.leftFairing * 0.6, z.rightFairing * 0.6), thr, 0.35);
        dmg.engineHeatBonus = thresholdPenalty(z.engine, thr, 26);

        const tireLoss = thresholdPenalty(z.tires, thr, 0.32);
        const forkLoss = thresholdPenalty(z.fork, thr, 0.22);
        dmg.wheelGripLoss.F = clamp01(Math.max(tireLoss, forkLoss));
        dmg.wheelGripLoss.R = clamp01(tireLoss);

        /* Weighted motorcycle overall score */
        dmg.overall = clamp01(
          z.frontFairing * 0.16 +
          z.leftFairing * 0.15 +
          z.rightFairing * 0.15 +
          z.tail * 0.12 +
          z.fork * 0.17 +
          z.engine * 0.15 +
          z.tires * 0.10
        );
      } else {
        const frontPull = thresholdPenalty(z.suspensionFR, thr, 0.65) - thresholdPenalty(z.suspensionFL, thr, 0.65);
        const rearPull = thresholdPenalty(z.suspensionRR, thr, 0.30) - thresholdPenalty(z.suspensionRL, thr, 0.30);
        dmg.steeringPull = Math.max(-1, Math.min(1, frontPull + rearPull));

        dmg.powerLoss = thresholdPenalty(z.engine, thr, 0.42);
        const aeroWeight = isF1Profile(profile) ? 0.55 : 0.36;
        dmg.aeroLoss = clamp01(
          thresholdPenalty(z.aeroFront, thr, aeroWeight * 0.55) +
          thresholdPenalty(z.aeroRear, thr, aeroWeight * 0.45) +
          thresholdPenalty(z.frontBumper, thr, 0.08)
        );
        dmg.engineHeatBonus = thresholdPenalty(z.engine, thr, 32);

        dmg.wheelGripLoss.FL = thresholdPenalty(z.suspensionFL, thr, 0.40);
        dmg.wheelGripLoss.FR = thresholdPenalty(z.suspensionFR, thr, 0.40);
        dmg.wheelGripLoss.RL = thresholdPenalty(z.suspensionRL, thr, 0.35);
        dmg.wheelGripLoss.RR = thresholdPenalty(z.suspensionRR, thr, 0.35);

        /* Weighted car overall score */
        dmg.overall = clamp01(
          z.frontBumper * 0.10 +
          z.rearBumper * 0.08 +
          z.leftSide * 0.08 +
          z.rightSide * 0.08 +
          z.hood * 0.06 +
          z.roof * 0.03 +
          z.windshield * 0.05 +
          z.engine * 0.16 +
          z.aeroFront * 0.07 +
          z.aeroRear * 0.07 +
          z.suspensionFL * 0.055 +
          z.suspensionFR * 0.055 +
          z.suspensionRL * 0.055 +
          z.suspensionRR * 0.055
        );
      }
    }

    /**
     * Full garage repair: cleanly resets every zone, detached part, handling penalty,
     * wheel grip loss, heat bonus, and impact history without mutating `entity.profile`.
     * @param {object} entity
     * @returns {object|null}
     */
    repair(entity) {
      if (!entity) return null;
      const profile = resolveProfile(entity);
      const isBike = isBikeProfile(profile);

      if (!entity.damage) {
        entity.damage = this.createState(profile);
        return entity.damage;
      }

      const dmg = entity.damage;
      dmg.isBike = isBike;
      dmg.zones = makeZeroZones(isBike);
      dmg.overall = 0;
      dmg.steeringPull = 0;
      dmg.powerLoss = 0;
      dmg.aeroLoss = 0;
      dmg.engineHeatBonus = 0;
      dmg.wheelGripLoss = makeZeroWheelGripLoss(isBike);
      dmg.detachedParts = [];
      dmg.history = [];
      return dmg;
    }

    /**
     * Returns a compact, read-only summary suitable for HUD, garage UI, or tests.
     * @param {object} entity
     * @returns {object|null}
     */
    getSummary(entity) {
      if (!entity || !entity.damage) return null;
      const dmg = entity.damage;
      return {
        overall: dmg.overall,
        isBike: !!dmg.isBike,
        zones: Object.assign({}, dmg.zones),
        steeringPull: dmg.steeringPull,
        powerLoss: dmg.powerLoss,
        aeroLoss: dmg.aeroLoss,
        engineHeatBonus: dmg.engineHeatBonus,
        wheelGripLoss: Object.assign({}, dmg.wheelGripLoss),
        detachedParts: dmg.detachedParts.slice(),
        historyCount: dmg.history.length,
        repairNeeded: dmg.overall > 0.08 || dmg.detachedParts.length > 0
      };
    }
  }

  DamageModel.CAR_ZONES = CAR_ZONES.slice();
  DamageModel.BIKE_ZONES = BIKE_ZONES.slice();

  LD.Damage.DamageModel = DamageModel;
})();
