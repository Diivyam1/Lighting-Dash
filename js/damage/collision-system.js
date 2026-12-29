/* Lighting Dash 3D — Collision, Barrier Response & Anti-Stuck Recovery System.
 *
 * Implements oriented XZ box (2D SAT) + vertical overlap detection for vehicle-to-vehicle
 * collisions and track-boundary barrier impacts using SI-unit impulses, clamped restitution,
 * tangential sliding friction, positional separation, and gentle anti-stuck recovery.
 */
(function () {
  'use strict';

  window.LD = window.LD || {};
  LD.Damage = LD.Damage || {};

  const FALLBACK_BARRIER_HALF_WIDTH = 12.2;
  const FALLBACK_SEVERITY = { LOW_MIN: 1.8, MED_MIN: 9.0, HIGH_MIN: 20.0 };
  const MAX_SAFE_SPEED = 145; /* ~522 km/h clamp to prevent physics explosions */
  const MAX_YAW_RATE = 4.2;

  function getConstants() {
    return (LD.Sim && LD.Sim.CONSTANTS) ? LD.Sim.CONSTANTS : null;
  }

  function getSeverityThresholds() {
    const c = getConstants();
    return (c && c.IMPACT_SEVERITY) ? c.IMPACT_SEVERITY : FALLBACK_SEVERITY;
  }

  function getBarrierHalfWidth() {
    const c = getConstants();
    return (c && c.TRACK && Number.isFinite(c.TRACK.BARRIER_HALF_WIDTH))
      ? c.TRACK.BARRIER_HALF_WIDTH
      : FALLBACK_BARRIER_HALF_WIDTH;
  }

  function clamp(v, lo, hi) {
    if (!Number.isFinite(v)) return 0;
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function safeNum(v, fallback) {
    return Number.isFinite(v) ? v : (fallback || 0);
  }

  function sanitizeBody(body) {
    if (!body) return;
    body.position.x = safeNum(body.position.x, 0);
    body.position.y = safeNum(body.position.y, 0);
    body.position.z = safeNum(body.position.z, 0);
    body.velocity.x = safeNum(body.velocity.x, 0);
    body.velocity.y = safeNum(body.velocity.y, 0);
    body.velocity.z = safeNum(body.velocity.z, 0);
    body.yaw = safeNum(body.yaw, 0);
    body.yawRate = clamp(safeNum(body.yawRate, 0), -MAX_YAW_RATE, MAX_YAW_RATE);

    const speed = Math.hypot(body.velocity.x, body.velocity.y, body.velocity.z);
    if (speed > MAX_SAFE_SPEED) {
      const s = MAX_SAFE_SPEED / speed;
      body.velocity.x *= s;
      body.velocity.y *= s;
      body.velocity.z *= s;
    }
  }

  /**
   * Extracts oriented XZ box axes and half-extents for a vehicle entity.
   * Convention matches CarDynamics/MotoDynamics:
   *   fwd = (sin(yaw), cos(yaw)), right = (cos(yaw), -sin(yaw)).
   */
  function getOBB(entity) {
    const body = entity.body;
    const p = entity.profile || {};
    const he = body.halfExtents || {};
    const halfW = Math.max(0.2, safeNum(he.x, (p.width || 1.8) * 0.5));
    const halfH = Math.max(0.2, safeNum(he.y, (p.height || 1.3) * 0.5));
    const halfL = Math.max(0.3, safeNum(he.z, (p.length || 4.2) * 0.5));
    const sinY = Math.sin(body.yaw);
    const cosY = Math.cos(body.yaw);
    return {
      x: body.position.x,
      y: body.position.y,
      z: body.position.z,
      halfW: halfW,
      halfH: halfH,
      halfL: halfL,
      radius: Math.hypot(halfW, halfL),
      rightX: cosY,
      rightZ: -sinY,
      fwdX: sinY,
      fwdZ: cosY
    };
  }

  /**
   * Computes projected half-extent of an OBB onto a unit XZ axis (ax, az).
   */
  function projectExtent(obb, ax, az) {
    const pr = Math.abs(obb.rightX * ax + obb.rightZ * az) * obb.halfW;
    const pf = Math.abs(obb.fwdX * ax + obb.fwdZ * az) * obb.halfL;
    return pr + pf;
  }

  /**
   * 2D SAT intersection test between two XZ oriented bounding boxes.
   * Returns { nx, nz, depth } where (nx, nz) points from A to B, or null if separated.
   */
  function intersectOBB(a, b) {
    const dx = b.x - a.x;
    const dz = b.z - a.z;

    const axes = [
      [a.rightX, a.rightZ],
      [a.fwdX, a.fwdZ],
      [b.rightX, b.rightZ],
      [b.fwdX, b.fwdZ]
    ];

    let minOverlap = Infinity;
    let bestNx = 0;
    let bestNz = 1;

    for (let i = 0; i < 4; i++) {
      const ax = axes[i][0];
      const az = axes[i][1];
      const dist = dx * ax + dz * az;
      const extA = projectExtent(a, ax, az);
      const extB = projectExtent(b, ax, az);
      const overlap = (extA + extB) - Math.abs(dist);
      if (overlap <= 0) return null;
      if (overlap < minOverlap) {
        minOverlap = overlap;
        const sign = dist >= 0 ? 1 : -1;
        bestNx = ax * sign;
        bestNz = az * sign;
      }
    }

    const len = Math.hypot(bestNx, bestNz);
    if (len < 1e-6) {
      bestNx = 0;
      bestNz = 1;
    } else {
      bestNx /= len;
      bestNz /= len;
    }

    return { nx: bestNx, nz: bestNz, depth: minOverlap };
  }

  /**
   * Clamps a world-space point into the local XZ footprint of an OBB and returns world coords.
   */
  function closestPointOnOBB(obb, wx, wz) {
    const dx = wx - obb.x;
    const dz = wz - obb.z;
    const localR = clamp(dx * obb.rightX + dz * obb.rightZ, -obb.halfW, obb.halfW);
    const localF = clamp(dx * obb.fwdX + dz * obb.fwdZ, -obb.halfL, obb.halfL);
    return {
      x: obb.x + obb.rightX * localR + obb.fwdX * localF,
      z: obb.z + obb.rightZ * localR + obb.fwdZ * localF
    };
  }

  /**
   * Reads approximate throttle input (0..1) from an entity for anti-stuck detection.
   */
  function getEntityThrottle(entity) {
    if (!entity) return 0;
    if (entity.controls && Number.isFinite(entity.controls.throttle)) {
      return entity.controls.throttle;
    }
    if (entity.lastControls && Number.isFinite(entity.lastControls.throttle)) {
      return entity.lastControls.throttle;
    }
    if (entity.dyn) {
      if (Number.isFinite(entity.dyn.throttle)) return entity.dyn.throttle;
      const dt = entity.dyn.drivetrain;
      const p = entity.profile;
      if (dt && p && p.engine && dt.rpm > p.engine.idleRpm * 1.18) {
        return 0.6;
      }
    }
    return 0;
  }

  /**
   * Classifies impact direction relative to a vehicle's local XZ frame.
   * @param {number} localDx - Local right-axis offset from center to contact point (m).
   * @param {number} localDz - Local forward-axis offset from center to contact point (m).
   * @param {number} halfW - Vehicle half-width (m).
   * @param {number} halfL - Vehicle half-length (m).
   * @returns {'front'|'rear'|'left'|'right'}
   */
  function classifyZone(localDx, localDz, halfW, halfL) {
    const w = Math.max(0.1, safeNum(halfW, 0.9));
    const l = Math.max(0.1, safeNum(halfL, 2.0));
    const normX = Math.abs(safeNum(localDx, 0)) / w;
    const normZ = Math.abs(safeNum(localDz, 0)) / l;
    if (normZ >= normX) {
      return localDz >= 0 ? 'front' : 'rear';
    }
    return localDx >= 0 ? 'right' : 'left';
  }

  /**
   * Classifies impact severity from closing speed (m/s) using LD.Sim.CONSTANTS.IMPACT_SEVERITY.
   * @param {number} closingSpeed - Relative closing speed in m/s.
   * @returns {'none'|'low'|'medium'|'high'}
   */
  function classifySeverity(closingSpeed) {
    const thr = getSeverityThresholds();
    const cs = safeNum(closingSpeed, 0);
    if (cs >= thr.HIGH_MIN) return 'high';
    if (cs >= thr.MED_MIN) return 'medium';
    if (cs >= thr.LOW_MIN) return 'low';
    return 'none';
  }

  class CollisionSystem {
    /**
     * @param {object} [options]
     * @param {number} [options.restitution=0.24] - Base restitution clamped to [0.18, 0.32].
     * @param {number} [options.barrierRestitution=0.22] - Barrier bounce factor clamped to [0.18, 0.32].
     * @param {number} [options.slideFriction=0.28] - Post-impact tangential sliding friction coefficient.
     * @param {number} [options.stuckThresholdSec=2.0] - Seconds against barrier before anti-stuck nudge.
     */
    constructor(options) {
      options = options || {};
      this.restitution = clamp(options.restitution != null ? options.restitution : 0.24, 0.18, 0.32);
      this.barrierRestitution = clamp(options.barrierRestitution != null ? options.barrierRestitution : 0.22, 0.18, 0.32);
      this.slideFriction = clamp(options.slideFriction != null ? options.slideFriction : 0.28, 0.05, 0.8);
      this.stuckThresholdSec = Math.max(0.5, safeNum(options.stuckThresholdSec, 2.0));
      this.slop = 0.01;
      this.posCorrectPct = 0.85;
    }

    /**
     * Helper wrapper exposed on CollisionSystem instances.
     */
    classifyZone(localDx, localDz, halfW, halfL) {
      return classifyZone(localDx, localDz, halfW, halfL);
    }

    /**
     * Helper wrapper exposed on CollisionSystem instances.
     */
    classifySeverity(closingSpeed) {
      return classifySeverity(closingSpeed);
    }

    /**
     * Resolves all vehicle-to-vehicle and vehicle-to-barrier collisions for one physics tick.
     * @param {Array<object>} entities - Active vehicle entities from PhysicsWorld.
     * @param {Function} trackQuery - Function `(x, z) => { y, surface, normalY, barrierDist?, barrierNormalX?, barrierNormalZ?, centerOffset? }`.
     * @param {number} dt - Fixed timestep in seconds.
     * @param {Array<object>} [rapierContacts] - Optional contact pair hints from RapierBridge.
     * @returns {Array<object>} Impact events emitted this step.
     */
    resolveAll(entities, trackQuery, dt, rapierContacts) {
      const impacts = [];
      if (!Array.isArray(entities) || entities.length === 0) return impacts;

      const stepDt = clamp(safeNum(dt, 1 / 120), 0, 0.1);
      const count = entities.length;
      const obbs = new Array(count);
      const againstBarrier = new Array(count).fill(false);

      for (let i = 0; i < count; i++) {
        sanitizeBody(entities[i].body);
        obbs[i] = getOBB(entities[i]);
      }

      /* Build quick lookup of any Rapier-flagged contact pairs so we always inspect them. */
      const rapierPairs = new Set();
      if (Array.isArray(rapierContacts)) {
        for (let i = 0; i < rapierContacts.length; i++) {
          const c = rapierContacts[i];
          if (c && c.idA && c.idB) {
            rapierPairs.add(c.idA + '|' + c.idB);
            rapierPairs.add(c.idB + '|' + c.idA);
          }
        }
      }

      /* --- 1. Vehicle-to-vehicle collisions --- */
      for (let i = 0; i < count; i++) {
        const entA = entities[i];
        const bodyA = entA.body;
        const obbA = obbs[i];

        for (let j = i + 1; j < count; j++) {
          const entB = entities[j];
          const bodyB = entB.body;
          const obbB = obbs[j];

          if (bodyA.isStatic && bodyB.isStatic) continue;

          /* Vertical overlap check */
          if (Math.abs(obbA.y - obbB.y) > (obbA.halfH + obbB.halfH)) continue;

          /* Fast bounding radius reject unless Rapier explicitly reported this pair */
          const dx = obbB.x - obbA.x;
          const dz = obbB.z - obbA.z;
          const distSq = dx * dx + dz * dz;
          const radSum = obbA.radius + obbB.radius;
          const rapierHint = rapierPairs.has(entA.id + '|' + entB.id);
          if (distSq > radSum * radSum && !rapierHint) continue;

          const hit = intersectOBB(obbA, obbB);
          if (!hit) continue;

          const ev = this._resolveVehiclePair(entA, obbA, entB, obbB, hit);
          if (ev) impacts.push(ev);

          /* Refresh cached OBB centers after separation */
          obbs[i].x = bodyA.position.x;
          obbs[i].z = bodyA.position.z;
          obbs[j].x = bodyB.position.x;
          obbs[j].z = bodyB.position.z;
        }
      }

      /* --- 2. Vehicle-to-barrier collisions & anti-stuck recovery --- */
      if (typeof trackQuery === 'function') {
        const barrierHalf = getBarrierHalfWidth();

        for (let i = 0; i < count; i++) {
          const ent = entities[i];
          const body = ent.body;
          if (!body || body.isStatic) continue;

          const obb = obbs[i];
          const q = trackQuery(obb.x, obb.z) || {};
          const ev = this._resolveBarrier(ent, obb, q, barrierHalf);
          if (ev) {
            againstBarrier[i] = true;
            if (ev.emit) impacts.push(ev.event);
          }

          /* Anti-stuck recovery */
          if (ent.aiDef && !ent.isPlayer) this._updateAntiStuck(ent, q, againstBarrier[i], barrierHalf, stepDt);
          sanitizeBody(body);
        }
      }

      return impacts;
    }

    _resolveVehiclePair(entA, obbA, entB, obbB, hit) {
      const bodyA = entA.body;
      const bodyB = entB.body;
      const nx = hit.nx;
      const nz = hit.nz;
      const depth = Math.max(0, hit.depth);

      const invMassA = bodyA.isStatic ? 0 : (1 / Math.max(20, safeNum(bodyA.mass, 1000)));
      const invMassB = bodyB.isStatic ? 0 : (1 / Math.max(20, safeNum(bodyB.mass, 1000)));
      const invMassSum = invMassA + invMassB;
      if (invMassSum <= 0) return null;

      /* Contact point estimate lying between both OBB surfaces */
      const ptOnA = closestPointOnOBB(obbA, obbB.x, obbB.z);
      const ptOnB = closestPointOnOBB(obbB, obbA.x, obbA.z);
      const contactX = (ptOnA.x + ptOnB.x) * 0.5;
      const contactZ = (ptOnA.z + ptOnB.z) * 0.5;
      const contactY = (obbA.y + obbB.y) * 0.5;

      /* Positional correction to stop interpenetration */
      const corrMag = Math.max(0, depth - this.slop) * this.posCorrectPct / invMassSum;
      if (corrMag > 0) {
        bodyA.position.x -= nx * corrMag * invMassA;
        bodyA.position.z -= nz * corrMag * invMassA;
        bodyB.position.x += nx * corrMag * invMassB;
        bodyB.position.z += nz * corrMag * invMassB;
      }

      /* Relative velocity along contact normal (normal points A -> B) */
      const rvx = bodyB.velocity.x - bodyA.velocity.x;
      const rvz = bodyB.velocity.z - bodyA.velocity.z;
      const velAlongNormal = rvx * nx + rvz * nz;
      const closingSpeed = Math.max(0, -velAlongNormal);

      let impulseMag = 0;

      if (velAlongNormal < 0) {
        /* Blended restitution strictly within [0.18, 0.32], tapering below 1 m/s to prevent jitter */
        const rawRest = (safeNum(bodyA.restitution, this.restitution) + safeNum(bodyB.restitution, this.restitution)) * 0.5;
        const baseE = clamp(rawRest, 0.18, 0.32);
        const effE = closingSpeed < 1.0 ? baseE * closingSpeed : baseE;

        const maxImpulse = (safeNum(bodyA.mass, 1000) + safeNum(bodyB.mass, 1000)) * 45;
        impulseMag = clamp(-(1 + effE) * velAlongNormal / invMassSum, 0, maxImpulse);

        const ix = nx * impulseMag;
        const iz = nz * impulseMag;
        bodyA.velocity.x -= ix * invMassA;
        bodyA.velocity.z -= iz * invMassA;
        bodyB.velocity.x += ix * invMassB;
        bodyB.velocity.z += iz * invMassB;

        /* Modest off-center yaw deflection for believable PIT / corner-clip physics */
        const rAx = contactX - obbA.x;
        const rAz = contactZ - obbA.z;
        const rBx = contactX - obbB.x;
        const rBz = contactZ - obbB.z;
        const inertiaA = Math.max(120, (entA.profile && entA.profile.inertia && entA.profile.inertia.y) || (bodyA.mass * 1.4));
        const inertiaB = Math.max(120, (entB.profile && entB.profile.inertia && entB.profile.inertia.y) || (bodyB.mass * 1.4));
        const torqueA = rAz * (-ix) - rAx * (-iz);
        const torqueB = rBz * ix - rBx * iz;
        bodyA.yawRate = clamp(bodyA.yawRate + clamp(torqueA / inertiaA, -1.8, 1.8) * 0.25, -MAX_YAW_RATE, MAX_YAW_RATE);
        bodyB.yawRate = clamp(bodyB.yawRate + clamp(torqueB / inertiaB, -1.8, 1.8) * 0.25, -MAX_YAW_RATE, MAX_YAW_RATE);

        /* Post-impact tangential sliding friction */
        const tx = rvx - velAlongNormal * nx;
        const tz = rvz - velAlongNormal * nz;
        const tLen = Math.hypot(tx, tz);
        if (tLen > 1e-4) {
          const ux = tx / tLen;
          const uz = tz / tLen;
          const jt = clamp(-(rvx * ux + rvz * uz) / invMassSum, -this.slideFriction * impulseMag, this.slideFriction * impulseMag);
          bodyA.velocity.x -= ux * jt * invMassA;
          bodyA.velocity.z -= uz * jt * invMassA;
          bodyB.velocity.x += ux * jt * invMassB;
          bodyB.velocity.z += uz * jt * invMassB;
        }
      }

      sanitizeBody(bodyA);
      sanitizeBody(bodyB);

      const severity = classifySeverity(closingSpeed);
      if (severity === 'none') return null;

      /* Compute local impact zones for both vehicles */
      const dAx = contactX - obbA.x;
      const dAz = contactZ - obbA.z;
      const zoneA = classifyZone(
        dAx * obbA.rightX + dAz * obbA.rightZ,
        dAx * obbA.fwdX + dAz * obbA.fwdZ,
        obbA.halfW,
        obbA.halfL
      );

      const dBx = contactX - obbB.x;
      const dBz = contactZ - obbB.z;
      const zoneB = classifyZone(
        dBx * obbB.rightX + dBz * obbB.rightZ,
        dBx * obbB.fwdX + dBz * obbB.fwdZ,
        obbB.halfW,
        obbB.halfL
      );

      return {
        kind: 'vehicle',
        entityA: entA,
        entityB: entB,
        point: { x: contactX, y: contactY, z: contactZ },
        normal: { x: nx, y: 0, z: nz },
        closingSpeed: closingSpeed,
        severity: severity,
        zoneA: zoneA,
        zoneB: zoneB,
        impulseMag: impulseMag
      };
    }

    _resolveBarrier(ent, obb, q, barrierHalf) {
      const body = ent.body;
      const hasBarrierFields = Number.isFinite(q.barrierDist) &&
        Number.isFinite(q.barrierNormalX) &&
        Number.isFinite(q.barrierNormalZ);

      let nx = 0;
      let nz = 0;
      let penetration = 0;

      if (hasBarrierFields) {
        const nLen = Math.hypot(q.barrierNormalX, q.barrierNormalZ);
        if (nLen > 1e-5) {
          nx = q.barrierNormalX / nLen;
          nz = q.barrierNormalZ / nLen;
        }
        const extProj = projectExtent(obb, nx, nz);
        /* barrierDist is signed clearance from vehicle center to barrier wall */
        penetration = extProj - q.barrierDist;
      } else if (Number.isFinite(q.centerOffset)) {
        const extProj = projectExtent(obb, 1, 0);
        const absOff = Math.abs(q.centerOffset);
        if (absOff + extProj > barrierHalf) {
          penetration = (absOff + extProj) - barrierHalf;
          /* Default inward normal along X pointing toward track centerline */
          nx = q.centerOffset >= 0 ? -1 : 1;
          nz = 0;
          if (Number.isFinite(q.barrierNormalX) && Number.isFinite(q.barrierNormalZ)) {
            const nLen = Math.hypot(q.barrierNormalX, q.barrierNormalZ);
            if (nLen > 1e-5) {
              nx = q.barrierNormalX / nLen;
              nz = q.barrierNormalZ / nLen;
            }
          }
        }
      } else {
        return null;
      }

      if (penetration <= 0 || (nx === 0 && nz === 0)) return null;

      /* Contact point on the vehicle hull facing the barrier (opposite inward normal) */
      const extProj = projectExtent(obb, nx, nz);
      const contactX = obb.x - nx * extProj;
      const contactZ = obb.z - nz * extProj;
      const contactY = obb.y;

      /* Push vehicle cleanly back inside the barrier */
      const corr = Math.max(0, penetration);
      body.position.x += nx * corr;
      body.position.z += nz * corr;

      /* Velocity along inward normal: negative means moving into the barrier */
      const vn = body.velocity.x * nx + body.velocity.z * nz;
      const closingSpeed = Math.max(0, -vn);
      let impulseMag = 0;

      if (vn < 0) {
        const mass = Math.max(20, safeNum(body.mass, 1000));
        const baseE = this.barrierRestitution;
        const effE = closingSpeed < 1.0 ? baseE * closingSpeed : baseE;
        const maxImpulse = mass * 50;
        impulseMag = clamp(-(1 + effE) * vn * mass, 0, maxImpulse);

        body.velocity.x += (nx * impulseMag) / mass;
        body.velocity.z += (nz * impulseMag) / mass;

        /* Tangential wall-scrape sliding friction */
        const vtX = body.velocity.x - (body.velocity.x * nx + body.velocity.z * nz) * nx;
        const vtZ = body.velocity.z - (body.velocity.x * nx + body.velocity.z * nz) * nz;
        const vtLen = Math.hypot(vtX, vtZ);
        if (vtLen > 1e-4) {
          const ux = vtX / vtLen;
          const uz = vtZ / vtLen;
          const jt = clamp(-vtLen * mass, -this.slideFriction * impulseMag, this.slideFriction * impulseMag);
          body.velocity.x += (ux * jt) / mass;
          body.velocity.z += (uz * jt) / mass;
        }

        /* Slight yaw straightening damp so cars slide along walls cleanly */
        body.yawRate *= 0.65;
      }

      sanitizeBody(body);

      const severity = classifySeverity(closingSpeed);
      if (severity === 'none') {
        return { emit: false, event: null };
      }

      const dX = contactX - obb.x;
      const dZ = contactZ - obb.z;
      const zoneA = classifyZone(
        dX * obb.rightX + dZ * obb.rightZ,
        dX * obb.fwdX + dZ * obb.fwdZ,
        obb.halfW,
        obb.halfL
      );

      return {
        emit: true,
        event: {
          kind: 'barrier',
          entityA: ent,
          entityB: null,
          point: { x: contactX, y: contactY, z: contactZ },
          normal: { x: nx, y: 0, z: nz },
          closingSpeed: closingSpeed,
          severity: severity,
          zoneA: zoneA,
          zoneB: null,
          impulseMag: impulseMag
        }
      };
    }

    _updateAntiStuck(ent, q, isAgainstBarrier, barrierHalf, dt) {
      const body = ent.body;
      const speed = Math.hypot(body.velocity.x, body.velocity.z);
      const throttle = getEntityThrottle(ent);
      const nearWall = isAgainstBarrier ||
        (Number.isFinite(q.barrierDist) && q.barrierDist < 1.6) ||
        (Number.isFinite(q.centerOffset) && Math.abs(q.centerOffset) > barrierHalf - 1.6);

      if (nearWall && speed < 1.2 && throttle > 0.2) {
        ent.stuckTimer = safeNum(ent.stuckTimer, 0) + dt;
        if (ent.stuckTimer > this.stuckThresholdSec) {
          let nx = 0;
          let nz = 0;
          if (Number.isFinite(q.barrierNormalX) && Number.isFinite(q.barrierNormalZ)) {
            const len = Math.hypot(q.barrierNormalX, q.barrierNormalZ);
            if (len > 1e-5) {
              nx = q.barrierNormalX / len;
              nz = q.barrierNormalZ / len;
            }
          } else if (Number.isFinite(q.centerOffset) && q.centerOffset !== 0) {
            nx = q.centerOffset > 0 ? -1 : 1;
            nz = 0;
          }

          if (nx !== 0 || nz !== 0) {
            /* Gentle nudge back toward track centerline */
            const nudgeDist = Math.min(0.65, 2.5 * dt);
            body.position.x += nx * nudgeDist;
            body.position.z += nz * nudgeDist;
            body.velocity.x += nx * 1.4;
            body.velocity.z += nz * 1.4;
            body.yawRate *= 0.5;
          }
          if (ent.stuckTimer > this.stuckThresholdSec + 0.6) {
            ent.stuckTimer = 0;
          }
        }
      } else {
        ent.stuckTimer = Math.max(0, safeNum(ent.stuckTimer, 0) - dt * 2.0);
      }
    }
  }

  CollisionSystem.classifyZone = classifyZone;
  CollisionSystem.classifySeverity = classifySeverity;

  LD.Damage.CollisionSystem = CollisionSystem;
})();
