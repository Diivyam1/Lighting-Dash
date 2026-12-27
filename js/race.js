/* Lighting Dash — race logic: engine, gearbox and brake physics, rivals, laps, collisions. */
(function () {
  'use strict';

  const C = LD.CONFIG;
  const U = LD.Utils;
  const UNIT_K = C.speedKmhDivisor * 3.6; /* game units per metre per second */

  LD.Game = class {
    constructor(renderer, audio) {
      this.renderer = renderer;
      this.audio = audio;
      this.phase = 'menu';
      this.paused = false;
      this.track = null;
      this.racers = [];
      this.player = null;
      this.vehicleKey = C.carModels[0];
      this.circuitIndex = 0;
      this.time = 0;
      this.clock = 0;
      this.countdown = 0;
      this.goTimer = 0;
      this.collisionGrace = 0;
      this.raceLength = 0;
      this.laps = C.laps;
      this.rank = 1;
      this.finalStandings = null;
      this.finalPlace = 1;
      this.shake = 0;
      this.bgOffset = 0;
      this.onEvent = null;
      this._attractBg = 0;
      this._trackCache = {};
    }

    emit(type, data) {
      if (this.onEvent) this.onEvent(type, data || {});
    }

    trackFor(circuitIndex) {
      const def = LD.CONFIG.tracks[circuitIndex] || LD.CONFIG.tracks[0];
      if (!this._trackCache[def.id]) this._trackCache[def.id] = LD.Track.build(def);
      return this._trackCache[def.id];
    }

    findSegment(z) {
      const SL = C.segmentLength;
      const segs = this.track.segments;
      const i = Math.floor(U.mod(z, this.track.length) / SL) % segs.length;
      return segs[i];
    }

    /* Menu background: a camera cruise around the selected circuit. */
    showAttract(circuitIndex) {
      this.circuitIndex = circuitIndex;
      this.track = this.trackFor(circuitIndex);
      this.renderer.setTrack(this.track);
      this.phase = 'menu';
      this.paused = false;
    }

    attractState(z, vehicleKey, dt) {
      const model = C.vehicles[vehicleKey] || C.vehicles[C.carModels[0]];
      const seg = this.findSegment(z);
      this._attractBg += seg.curve * 0.5 * dt * 55;
      return {
        position: z,
        playerX: Math.sin(z * 0.0007) * 0.35,
        speedPct: 0.58,
        speed: model.maxSpeedKmh * C.speedKmhDivisor * 0.58,
        steer: Math.sin(z * 0.0012) * 0.55,
        boosting: false,
        offroad: false,
        vehicleType: model.type,
        style: model.style,
        colors: model.colors,
        cameraHeight: model.cameraHeight,
        racers: [],
        bgOffset: this._attractBg,
        shake: 0,
        time: z * 0.0006
      };
    }

    startRace(circuitIndex, modelId) {
      if (!C.vehicles[modelId]) modelId = C.carModels[0];
      this.circuitIndex = circuitIndex;
      this.vehicleKey = modelId;
      this.track = this.trackFor(circuitIndex);
      this.renderer.setTrack(this.track);
      this.laps = C.laps;
      this.raceLength = this.laps * this.track.length;
      this.time = 0;
      this.clock = 0;
      this.countdown = 3.0;
      this.goTimer = 0;
      this.collisionGrace = C.startGrace;
      this.rank = C.playerGridSlot + 1;
      this.shake = 0;
      this.bgOffset = 0;
      this.paused = false;
      this.finalStandings = null;
      this.phase = 'countdown';

      const grid = C.gridOffsets;
      const playerSlot = C.playerGridSlot;
      const model = C.vehicles[modelId];

      this.player = {
        isPlayer: true,
        name: 'YOU',
        vehicle: model.type,
        modelId: modelId,
        spriteKey: null,
        startSlot: playerSlot,
        dist: 0,
        z: 0,
        offsetX: grid[playerSlot],
        speed: 0,
        speedPct: 0,
        steer: 0,
        gear: 0,
        rpm: model.idleRpm,
        shiftTimer: 0,
        reverseTimer: 0,
        lapCount: 0,
        lapStart: 0,
        lapTimes: [],
        bestLap: null,
        lastLap: null,
        finished: false,
        finishTime: null,
        finishOrder: null,
        boost: 1,
        boosting: false,
        offroad: false,
        hitHalf: model.hitHalf,
        hitLong: model.hitLong,
        worldWidth: model.worldWidth,
        maxSpeed: model.maxSpeed
      };

      this.racers = [this.player];
      let aiSlot = 0;
      for (let i = 0; i < C.ai.length; i++) {
        const def = C.ai[i];
        while (aiSlot === playerSlot) aiSlot++;
        const am = C.vehicles[def.model] || C.vehicles[C.carModels[0]];
        this.racers.push({
          isPlayer: false,
          name: def.name,
          vehicle: am.type,
          modelId: def.model,
          spriteKey: 'ai-' + i,
          startSlot: aiSlot,
          dist: 0,
          z: 0,
          offsetX: grid[aiSlot] !== undefined ? grid[aiSlot] : 0,
          speed: 0,
          lapCount: 0,
          lapStart: 0,
          bestLap: null,
          lastLap: null,
          finished: false,
          finishTime: null,
          finishOrder: null,
          hitHalf: am.hitHalf,
          hitLong: am.hitLong,
          worldWidth: am.worldWidth,
          maxSpeed: am.maxSpeed,
          aiAccel: am.aiAccel,
          aiBrake: am.aiBrake,
          skill: def.skill,
          lane: def.lane,
          seed: i * 1.7 + 0.5,
          wobble: 0.6 + i * 0.13
        });
        aiSlot++;
      }
    }

    update(dt, input) {
      if (this.paused || !this.track) return;
      if (this.phase === 'menu' || this.phase === 'results') return;
      input = input || {};
      dt = Math.min(dt, 0.05);
      this.clock += dt;

      if (this.phase === 'countdown') {
        const p = this.player;
        const model = C.vehicles[this.vehicleKey];
        /* Blip the throttle to rev the engine on the grid. */
        p.gear = 0;
        p.shiftTimer = 0;
        p.speed = 0;
        p.speedPct = 0;
        p.rpm = model.idleRpm + (input.accelerate ? 0.78 : 0) * (model.launchRpm - model.idleRpm);
        const before = Math.ceil(this.countdown);
        this.countdown -= dt;
        const after = Math.ceil(this.countdown);
        if (after !== before && after > 0) this.emit('tick', { n: after });
        if (this.countdown <= 0) {
          this.phase = 'racing';
          this.goTimer = 0.9;
          this.rank = this.computeRank();
          this.audio.beep(880, 0.35, 'square', 0.2);
          this.emit('go');
        }
        return;
      }

      this.time += dt;
      if (this.goTimer > 0) this.goTimer -= dt;
      if (this.collisionGrace > 0) this.collisionGrace -= dt;
      this.shake = Math.max(0, this.shake - dt * 3.5);

      if (this.phase === 'finished') {
        const p = this.player;
        const model = C.vehicles[this.vehicleKey];
        p.speed = Math.max(0, p.speed - 6500 * dt);
        p.speedPct = p.speed / model.maxSpeed;
        p.rpm = Math.max(model.idleRpm, p.rpm - dt * 5000);
        p.boosting = false;
        p.dist += p.speed * dt;
        p.z = U.mod(p.dist, this.track.length);
        p.steer += (0 - p.steer) * Math.min(1, dt * 5);
        this.updateAI(dt);
        this.updateBg(dt);
        return;
      }

      this.updatePlayer(dt, input);
      this.updateAI(dt);
      this.resolveCollisions();
      this.updateRanking();
      this.updateBg(dt);
    }

    updateBg(dt) {
      const p = this.player;
      if (!p) return;
      const model = C.vehicles[this.vehicleKey];
      const speedPct = U.clamp(Math.abs(p.speed) / model.maxSpeed, 0, 1);
      const seg = this.findSegment(p.z);
      this.bgOffset += seg.curve * speedPct * dt * 60;
    }

    /* ---------- Player physics ---------- */
    updatePlayer(dt, input) {
      const model = C.vehicles[this.vehicleKey];
      const p = this.player;
      const L = this.track.length;
      const seg = this.findSegment(p.z);
      const throttle = !!input.accelerate;
      const braking = !!input.brake;

      /* v is signed speed in metres per second (negative while reversing). */
      let v = p.speed / UNIT_K;

      /* Nitro tank: needs throttle and a forward gear. */
      const wantBoost = !!input.boost && p.boost > 0.01 && throttle && p.gear >= 0;
      if (wantBoost && !p.boosting) this.audio.boost();
      p.boosting = wantBoost;
      if (p.boosting) p.boost = Math.max(0, p.boost - dt * 0.3);
      else p.boost = Math.min(1, p.boost + dt * 0.05);

      if (p.shiftTimer > 0) p.shiftTimer -= dt;

      const revLimit = p.boosting
        ? model.redlineRpm * (model.boostKmh / model.maxSpeedKmh)
        : model.redlineRpm;

      /* Gas pedal leaves reverse gear. */
      if (p.gear === -1 && throttle) p.gear = 0;

      let a = 0; /* acceleration forward, m/s^2 */
      const moving = Math.abs(v) > 0.12;
      const dir = moving ? Math.sign(v) : 0;
      const offroad = Math.abs(p.offsetX) > 1;

      if (p.gear === -1) {
        /* Reverse gear: the brake pedal drives backwards, up to a slow limit. */
        p.rpm = model.idleRpm + (braking ? 700 : 0);
        if (braking && -v < model.reverseMaxMs) {
          a -= model.reverseForce / model.mass;
        }
      } else {
        const gears = model.gearRatios.length;
        if (p.gear < 0 || p.gear >= gears) p.gear = 0;
        const wheelRpm = Math.abs(v) / model.wheelRadius * 60 / (2 * Math.PI);
        let gear = p.gear;
        let rpmNow = wheelRpm * model.gearRatios[gear] * model.finalDrive;

        /* Automatic gearbox with a short torque cut on every upshift. */
        if (p.shiftTimer <= 0) {
          if (rpmNow > revLimit * 0.94 && gear < gears - 1 && v > 1) {
            p.gear = gear + 1;
            p.shiftTimer = model.shiftTime;
            this.emit('shift', { gear: p.gear + 1, up: true });
            gear = p.gear;
            rpmNow = wheelRpm * model.gearRatios[gear] * model.finalDrive;
          } else if (gear > 0) {
            const lowerRpm = wheelRpm * model.gearRatios[gear - 1] * model.finalDrive;
            if (rpmNow < revLimit * 0.45 && lowerRpm < revLimit * 0.80) {
              p.gear = gear - 1;
              gear = p.gear;
              rpmNow = wheelRpm * model.gearRatios[gear] * model.finalDrive;
            }
          }
        }
        gear = p.gear;

        /* Engine speed: clutch slip on launch, idle floor at rest. */
        let rpm;
        if (v < 4.5 && gear === 0) {
          rpm = Math.max(rpmNow, model.idleRpm + (throttle ? 1 : 0) * (model.launchRpm - model.idleRpm));
        } else {
          rpm = Math.max(rpmNow, model.idleRpm);
        }
        if (rpm > revLimit) rpm = revLimit;
        p.rpm = rpm;

        /* Torque curve: strong mid range, softer at very low and very high rpm. */
        const rn = U.clamp((rpm - model.idleRpm) / (revLimit - model.idleRpm), 0, 1);
        const peak = model.peakFrac;
        const spread = rn > peak ? (1 - peak) : peak;
        const torque = U.clamp(1 - 0.30 * Math.pow((rn - peak) / spread, 2), 0.55, 1);

        /* Drive force = power / speed, limited by tyre grip and engine red line. */
        if (throttle && p.shiftTimer <= 0 && rpm < revLimit * 0.998) {
          const boostMul = p.boosting ? 1.5 : 1;
          const gripFactor = offroad ? model.offroadGrip : 1;
          let drive = model.power * boostMul * torque / Math.max(Math.abs(v), 3.5);
          drive = Math.min(drive, model.traction * model.mass * C.gravity);
          drive *= gripFactor;
          a += drive / model.mass;
        }

        /* Engine braking when the gas is released. */
        if (!throttle && v > 0.5) {
          a -= (model.engineBrake / model.mass) * (0.35 + 0.65 * torque) * (gear > 0 ? 1.35 : 1);
        }

        /* Brakes. When stopped, holding the brake selects reverse. */
        if (braking) {
          if (Math.abs(v) > 0.5) {
            a -= dir * (model.brakeForce / model.mass);
          } else {
            p.reverseTimer += dt;
            if (p.reverseTimer > 0.15 && !throttle) {
              p.gear = -1;
              p.reverseTimer = 0;
              v = 0;
            }
          }
        } else {
          p.reverseTimer = 0;
        }
      }

      /* Drag, rolling resistance and grass always fight motion. */
      if (moving) {
        a -= (model.drag * v * Math.abs(v)) / model.mass;
        a -= (model.roll * dir) / model.mass;
        if (offroad) a -= dir * 2.2;
      }

      v += a * dt;

      /* Stop cleanly instead of creeping. */
      if (p.gear >= 0 && Math.abs(v) < 0.12 && !throttle) v = 0;
      if (p.gear === -1) {
        v = Math.min(0, v);
        if (v < -model.reverseMaxMs) v = -model.reverseMaxMs;
        if (!braking && v > -0.25) v = 0;
      }

      p.speed = v * UNIT_K;
      const signedPct = v / model.maxSpeedMs;
      const speedPct = Math.abs(signedPct);
      p.speedPct = speedPct;

      /* Steering: light at low speed, heavier at high speed, reversed in reverse. */
      const steerInput = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      p.steer += (steerInput - p.steer) * Math.min(1, dt * 8);
      const dirSign = p.gear === -1 || v < 0 ? -1 : 1;
      p.offsetX += p.steer * dt * model.steer * Math.min(1, speedPct) * dirSign;
      /* Curves push the car outward; speed makes the push much stronger. */
      p.offsetX -= dt * model.steer * signedPct * Math.abs(signedPct) * seg.curve * model.centrifugal;
      p.offsetX = U.clamp(p.offsetX, -2.4, 2.4);

      if (offroad && speedPct > 0.12) this.shake = Math.max(this.shake, 0.3 * Math.min(1, speedPct));
      p.offroad = offroad;

      /* Move along the circuit. Reverse rolls back, but not behind the grid. */
      p.dist = Math.max(0, p.dist + p.speed * dt);
      p.z = U.mod(p.dist, L);

      /* Lap timing. */
      const newLap = Math.floor(p.dist / L);
      if (newLap > p.lapCount) {
        p.lapCount = newLap;
        const lapTime = this.time - p.lapStart;
        p.lapStart = this.time;
        if (newLap <= this.laps) {
          p.lapTimes.push(lapTime);
          p.lastLap = lapTime;
          const best = p.bestLap == null || lapTime < p.bestLap;
          if (best) p.bestLap = lapTime;
          this.emit('lap', { lap: Math.min(newLap, this.laps), lapTime: lapTime, best: best, final: newLap >= this.laps });
        }
      }

      if (!p.finished && p.dist >= this.raceLength) {
        p.finished = true;
        p.finishTime = this.time;
        this.finishRace();
      }
    }

    /* ---------- Rival AI ---------- */
    updateAI(dt) {
      const L = this.track.length;
      const SL = C.segmentLength;
      const racers = this.racers;
      const pm = C.vehicles[this.vehicleKey];
      for (let i = 0; i < racers.length; i++) {
        const r = racers[i];
        if (r.isPlayer) continue;
        const seg = this.findSegment(r.z);
        const look = this.findSegment(r.z + 20 * SL);
        const curveAbs = Math.abs(seg.curve) * 0.5 + Math.abs(look.curve) * 0.5;

        /* Rivals scale to the player's machine so every race stays close. */
        const baseTop = Math.min(r.maxSpeed, pm.maxSpeed);
        let target = baseTop * r.skill * (1 - Math.min(0.3, curveAbs * 0.05));

        if (!r.finished && this.player) {
          const gap = this.player.dist - r.dist;
          target *= 1 + U.clamp(gap / 70000, -0.06, 0.08);
        }
        if (r.finished) target *= 0.55;
        if (Math.abs(r.offsetX) > 1) target *= 0.55;

        /* Pick a lane, moved by a slow weave. */
        let desired = r.lane + Math.sin(this.time * r.wobble + r.seed) * 0.16;
        for (let j = 0; j < racers.length; j++) {
          const o = racers[j];
          if (o === r) continue;
          const dz = o.dist - r.dist;
          if (dz > 0 && dz < 4200 && Math.abs(o.offsetX - r.offsetX) < 0.34) {
            const goSide = o.offsetX >= 0 ? -1 : 1;
            desired = U.clamp(o.offsetX + goSide * 0.42, -0.85, 0.85);
            if (dz < 1700) target = Math.min(target, o.speed * 0.96 + 120);
          }
        }

        const steerRate = Math.min(1, dt * 2.0);
        r.offsetX += U.clamp(desired - r.offsetX, -1, 1) * steerRate;
        r.offsetX = U.clamp(r.offsetX, -1.3, 1.3);

        const rate = target > r.speed ? r.aiAccel * 0.9 : -r.aiBrake * 0.65;
        r.speed = U.clamp(r.speed + rate * dt, 0, r.maxSpeed * 1.04);

        r.dist += r.speed * dt;
        r.z = U.mod(r.dist, L);
        const afterLap = Math.floor(r.dist / L);
        if (afterLap > Math.floor((r.dist - r.speed * dt) / L)) {
          const lapTime = this.time - r.lapStart;
          r.lapStart = this.time;
          r.lastLap = lapTime;
          if (r.bestLap == null || lapTime < r.bestLap) r.bestLap = lapTime;
        }
        if (!r.finished && r.dist >= this.raceLength) {
          r.finished = true;
          r.finishTime = this.time;
        }
      }
    }

    /* ---------- Collisions ---------- */
    resolveCollisions() {
      if (this.collisionGrace > 0) return;
      const racers = this.racers;
      for (let i = 0; i < racers.length; i++) {
        for (let j = i + 1; j < racers.length; j++) {
          const a = racers[i], b = racers[j];
          const dz = b.dist - a.dist;
          const hitZ = Math.max(a.hitLong, b.hitLong);
          if (Math.abs(dz) > hitZ) continue;
          const dx = b.offsetX - a.offsetX;
          const minDx = a.hitHalf + b.hitHalf + 0.03;
          if (Math.abs(dx) >= minDx) continue;

          const push = (minDx - Math.abs(dx)) * 0.55 + 0.01;
          const dir = dx >= 0 ? 1 : -1;
          a.offsetX -= dir * push;
          b.offsetX += dir * push;

          const behind = dz > 0 ? a : b;
          const ahead = dz > 0 ? b : a;
          if (behind.speed > ahead.speed) {
            behind.speed = Math.max(ahead.speed * 0.82, behind.speed * 0.5);
            if (behind.isPlayer || ahead.isPlayer) {
              this.shake = 1;
              this.audio.crash();
            }
          }
          a.offsetX = U.clamp(a.offsetX, -2.4, 2.4);
          b.offsetX = U.clamp(b.offsetX, -2.4, 2.4);
        }
      }
    }

    computeRank() {
      const sorted = this.racers.slice().sort(function (a, b) {
        return (b.dist - a.dist) || (a.startSlot - b.startSlot);
      });
      return sorted.indexOf(this.player) + 1;
    }

    updateRanking() {
      const p = this.player;
      const newRank = this.computeRank();
      if (newRank < this.rank && this.collisionGrace <= 0) {
        p.boost = Math.min(1, p.boost + 0.16);
        this.emit('overtake', { rank: newRank });
        this.audio.beep(1040, 0.1, 'triangle', 0.1);
      }
      this.rank = newRank;
    }

    finishRace() {
      this.phase = 'finished';
      const list = this.racers.slice().sort(function (a, b) {
        if (a.finished && b.finished) return a.finishTime - b.finishTime;
        if (a.finished) return -1;
        if (b.finished) return 1;
        return b.dist - a.dist;
      });
      list.forEach(function (r, i) { r.finishOrder = i + 1; });
      this.finalStandings = list;
      this.finalPlace = this.player.finishOrder || 1;
      this.emit('finish', {
        place: this.finalPlace,
        time: this.player.finishTime,
        bestLap: this.player.bestLap,
        standings: list
      });
      this.audio.jingle();
    }

    getRenderState() {
      const model = C.vehicles[this.vehicleKey];
      const p = this.player;
      const cameraDepth = 1 / Math.tan((C.fieldOfView / 2) * Math.PI / 180);
      const playerZ = model.cameraHeight * cameraDepth;
      return {
        position: U.mod(p.dist - playerZ, this.track.length),
        playerX: p.offsetX,
        speedPct: Math.max(0, Math.abs(p.speed) / model.maxSpeed),
        speed: p.speed,
        steer: p.steer,
        boosting: p.boosting,
        offroad: !!p.offroad,
        vehicleType: model.type,
        style: model.style,
        colors: model.colors,
        cameraHeight: model.cameraHeight,
        racers: this.racers,
        bgOffset: this.bgOffset,
        shake: this.shake * 7,
        time: this.clock,
        rpmPct: U.clamp(p.rpm / model.redlineRpm, 0, 1.08)
      };
    }
  };
})();
