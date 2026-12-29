/* Lighting Dash 3D — fixed-timestep physics world decoupling simulation from rendering. */
(function () {
  'use strict';

  window.LD = window.LD || {};
  LD.Sim = LD.Sim || {};

  const C = LD.Sim.CONSTANTS;
  const Vehicles = LD.Sim.VEHICLES;
  const CarDyn = LD.Sim.CarDynamics;
  const MotoDyn = LD.Sim.MotoDynamics;

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  class PhysicsWorld {
    constructor(options) {
      options = options || {};
      this.bridge = new LD.Sim.RapierBridge();
      this.accumulator = 0;
      this.fixedDt = options.fixedDt || C.FIXED_DT;
      this.simTime = 0;
      this.entities = [];
      this.entityMap = new Map();
      this.collisionSystem = options.collisionSystem || null;
      this.damageModel = options.damageModel || null;
      this.trackQuery = options.trackQuery || function () { return { y: 0, surface: 'asphalt', normalY: 1 }; };
      this.trackLengthM = options.trackLengthM || 1800;
      this.onImpact = options.onImpact || null;
      this.onTick = options.onTick || null;
      this.stepCount = 0;
    }

    async initRapier(url) {
      return this.bridge.tryInitRapier(url);
    }

    clear() {
      this.entities.forEach((e) => this.bridge.removeBody(e.id));
      this.entities = [];
      this.entityMap.clear();
      this.accumulator = 0;
      this.simTime = 0;
      this.stepCount = 0;
    }

    spawnVehicle(opts) {
      const profile = Vehicles.get(opts.vehicleId);
      const isBike = profile.type === 'bike';
      /* Ride height: place the body so the suspension rays hit the ground with
       * a small initial compression. Spawning at height*0.5 left the wheels
       * above their ray length on some tracks, so cars had zero grip. */
      const susp = profile.suspension || {};
      const restLen = susp.restLength || 0.34;
      const travel = susp.travel || 0.16;
      const wheelRadius = profile.wheelRadius || 0.33;
      const initialComp = Math.min(0.06, travel * 0.4);
      const rideOffset = Math.max(0.2, restLen + wheelRadius - initialComp - 0.08);
      const body = this.bridge.addBody({
        id: opts.id,
        mass: profile.totalMass || profile.mass,
        halfExtents: { x: profile.width * 0.5, y: profile.height * 0.5, z: profile.length * 0.5 },
        x: opts.x || 0,
        y: (opts.y || 0) + rideOffset,
        z: opts.z || 0,
        yaw: opts.yaw || 0
      });

      const dynState = isBike ? MotoDyn.createMotoState(profile) : CarDyn.createCarState(profile);
      const damageState = this.damageModel ? this.damageModel.createState(profile) : null;
      dynState.damageState = damageState;

      const entity = {
        id: opts.id,
        name: opts.name || profile.name,
        isPlayer: !!opts.isPlayer,
        vehicleId: profile.id,
        profile: profile,
        isBike: isBike,
        rideOffset: rideOffset,
        body: body,
        dyn: dynState,
        damage: damageState,
        prevPose: { x: body.position.x, y: body.position.y, z: body.position.z, yaw: body.yaw, pitch: 0, roll: 0 },
        currPose: { x: body.position.x, y: body.position.y, z: body.position.z, yaw: body.yaw, pitch: 0, roll: 0 },
        progress: { s: opts.s || 0, lap: 0, dist: 0, lapStart: 0, bestLap: null, lastLap: null, finished: false, finishTime: null },
        stuckTimer: 0
      };
      Object.defineProperty(entity,'isPlayer',{value:!!opts.isPlayer,writable:false,configurable:false});
      this.entities.push(entity);
      this.entityMap.set(entity.id, entity);
      return entity;
    }

    /**
     * Advances physics using fixed-timestep accumulator so rendering frame rate
     * never alters handling, braking distances or collision stability.
     */
    advance(frameDt, controlsProvider) {
      const clampedDt = clamp(frameDt, 0, C.MAX_FRAME_DT);
      this.accumulator += clampedDt;
      let steps = 0;

      while (this.accumulator + 1e-12 >= this.fixedDt && steps < C.MAX_SUBSTEPS) {
        this._stepOnce(this.fixedDt, controlsProvider);
        this.accumulator -= this.fixedDt;
        steps++;
      }
      this.accumulator = Math.max(0,this.accumulator);
      if (steps >= C.MAX_SUBSTEPS) this.accumulator %= this.fixedDt;

      const alpha = clamp(this.accumulator / this.fixedDt, 0, 1);
      return { steps: steps, alpha: alpha };
    }

    _stepOnce(dt, controlsProvider) {
      this.simTime += dt;
      this.stepCount++;

      for (let i = 0; i < this.entities.length; i++) {
        const e = this.entities[i];
        e.prevPose.x = e.body.position.x;
        e.prevPose.y = e.body.position.y;
        e.prevPose.z = e.body.position.z;
        e.prevPose.yaw = e.body.yaw;
        e.prevPose.pitch = e.body.pitch;
        e.prevPose.roll = e.body.roll;

        // Follow the local road plane before casting the suspension rays.
        const ground = this.trackQuery(e.body.position.x,e.body.position.z);
        if (ground && Number.isFinite(ground.grade)) {
          e.body.position.y=ground.y+e.rideOffset;
          e.body.slopeX=ground.grade*ground.tangentX;
          e.body.slopeZ=ground.grade*ground.tangentZ;
          e.roadPitch=-Math.atan(e.body.slopeX*Math.sin(e.body.yaw)+e.body.slopeZ*Math.cos(e.body.yaw));
        }
        const ctrl = controlsProvider ? controlsProvider(e, dt) : {};
        if (e.isBike) {
          MotoDyn.stepMoto(e.dyn, e.body, e.profile, ctrl, this.bridge, this.trackQuery, dt);
        } else {
          CarDyn.stepCar(e.dyn, e.body, e.profile, ctrl, this.bridge, this.trackQuery, dt);
        }
      }

      /* Step rigid-body bridge & gather any Rapier contact triggers */
      const rapierContacts = this.bridge.step(dt, this.trackQuery);

      /* Terrain following: hold every vehicle at its suspension ride height
       * above the track surface so wheels keep their raycasts on hills. */
      for (let i = 0; i < this.entities.length; i++) {
        const e = this.entities[i];
        const gq = this.trackQuery(e.body.position.x, e.body.position.z);
        if (gq && isFinite(gq.y)) {
          const targetY = gq.y + (e.rideOffset != null ? e.rideOffset : 0.5);
          e.body.position.y += (targetY - e.body.position.y) * Math.min(1, dt * 22);
          if (e.body.velocity.y) e.body.velocity.y = 0;
        }
      }

      /* Resolve vehicle-to-vehicle and barrier collisions with mass/velocity responses */
      if (this.collisionSystem) {
        const impacts = this.collisionSystem.resolveAll(this.entities, this.trackQuery, dt, rapierContacts);
        for (let i = 0; i < impacts.length; i++) {
          const imp = impacts[i];
          if (this.damageModel) {
            if (imp.entityA) this.damageModel.applyImpact(imp.entityA, imp);
            if (imp.entityB) this.damageModel.applyImpact(imp.entityB, imp);
          }
          /* Trigger non-graphic motorcycle fall on heavy side/barrier impact */
          if (imp.severity === 'high') {
            [imp.entityA, imp.entityB].forEach((ent) => {
              if (ent && ent.isBike && !ent.dyn.fallen) {
                MotoDyn.triggerFall(ent.dyn, imp.normal.x >= 0 ? 1 : -1, 1.5);
              }
            });
          }
          if (this.onImpact) this.onImpact(imp);
        }
      }

      /* Update anti-stuck recovery and interpolated pose snapshots */
      for (let i = 0; i < this.entities.length; i++) {
        const e = this.entities[i];
        e.currPose.x = e.body.position.x;
        e.currPose.y = e.body.position.y;
        e.currPose.z = e.body.position.z;
        e.currPose.yaw = e.body.yaw;
        e.currPose.pitch = e.body.pitch;
        e.currPose.roll = e.body.roll;
        if (this.onTick) this.onTick(e, dt);
      }
    }

    /**
     * Returns render-interpolated pose so 60/120/144 Hz monitors stay butter smooth.
     */
    getInterpolatedPose(entity, alpha) {
      const a = entity.prevPose;
      const b = entity.currPose;
      return {
        x: a.x + (b.x - a.x) * alpha,
        y: a.y + (b.y - a.y) * alpha,
        z: a.z + (b.z - a.z) * alpha,
        yaw: a.yaw + (b.yaw - a.yaw) * alpha,
        pitch: a.pitch + (b.pitch - a.pitch) * alpha + (entity.roadPitch || 0),
        roll: a.roll + (b.roll - a.roll) * alpha
      };
    }

    /**
     * Builds a unified telemetry snapshot used by both the 3D cockpit and the 2D HUD.
     * Every number comes directly from live physics state.
     */
    getTelemetry(entity, raceState) {
      const d = entity.dyn;
      const dt = d.drivetrain;
      const p = entity.profile;
      const speedMs = d.forwardSpeedMs || 0;
      const speedAbsMs = Math.abs(d.speedMs || 0);
      const gearLabel = dt.gear === -1 ? 'R' : (dt.gear === 0 ? 'N' : String(dt.gear));
      const dmg = entity.damage;
      const avgTireTemp = d.wheels.reduce((acc, w) => acc + w.tempC, 0) / Math.max(1, d.wheels.length);
      const avgTireWear = d.wheels.reduce((acc, w) => acc + w.wear, 0) / Math.max(1, d.wheels.length);

      return {
        vehicleId: p.id,
        vehicleName: p.name,
        category: p.category,
        type: p.type,
        drivetrain: p.drivetrain,
        speedMs: speedAbsMs,
        signedSpeedMs: speedMs,
        speedKmh: speedAbsMs * C.MS_TO_KMH,
        speedMph: speedAbsMs * C.MS_TO_MPH,
        rpm: dt.rpm,
        redlineRpm: p.engine.redlineRpm,
        rpmFrac: clamp(dt.rpm / p.engine.redlineRpm, 0, 1.05),
        gear: dt.gear,
        gearLabel: gearLabel,
        boost: p.engine.turbo ? {pressure:dt.boostPressure, active:dt.overboost, cooling:dt.cooling} : null,
        shiftLight: dt.shiftLight,
        overRev: dt.overRev,
        limiterCut: dt.limiterCut,
        clutch: dt.clutch,
        steerAngle: d.steerAngle,
        leanDeg: d.leanDeg || 0,
        maxLeanDeg: p.bike ? p.bike.maxLeanDeg : 0,
        wheelieDeg: d.wheelieDeg || 0,
        absActive: !!d.absActive,
        tcActive: !!d.tcActive,
        antiWheelieActive: !!d.antiWheelieActive,
        handbrakeActive: !!d.handbrakeActive,
        offroad: !!d.offroad,
        fallen: !!d.fallen,
        drsAvailable: !!p.aero.drsAvailable,
        drsActive: !!d.drsActive,
        ersEnabled: !!p.energy.ers,
        ersSoC: dt.ersSoC,
        ersMode: dt.ersMode,
        ersDeployingKw: dt.ersDeployingKw,
        ersRegenKw: dt.ersRegenKw,
        nitroAllowed: raceState && raceState.ruleset === C.RULESET.ARCADE && p.nitroAllowedInArcade !== false,
        nitro: dt.nitro,
        nitroActive: dt.nitroActive,
        fuelLiters: dt.fuelLiters,
        fuelMaxLiters: p.energy.fuelLiters,
        fuelPct: clamp(dt.fuelLiters / Math.max(1, p.energy.fuelLiters), 0, 1),
        engineTempC: 88 + clamp((dt.rpm / p.engine.redlineRpm) * 18, 0, 22) + (dmg ? dmg.engineHeatBonus || 0 : 0),
        tireSimActive: !!d.tireSimActive,
        tireTempC: avgTireTemp,
        tireOptimalTempC: p.tire.optimalTempC || 88,
        tireWear: avgTireWear,
        wheels: d.wheels.map((w) => ({
          id: w.id,
          tempC: w.tempC,
          wear: w.wear,
          slipRatio: w.slipRatio,
          skid: w.skidIntensity,
          locked: w.locked,
          spinning: w.spinning
        })),
        damage: dmg ? {
          overall: dmg.overall,
          zones: dmg.zones,
          repairNeeded: dmg.overall > 0.08
        } : null,
        warnings: {
          shift: dt.shiftLight > 0.86,
          overRev: !!dt.overRev,
          engine: !!(dmg && (dmg.zones.engine || 0) > 0.35),
          lowFuel: dt.fuelLiters < p.energy.fuelLiters * 0.14,
          lowErs: !!(p.energy.ers && dt.ersSoC < 0.15),
          abs: !!d.absActive,
          tc: !!d.tcActive,
          offroad: !!d.offroad,
          lean: !!(p.bike && Math.abs(d.leanDeg || 0) > p.bike.maxLeanDeg * 0.88),
          drs: !!(p.aero.drsAvailable && speedMs > 38 && !d.drsActive),
          fallen: !!d.fallen
        },
        race: raceState || {}
      };
    }
  }

  LD.Sim.PhysicsWorld = PhysicsWorld;
})();
