/* Lighting Dash — race logic: player physics, rival AI, laps, collisions and standings. */
(function () {
  'use strict';

  const C = LD.CONFIG;
  const U = LD.Utils;

  LD.Game = class {
    constructor(renderer, audio) {
      this.renderer = renderer;
      this.audio = audio;
      this.phase = 'menu';
      this.paused = false;
      this.track = null;
      this.racers = [];
      this.player = null;
      this.vehicleKey = 'car';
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

    accelerate(v, accel, dt) {
      return v + accel * dt;
    }

    trackFor(circuitIndex) {
      const def = LD.TRACKS[circuitIndex] || LD.TRACKS[0];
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
      const v = C.vehicles[vehicleKey];
      const seg = this.findSegment(z);
      this._attractBg += seg.curve * 0.5 * dt * 55;
      return {
        position: z,
        playerX: Math.sin(z * 0.0007) * 0.35,
        speedPct: 0.62,
        speed: v.maxSpeed * 0.62,
        steer: Math.sin(z * 0.0012) * 0.55,
        boosting: false,
        offroad: false,
        vehicle: vehicleKey,
        colors: v.colors,
        cameraHeight: v.cameraHeight,
        racers: [],
        bgOffset: this._attractBg,
        shake: 0,
        time: z * 0.0006
      };
    }

    startRace(circuitIndex, vehicleKey) {
      this.circuitIndex = circuitIndex;
      this.vehicleKey = vehicleKey;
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
      const v = C.vehicles[vehicleKey];

      this.player = {
        isPlayer: true,
        name: 'YOU',
        vehicle: vehicleKey,
        spriteKey: null,
        startSlot: playerSlot,
        dist: 0,
        z: 0,
        offsetX: grid[playerSlot],
        speed: 0,
        speedPct: 0,
        steer: 0,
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
        hitHalf: v.hitHalf,
        hitLong: v.hitLong,
        maxSpeed: v.maxSpeed
      };

      this.racers = [this.player];
      let aiSlot = 0;
      for (let i = 0; i < C.ai.length; i++) {
        const def = C.ai[i];
        while (aiSlot === playerSlot) aiSlot++;
        const av = C.vehicles[def.vehicle];
        this.racers.push({
          isPlayer: false,
          name: def.name,
          vehicle: def.vehicle,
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
          hitHalf: av.hitHalf,
          hitLong: av.hitLong,
          maxSpeed: av.maxSpeed,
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
      dt = Math.min(dt, 0.05);
      this.clock += dt;

      if (this.phase === 'countdown') {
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
        const v = C.vehicles[this.vehicleKey];
        p.speed = Math.max(0, this.accelerate(p.speed, -v.brake * 0.35, dt));
        p.speedPct = p.speed / v.maxSpeed;
        p.dist += p.speed * dt;
        p.z = U.mod(p.dist, this.track.length);
        p.boosting = false;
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
      const v = C.vehicles[this.vehicleKey];
      const speedPct = Math.max(0, p.speed / v.maxSpeed);
      const seg = this.findSegment(p.z);
      this.bgOffset += seg.curve * speedPct * dt * 60;
    }

    updatePlayer(dt, input) {
      const v = C.vehicles[this.vehicleKey];
      const p = this.player;
      const L = this.track.length;
      const seg = this.findSegment(p.z);
      const speedPct = p.speed / v.maxSpeed;
      p.speedPct = speedPct;

      /* Steering with a little smoothing. */
      const steerInput = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      p.steer += (steerInput - p.steer) * Math.min(1, dt * 8);

      const dx = dt * v.steer * Math.min(1, speedPct);
      p.offsetX += p.steer * dx;
      p.offsetX -= dx * speedPct * seg.curve * v.centrifugal;

      /* Nitro tank. */
      const wantBoost = !!input.boost && p.boost > 0.01 && p.speed > v.maxSpeed * 0.12;
      if (wantBoost && !p.boosting) this.audio.boost();
      p.boosting = wantBoost;
      if (p.boosting) p.boost = Math.max(0, p.boost - dt * 0.3);
      else p.boost = Math.min(1, p.boost + dt * 0.055);

      /* Gas, brake or coast. */
      if (input.accelerate) {
        p.speed = this.accelerate(p.speed, v.accel * (p.boosting ? 1.7 : 1), dt);
      } else if (input.brake) {
        p.speed = this.accelerate(p.speed, -v.brake, dt);
      } else {
        p.speed = this.accelerate(p.speed, -v.decel, dt);
      }

      /* Grass is slow and rough. */
      const offroad = Math.abs(p.offsetX) > 1;
      if (offroad) {
        if (p.speed > v.offRoadLimit) p.speed = this.accelerate(p.speed, -v.offRoadDecel, dt);
        this.shake = Math.max(this.shake, 0.35 * Math.min(1, speedPct));
      }
      p.offroad = offroad;

      const topSpeed = p.boosting ? v.boostMax : v.maxSpeed;
      if (p.speed > topSpeed) p.speed = Math.max(topSpeed, p.speed - v.decel * 2.5 * dt);
      p.speed = Math.max(0, Math.min(p.speed, v.boostMax));
      p.offsetX = U.clamp(p.offsetX, -2.4, 2.4);

      /* Move forward along the circuit. */
      p.dist += p.speed * dt;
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

    updateAI(dt) {
      const L = this.track.length;
      const SL = C.segmentLength;
      const racers = this.racers;
      for (let i = 0; i < racers.length; i++) {
        const r = racers[i];
        if (r.isPlayer) continue;
        const v = C.vehicles[r.vehicle];
        const seg = this.findSegment(r.z);
        const look = this.findSegment(r.z + 20 * SL);
        const curveAbs = Math.abs(seg.curve) * 0.5 + Math.abs(look.curve) * 0.5;
        let target = r.maxSpeed * r.skill * (1 - Math.min(0.3, curveAbs * 0.05));

        /* Gentle catch-up so the pack stays close. */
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

        const rate = target > r.speed ? v.accel * 0.88 : -v.brake * 0.65;
        r.speed = U.clamp(this.accelerate(r.speed, rate, dt), 0, r.maxSpeed * 1.04);

        const beforeLap = Math.floor(r.dist / L);
        r.dist += r.speed * dt;
        r.z = U.mod(r.dist, L);
        const afterLap = Math.floor(r.dist / L);
        if (afterLap > beforeLap) {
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
      const v = C.vehicles[this.vehicleKey];
      const p = this.player;
      const cameraDepth = 1 / Math.tan((C.fieldOfView / 2) * Math.PI / 180);
      const playerZ = v.cameraHeight * cameraDepth;
      return {
        position: U.mod(p.dist - playerZ, this.track.length),
        playerX: p.offsetX,
        speedPct: Math.max(0, p.speed / v.maxSpeed),
        speed: p.speed,
        steer: p.steer,
        boosting: p.boosting,
        offroad: !!p.offroad,
        vehicle: this.vehicleKey,
        colors: v.colors,
        cameraHeight: v.cameraHeight,
        racers: this.racers,
        bgOffset: this.bgOffset,
        shake: this.shake * 7,
        time: this.clock
      };
    }
  };
})();
