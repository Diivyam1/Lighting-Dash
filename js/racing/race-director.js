/* Lighting Dash — Phase 8 shared race rules engine.
 *
 * One rules object drives every mode: checkpoints (anti-skip), wrong-way
 * detection, positions, elimination, drift scoring, finish detection and
 * results. Pure logic: it does not touch rendering, so it can be unit tested.
 */
(function () {
  'use strict';

  window.LD = window.LD || {};

  const CHECKPOINT_COUNT = 12;

  class RaceDirector {
    constructor(config, trackData, opts) {
      this.config = Object.assign({ modeId: 'quick', laps: 3, aiCount: 5 }, config || {});
      this.trackData = trackData;
      this.rules = this.config.rules || {};
      this.lapLength = (trackData && trackData.length) || 1800;
      this.checkpointSpacing = this.lapLength / CHECKPOINT_COUNT;
      this.states = new Map();
      this.splits = [];
      this.lastLeader = null;
      this.raceTime = 0;
      this.nextEliminationAt = this.rules.eliminateEverySec || 0;
      this.events = [];
      this.finished = false;
      this.results = null;
    }

    /* ---------- setup ---------- */
    attach(entities, playerEntity) {
      this.states.clear();
      this.splits.length = 0;
      this.lastLeader = null;
      const self = this;
      (entities || []).forEach(function (ent) {
        self.states.set(ent.id, {
          nextCheckpoint: 0,
          checkpointInLap: 0,
          wrongWayTimer: 0,
          wrongWay: false,
          eliminated: false,
          driftScore: 0,
          driftActive: false,
          driftCombo: 1,
          driftTimer: 0,
          driftAngleDeg: 0,
          hint: 0,
          prevS: ent.progress ? ent.progress.s : 0
        });
      });
      this.player = playerEntity;
      this.raceTime = 0;
      this.nextEliminationAt = this.rules.eliminateEverySec || 0;
      this.finished = false;
      this.results = null;
    }

    stateOf(ent) {
      return this.states.get(ent.id);
    }

    isEliminated(ent) {
      const st = this.stateOf(ent);
      return !!(st && st.eliminated);
    }

    /* ---------- per-frame rules update ---------- */
    update(dt, entities, player, raceTime, phase) {
      dt = Math.min(0.05, dt || 0);
      if (phase !== 'racing') return { checkpoints: [], wrongWay: false, eliminated: [], playerEliminated: false };
      this.raceTime = raceTime;
      const out = { checkpoints: [], wrongWay: false, eliminated: [], playerEliminated: false };
      this.recordSplits(entities, raceTime);
      const L = this.lapLength;
      const self = this;

      (entities || []).forEach(function (ent) {
        const st = self.stateOf(ent) || self.stateOf({ id: ent.id }) || null;
        if (!st) return;
        const prog = ent.progress || { dist: 0 };
        const dist = Math.max(0, prog.dist || 0);

        /* ---- Checkpoint progression with skip protection ----
         * Checkpoints run 1..12 on every lap (12 = start/finish line).
         * A jump of more than 3 sectors in one update is treated as a skip:
         * its checkpoints are not counted and the lap is flagged as invalid. */
        const sectorGlobal = Math.floor(dist / self.checkpointSpacing);
        if (st.counted == null) st.counted = 0;
        if (sectorGlobal > st.counted) {
          const delta = sectorGlobal - st.counted;
          if (delta > 3) {
            st.counted = sectorGlobal;
            st.skipped = true;
          } else {
            for (let k = st.counted + 1; k <= sectorGlobal; k++) {
              const inLap = ((k - 1) % CHECKPOINT_COUNT) + 1;
              const lap = Math.floor((k - 1) / CHECKPOINT_COUNT) + 1;
              st.nextCheckpoint = inLap;
              out.checkpoints.push({ id: ent.id, isPlayer: !!ent.isPlayer, checkpoint: inLap, lap: lap });
            }
            st.counted = sectorGlobal;
          }
        }
        st.checkpointInLap = st.counted % CHECKPOINT_COUNT;
        st.checkpointsValid = !st.skipped;

        /* ---- Wrong-way detection (velocity against track tangent) ---- */
        let wrong = false;
        if (ent.body && ent.body.velocity && self.trackData && self.trackData.findNearest) {
          const nearest = self.trackData.findNearest(ent.body.position.x, ent.body.position.z, st.hint);
          st.hint = nearest.index || 0;
          const sp = self.trackData.samples[nearest.index];
          if (sp) {
            const vx = ent.body.velocity.x || 0;
            const vz = ent.body.velocity.z || 0;
            const along = vx * sp.tx + vz * sp.tz;
            if (along < -2 && Math.hypot(vx, vz) > 2) st.wrongWayTimer += dt;
            else st.wrongWayTimer = Math.max(0, st.wrongWayTimer - dt * 2);
            wrong = st.wrongWayTimer > 1.2;
          }
        }
        st.wrongWay = wrong;
        if (wrong && ent.isPlayer) out.wrongWay = true;

        /* ---- Drift scoring ---- */
        if (self.rules.drifting && !ent.isBike) {
          const d = ent.dyn || {};
          const lat = Math.abs(d.lateralSpeedMs || 0);
          const fwd = Math.abs(d.forwardSpeedMs || d.speedMs || 0);
          const speed = Math.hypot(lat, fwd);
          const angle = Math.atan2(lat, Math.max(fwd, 0.5)) * 180 / Math.PI;
          st.driftAngleDeg = angle;
          const sliding = speed > 9 && angle > 7 && !d.fallen && !st.eliminated;
          if (sliding) {
            st.driftActive = true;
            st.driftTimer = 0.9;
            st.driftCombo = Math.min(5, 1 + Math.floor(st.driftScore / 700));
            st.driftScore += speed * angle * dt * 0.11 * st.driftCombo;
            if (ent.isPlayer) {
              out.drift = { active: true, angleDeg: angle, score: Math.round(st.driftScore), combo: st.driftCombo };
            }
          } else {
            st.driftTimer -= dt;
            if (st.driftTimer <= 0) {
              st.driftActive = false;
              st.driftCombo = 1;
            }
          }
        }
      });

      /* ---- Elimination ---- */
      if (this.rules.elimination && !this.finished) {
        while (this.raceTime >= this.nextEliminationAt) {
          this.nextEliminationAt += (this.rules.eliminateEverySec || 20);
          const alive = (entities || []).filter(function (e) { return !self.isEliminated(e); });
          if (alive.length <= 1) break;
          alive.sort(function (a, b) { return (a.progress.dist || 0) - (b.progress.dist || 0); });
          const victim = alive[0];
          const st = this.stateOf(victim);
          st.eliminated = true;
          st.eliminatedAt = this.raceTime;
          out.eliminated.push({ id: victim.id, name: victim.name, isPlayer: !!victim.isPlayer });
          if (victim.isPlayer) out.playerEliminated = true;
        }
      }
      return out;
    }

    /* ---------- standings and results ---------- */
    // Record the first crossing of each 5 m marker, interpolating between
    // frames. A trailing driver's delta should not jump when they brake.
    recordSplits(entities, now) {
      let distance = -Infinity;
      for (const e of entities || []) {
        if (!this.isEliminated(e)) distance = Math.max(distance, e.progress?.dist ?? -Infinity);
      }
      if (!Number.isFinite(distance)) return;
      const previous = this.lastLeader;
      this.lastLeader = {distance, now};
      const last = Math.min(distance, this.config.laps * this.lapLength);
      for (let i = this.splits.length; i * 5 <= last; i++) {
        const f = previous && distance > previous.distance
          ? Math.max(0, (i * 5 - previous.distance) / (distance - previous.distance)) : 1;
        this.splits.push(previous ? previous.now + f * (now - previous.now) : now);
      }
    }

    gapText(row, leader, now) {
      if (this.isEliminated(row)) return 'OUT';
      if (row.finished) {
        if (row.place === 1) return 'FIN';
        return '+' + Math.max(0,row.finishTime - leader.finishTime).toFixed(2) + 's';
      }
      if (row.place === 1) return 'LEAD';
      if (row.dist < 0) return '+' + Math.round(leader.dist - row.dist) + 'm';
      const sample = row.dist / 5, i = Math.floor(sample);
      const a = this.splits[i], b = this.splits[i+1];
      if (a == null) return '--';
      const crossing = b == null ? a : a + (b-a)*(sample-i);
      return '+' + Math.max(0,now-crossing).toFixed(2) + 's';
    }

    standings(entities) {
      const self = this;
      return (entities || []).slice().sort(function (a, b) {
        const ea = !!(self.stateOf(a) && self.stateOf(a).eliminated);
        const eb = !!(self.stateOf(b) && self.stateOf(b).eliminated);
        if (ea !== eb) return ea ? 1 : -1;
        const pa = a.progress || {}, pb = b.progress || {};
        if (pa.finished && pb.finished) return (pa.finishTime || 0) - (pb.finishTime || 0);
        if (pa.finished) return -1;
        if (pb.finished) return 1;
        return (pb.dist || 0) - (pa.dist || 0) || (a.gridSlot ?? 0) - (b.gridSlot ?? 0);
      }).map(function (ent, i) {
        return { place: i + 1, id: ent.id, name: ent.name, isPlayer: !!ent.isPlayer, vehicleId: ent.vehicleId, dist: ent.progress.dist || 0, finished: !!ent.progress.finished, finishTime: ent.progress.finishTime };
      });
    }

    playerPlace(entities, player) {
      const st = this.standings(entities);
      const row = st.find(function (r) { return r.isPlayer; });
      return row ? row.place : 1;
    }

    /**
     * Builds the final classification. Total time uses the finishing time for
     * racers that saw the flag and a distance-based estimate for the rest.
     */
    computeResults(entities, player, raceTime) {
      const self = this;
      const list = this.standings(entities).map(function (row) {
        const ent = (entities || []).find(function (e) { return e.id === row.id; }) || {};
        const prog = ent.progress || {};
        let time = null;
        if (prog.finished && prog.finishTime != null) time = prog.finishTime;
        else {
          const total = self.lapLength * self.config.laps;
          const remain = Math.max(0, total - (prog.dist || 0));
          const speed = Math.max(14, Math.abs(ent.dyn && ent.dyn.speedMs || 25));
          time = (raceTime || 0) + remain / speed;
        }
        const st = self.stateOf(ent.id) ? self.stateOf(ent) : null;
        return {
          place: row.place,
          id: row.id,
          name: row.name,
          isPlayer: !!row.isPlayer,
          vehicleId: row.vehicleId,
          finished: !!prog.finished,
          finishTime: time,
          bestLap: prog.bestLap,
          driftScore: st ? Math.round(st.driftScore) : 0,
          eliminated: !!(st && st.eliminated),
          points: self.rules.championship ? LD.RaceModes.pointsFor(row.place, 'championship') : 0
        };
      });
      const me = list.find(function (r) { return r.isPlayer; }) || list[0] || { place: 1, bestLap: null, driftScore: 0 };
      const result = {
        modeId: this.config.modeId,
        modeName: this.config.modeName,
        laps: this.config.laps,
        place: me.place,
        playerPlace: me.place,
        bestLap: me.bestLap,
        driftScore: me.driftScore,
        eliminateEverySec: this.config.eliminateEverySec,
        raceTime: raceTime || 0,
        standings: list,
        checkpoints: CHECKPOINT_COUNT,
        finishedAt: new Date().toISOString()
      };
      this.results = result;
      return result;
    }

    /* Small summary used by tests and mode cards. */
    describe() {
      return {
        modeId: this.config.modeId,
        laps: this.config.laps,
        aiCount: this.config.aiCount,
        rules: Object.keys(this.rules).filter(function (k) { return this.rules[k]; }, this.rules),
        checkpointsPerLap: CHECKPOINT_COUNT,
        checkpointSpacingM: Math.round(this.checkpointSpacing * 10) / 10
      };
    }
  }

  RaceDirector.CHECKPOINT_COUNT = CHECKPOINT_COUNT;
  LD.RaceDirector = RaceDirector;
})();
