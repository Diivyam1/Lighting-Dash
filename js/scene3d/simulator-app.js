/* Lighting Dash 3D — main simulator controller tying Phases 3, 4 and 5 together. */
(function () {
  'use strict';

  window.LD = window.LD || {};
  LD.SimApp = LD.SimApp || {};

  const C = LD.Sim.CONSTANTS;
  const Vehicles = LD.Sim.VEHICLES;
  const CAM = C.CAMERA_MODE;
  const CAM_ORDER = [CAM.CHASE, CAM.COCKPIT, CAM.HOOD, CAM.CINEMATIC];
  const ERS_ORDER = [C.ERS_MODE.HARVEST, C.ERS_MODE.BALANCED, C.ERS_MODE.OVERTAKE];

  const AI_LINEUP = [
    { name: 'Vega', id: 'thunder-ss', skill: 0.90, latBias: -2.0 },
    { name: 'Ryu', id: 'neon-r1', skill: 0.93, latBias: 1.8 },
    { name: 'Nyx', id: 'motogp-gp26', skill: 0.91, latBias: 2.6 },
    { name: 'Kira', id: 'rally-x', skill: 0.94, latBias: -1.4 },
    { name: 'Bolt', id: 'apex-rs', skill: 0.92, latBias: 0.2 }
  ];

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  class SimulatorApp {
    constructor(opts) {
      opts = opts || {};
      this.canvas = opts.canvas || document.getElementById('game3d');
      this.hudContainer = opts.hudContainer || document.getElementById('hud-3d');
      this.audio = opts.audio || null;
      this.onExit = opts.onExit || null;
      this.onStatus = opts.onStatus || null;

      this.controls = new LD.Sim.InputControls();
      this.touchVisible = !!this.controls.isTouchDevice;
      this.controls.onTouch = () => { if (this.audio && this.audio.unlock) this.audio.unlock(); };
      this.sceneMgr = new LD.Scene3D.SceneManager(this.canvas);
      this.collisionSys = new LD.Damage.CollisionSystem();
      this.damageModel = new LD.Damage.DamageModel();
      this.visualDamage = new LD.Damage.VisualDamage();
      this.effects = new LD.Damage.EffectsSystem();
      this.cockpitBuilder = null;
      this.hud = this.hudContainer ? new LD.Hud.HudRenderer(this.hudContainer, {
        unit: this.controls.settings.unit,
        scale: this.controls.settings.hudScale
      }) : null;

      this.world = new LD.Sim.PhysicsWorld({
        collisionSystem: this.collisionSys,
        damageModel: this.damageModel,
        onImpact: (imp) => this._handleImpact(imp),
        onTick: (ent, dt) => this._updateProgress(ent, dt)
      });

      this.active = false;
      this.paused = false;
      this.demoMode = false;
      this.tuning = false;
      this.phase = 'idle'; /* idle | countdown | racing | finished */
      this.trackData = null;
      this.vehicleId = 'vortex-gt';
      this.circuitIndex = 0;
      this.laps = 3;
      this.raceTime = 0;
      this.countdown = 0;
      this.playerEntity = null;
      this.meshes = new Map();
      this.cockpitHandle = null;
      this.lastT = 0;
      this.rafId = 0;
      this.lastAudioTime = 0;
      this._lastPlayerPos = 99;
      this._finishJingle = false;
      this.damageStore = {}; /* persists damage per vehicleId so Garage can display & repair */

      this.controls.onAction = (action) => this._handleAction(action);
      window.addEventListener('keydown', (e) => {
        if (e.key === 'd' || e.key === 'D') {
          this.demoMode = !this.demoMode;
          if (this.demoMode) this.controls.reset?.();
        }
      });
      this._bindOverlayUI();
    }

    async ensureReady() {
      if (this.cockpitBuilder) return true;
      const threeOk = await this.sceneMgr.init();
      const rapierOk = await this.world.initRapier();
      if (threeOk) {
        this.effects = new LD.Damage.EffectsSystem({
          THREE: this.sceneMgr.THREE,
          scene: this.sceneMgr.scene,
          onCrashAudio: () => {
            if (this.audio && this.audio.crash) this.audio.crash();
          }
        });
        this.visualDamage = new LD.Damage.VisualDamage({
          THREE: this.sceneMgr.THREE,
          onDetach: (desc) => {
            if (desc && desc.position) {
              this.effects.emitDebris(desc.position, { x: 0, y: 1, z: 0 }, 6, 8, desc.position.y - 0.3);
            }
          }
        });
        this.cockpitBuilder = new LD.Cockpit.CockpitBuilder(this.sceneMgr.THREE);
        this.cockpitBuilder.setUnit(this.controls.settings.unit);
      }
      if (this.onStatus) {
        this.onStatus({ threeOk: threeOk, rapierOk: rapierOk, physicsBackend: this.world.bridge.backendName });
      }
      return threeOk;
    }

    async startDemo(circuitIndex = 0, fieldSize = 6) {
      if (this._starting) return Promise.resolve(false);
      this._starting = true;
      this.demoMode = true;
      try { return await this.startRace(circuitIndex || 0, this.vehicleId, fieldSize); }
      finally { this._starting = false; }
    }

    async startRace(circuitIndex, vehicleId, fieldSize = 5) {
      this.circuitIndex = circuitIndex || 0;
      this.vehicleId = Vehicles.PROFILES[vehicleId] ? vehicleId : 'vortex-gt';

      const ok = await this.ensureReady();
      if (!ok) {
        alert('WebGL could not start. Check hardware acceleration or use Classic 2D.');
        if (this.onExit) this.onExit(true);
        return false;
      }

      const trackDef = (LD.CONFIG && LD.CONFIG.tracks[this.circuitIndex]) || { id: 'neon-bay', name: 'Neon Bay', theme: 'night', style: 'mixed', seed: 20260401 };
      this.trackData = LD.Scene3D.Track3D.buildSpline(trackDef);
      this.sceneMgr.setTrack(this.trackData);
      document.getElementById('sim-drawer').classList.add('hidden');
      this.updateGuide = LD.RacingLine.mount(this.sceneMgr,this.trackData);
      this.world.trackQuery = this.trackData.query;
      this.world.trackLengthM = this.trackData.length;

      /* Clear previous meshes/entities */
      this.meshes.forEach(m => {
        this.sceneMgr.scene.remove(m.root);
        m.dispose?.();
      });
      this.meshes.clear();
      if (this.cockpitHandle && this.cockpitHandle.group && this.cockpitHandle.group.parent) {
        this.cockpitHandle.group.parent.remove(this.cockpitHandle.group);
      }
      this.cockpitHandle = null;
      this.world.clear();
      this.effects.clear();

      // Keep the grid compact in solo and small-field events.
      const playerSlot = clamp(Math.floor(fieldSize),0,5);
      const pSpawn = this.trackData.getSpawnPose(playerSlot, playerSlot+1);
      this.playerEntity = this.world.spawnVehicle({
        id: 'player', name: 'YOU', isPlayer: true, vehicleId: this.vehicleId,
        x: pSpawn.x, y: pSpawn.y, z: pSpawn.z, yaw: pSpawn.yaw, s: pSpawn.s
      });
      this.playerEntity.gridSlot = playerSlot;
      /* Restore persisted damage if player didn't repair in Garage yet */
      if (this.damageStore[this.vehicleId]) {
        this.playerEntity.damage = this.damageStore[this.vehicleId];
        this.playerEntity.dyn.damageState = this.playerEntity.damage;
      }

      /* Match rivals to the selected class */
      let aiIdx = 0;
      for (let slot = 0; slot < playerSlot; slot++) {
        const ai = {...AI_LINEUP[aiIdx], id: LD.Fleet.rival(aiIdx).id};
        aiIdx++;
        const sp = this.trackData.getSpawnPose(slot, playerSlot+1);
        const ent = this.world.spawnVehicle({
          id: 'ai-' + aiIdx, name: ai.name, isPlayer: false, vehicleId: ai.id,
          x: sp.x, y: sp.y, z: sp.z, yaw: sp.yaw, s: sp.s
        });
        ent.gridSlot = slot;
        ent.aiDef = ai;
      }

      // Measure all cars from the same timing line, including the grid offset.
      for (const e of this.world.entities) e.progress.dist = e.progress.s - this.trackData.length;

      /* Build 3D vehicle meshes for every entity */
      await Promise.all(this.world.entities.map(async ent => {
        const T = this.sceneMgr.THREE;
        let mesh;
        try { mesh = await LD.GarageModel.load(T,ent.vehicleId,true); }
        catch (err) {
          console.warn('Class proxy for '+ent.vehicleId,err);
          mesh = LD.Scene3D.VehicleMeshes.build(T,ent.profile);
          mesh.originalPositions = new Map();
        }
        if (mesh) {
          this.sceneMgr.scene.add(mesh.root);
          this.meshes.set(ent.id, mesh);
        }
      }));

      /* Build vehicle-specific 3D cockpit attached to player vehicle bodyGroup */
      if (this.cockpitBuilder && this.meshes.has('player')) {
        this.cockpitHandle = this.cockpitBuilder.build(this.playerEntity.profile);
        if (this.cockpitHandle && this.cockpitHandle.group) {
          this.meshes.get('player').bodyGroup.add(this.cockpitHandle.group);
          this._applyCameraMode(this.controls.settings.cameraMode);
        }
      }

      /* Update HUD mini-map spline */
      if (this.hud) {
        this.hud.setUnit(this.controls.settings.unit);
        this.hud.setScale(this.controls.settings.hudScale);
        this.hud.setTrack(this.trackData.getMinimapPoints());
        this.hud.setVisible(true);
      }

      this.canvas.classList.remove('hidden');
      const soundBtn = document.getElementById('sound-toggle');
      if (soundBtn) soundBtn.classList.add('hidden');
      const hudWrap = document.getElementById('hud-3d');
      if (hudWrap) hudWrap.classList.remove('hidden');
      const pillBar = document.getElementById('hud-3d-pills');
      if (pillBar) pillBar.classList.remove('hidden');
      this.controls.release();
      this.active = true;
      this._setTouchVisible(this.touchVisible);

      this.phase = 'countdown';
      this.countdown = 3.0;
      this.raceTime = 0;
      this.paused = false;
      this.tuning = false;
      this.lastT = performance.now();
      this._syncDrawerValues();

      cancelAnimationFrame(this.rafId);
      this.rafId = requestAnimationFrame((now) => this._loop(now));
      return true;
    }

    stop() {
      this.active = false;
      this.controls.release();
      document.getElementById('pause').classList.add('hidden');
      this.paused = false;
      this.tuning = false;
      cancelAnimationFrame(this.rafId);
      document.getElementById('sim-count').textContent='';
      this.canvas.classList.add('hidden');
      if (this.hud) this.hud.setVisible(false);
      const pillBar = document.getElementById('hud-3d-pills');
      if (pillBar) pillBar.classList.add('hidden');
      const hudWrap = document.getElementById('hud-3d');
      if (hudWrap) hudWrap.classList.add('hidden');
      this._setTouchVisible(false);
      if (this.controls && this.controls.clearTouch) this.controls.clearTouch();
      document.getElementById('pace-chip').hidden = true;
      document.documentElement.style.removeProperty('--race-color');
      this.updateGuide = null;
      const drawer = document.getElementById('sim-drawer');
      if (drawer) drawer.classList.add('hidden');
      const soundBtn = document.getElementById('sound-toggle');
      if (soundBtn) soundBtn.classList.remove('hidden');
      if (this.audio && this.audio.silenceEngine) this.audio.silenceEngine();
      if (this.playerEntity && this.playerEntity.damage) {
        this.damageStore[this.vehicleId] = this.playerEntity.damage;
      }
    }

    repairVehicle(vehicleId) {
      const id = vehicleId || this.vehicleId;
      if (this.playerEntity && this.playerEntity.vehicleId === id) {
        this.damageModel.repair(this.playerEntity);
        const mesh = this.meshes.get('player');
        if (mesh) this.visualDamage.repair(this.playerEntity, mesh);
        this.damageStore[id] = this.playerEntity.damage;
      } else {
        delete this.damageStore[id];
      }
      this.updateRepairUI();
    }

    getDamagePercent(vehicleId) {
      const id = vehicleId || this.vehicleId;
      const dmg = (this.playerEntity && this.playerEntity.vehicleId === id)
        ? this.playerEntity.damage
        : this.damageStore[id];
      return dmg ? Math.round(dmg.overall * 100) : 0;
    }

    updateRepairUI() {
      const pct = this.getDamagePercent();
      const badge = document.getElementById('garage-damage-badge');
      const btn = document.getElementById('garage-repair-btn');
      if (badge) badge.textContent = pct === 0 ? 'PRISTINE (0%)' : 'DAMAGE: ' + pct + '%';
      if (btn) btn.disabled = pct === 0;
    }

    _handleImpact(imp) {
      if (!imp) return;
      this.effects.emitImpact(imp);
    }

    _setTouchVisible(visible) {
      const root = document.getElementById('sim-touch');
      const show = !!(visible && this.active);
      if (root) root.classList.toggle('hidden', !show);
      const btn = document.getElementById('sim-touch-btn');
      if (btn) {
        btn.textContent = 'TOUCH: ' + (this.touchVisible ? 'ON' : 'OFF');
        btn.classList.toggle('active', !!this.touchVisible);
      }
      document.body.classList.toggle('sim-touch-on', show);
      if (!show && this.controls && this.controls.clearTouch) this.controls.clearTouch();
    }

    _handleAction(action) {
      if (!this.active) return;
      if (action === 'line') {
        const modes = LD.RacingLine.modes;
        const index = modes.indexOf(this.controls.settings.lineMode);
        this.setLineMode(modes[(index+1)%modes.length]);
      } else if (action === 'camera') {
        const idx = CAM_ORDER.indexOf(this.controls.settings.cameraMode);
        const next = CAM_ORDER[(idx + 1) % CAM_ORDER.length];
        this._applyCameraMode(next);
      } else if (action === 'ersMode') {
        const idx = ERS_ORDER.indexOf(this.controls.settings.ersMode);
        this.controls.settings.ersMode = ERS_ORDER[(idx + 1) % ERS_ORDER.length];
        this.controls.saveSettings();
      } else if (action === 'repair') {
        this.repairVehicle(this.vehicleId);
      } else if (action === 'pause') {
        if (this.phase === 'finished') return;
        this.controls.release();
        this.tuning = false;
        this.paused = !this.paused;
        document.getElementById('sim-drawer')?.classList.add('hidden');
        const p = document.getElementById('pause');
        if (p) p.classList.toggle('hidden', !this.paused);
      } else if (action === 'mute' && this.audio) {
        this.audio.setMuted(!this.audio.muted);
      }
    }

    _applyCameraMode(mode) {
      this.controls.settings.cameraMode = mode;
      this.controls.saveSettings();
      this.sceneMgr.setCameraMode(mode);
      const isCockpit = mode === CAM.COCKPIT;
      if (this.cockpitHandle && this.cockpitHandle.group) {
        this.cockpitHandle.group.visible = isCockpit;
      }
      const pMesh = this.meshes.get('player');
      if (pMesh && pMesh.bodyGroup) {
        /* Keep chassis/mirrors subtle while sitting inside cockpit */
        pMesh.bodyGroup.visible = true;
        if (pMesh.exterior) pMesh.exterior.visible = !isCockpit && mode !== CAM.HOOD;
      }
      const camBtn = document.getElementById('cam-toggle-btn');
      if (camBtn) camBtn.textContent = 'CAM: ' + mode.toUpperCase();
    }

    _controlsFor(entity, dt) {
      if (this.phase !== 'racing' || entity.progress.finished) return {throttle:0,brake:1,steer:0,manualTransmission:true};
      if (entity.isPlayer) {
        if (this.demoMode && this.phase === 'racing') return this._aiControls(entity, dt);
        const input=this.controls.sample(dt);
        // Three's camera faces +Z, so screen-right is world -X at zero yaw.
        input.steer *= -1;
        input.grip=this.trackData.grip;
        return input;
      }
return this._aiControls(entity, dt);
    }

    _aiControls(entity, dt) {
      const ai = entity.aiDef || { skill: 0.9, latBias: 0 };
      const count = this.trackData.count;
      const n = this.trackData.findNearest(entity.body.position.x, entity.body.position.z);
      const aim = this.trackData.samples[(n.index + 16) % count];
      const corner = this.trackData.samples[(n.index + 7) % count];
      const curve = Math.abs(corner.curvature) + Math.abs(aim.curvature) * 0.55;
      const turn = Math.sign(corner.curvature) || 1;
      const lineOff = -turn * Math.min(3.4, 0.9 + curve * 2.4) + (ai.latBias || 0) * 0.45;

      let rival = null;
      let rivalDist = Infinity;
      const L = this.trackData.length;
      for (let i = 0; i < this.world.entities.length; i++) {
        const other = this.world.entities[i];
        if (other === entity || other.isPlayer) continue;
        const on = this.trackData.findNearest(other.body.position.x, other.body.position.z);
        let ds = on.s - n.s;
        if (ds < 0) ds += L;
        if (ds > L * 0.5) ds -= L;
        if (ds > 0 && ds < 26) {
          const dd = Math.hypot(other.body.position.x - entity.body.position.x, other.body.position.z - entity.body.position.z);
          if (dd < rivalDist) { rivalDist = dd; rival = other; }
        }
      }

      const speed = Math.abs(entity.dyn.forwardSpeedMs || 0);
      const top = entity.profile.theoreticalTopMs || 60;
      const aggression = clamp(ai.overtakeAggro || 0.5, 0, 1);
      let targetSpeed = clamp((top * ai.skill) / (1 + curve * 2.6), 18, top * 0.95);
      if (rival && rival.dyn && (rival.dyn.forwardSpeedMs || 0) < speed - 1.5) targetSpeed += 7 + aggression * 9;

      const tx = aim.x + aim.nx * lineOff;
      const tz = aim.z + aim.nz * lineOff;
      const desiredYaw = Math.atan2(tx - entity.body.position.x, tz - entity.body.position.z);
      let yawErr = desiredYaw - entity.body.yaw;
      while (yawErr > Math.PI) yawErr -= Math.PI * 2;
      while (yawErr < -Math.PI) yawErr += Math.PI * 2;

      let brake = 0;
      if (speed > targetSpeed + 7) brake = 0.92;
      else if (speed > targetSpeed - 4) brake = 0.45;
      if (rival && rivalDist < 14 && speed > 12) brake = Math.max(brake, 0.25);

      return {
        throttle: speed < targetSpeed - 2 ? 0.96 : 0.18,
        brake: brake,
        steer: clamp(yawErr * (2.1 + aggression * 0.8), -1, 1),
        absEnabled: true,
        tcEnabled: true,
        ruleset: C.RULESET.SIMULATOR
      };
    }

    _updateProgress(entity, dt) {
      const n = this.trackData.findNearest(entity.body.position.x, entity.body.position.z);
      const prevS = entity.progress.s;
      const currS = n.s;
      const L = this.trackData.length;
      let ds = currS - prevS;
      if (ds < -L * 0.5) ds += L;
      if (ds > L * 0.5) ds -= L;
      entity.progress.s = currS;
      if (this.phase === 'racing' && !entity.progress.finished) {
        entity.progress.dist += Math.max(-5, ds);
        const newLap = Math.floor(Math.max(0, entity.progress.dist) / L);
        if (newLap > entity.progress.lap) {
          const lapTime = this.raceTime - entity.progress.lapStart;
          if (entity.progress.lap >= 0 && lapTime > 5) {
            entity.progress.lastLap = lapTime;
            if (entity.progress.bestLap == null || lapTime < entity.progress.bestLap) {
              entity.progress.bestLap = lapTime;
            }
          }
          entity.progress.lapStart = this.raceTime;
          entity.progress.lap = newLap;
          entity.dyn.drivetrain.ersLapDeployedMj = 0;
          if (newLap >= this.laps && !entity.progress.finished) {
            entity.progress.finished = true;
            entity.progress.finishTime = this.raceTime;
            if (entity.isPlayer) this.phase = 'finished';
          }
        }
      }
      /* Emit skid marks from wheels with high slip */
      if (!entity.isBike) {
        const pose = entity.currPose;
        const sinY = Math.sin(pose.yaw), cosY = Math.cos(pose.yaw);
        for (let i = 0; i < entity.dyn.wheels.length; i++) {
          const w = entity.dyn.wheels[i];
          const key=entity.id+'-'+w.id;
          if (w.skidIntensity > 0.35 && w.grounded) {
            const wx = pose.x + cosY * w.localX + sinY * w.localZ;
            const wz = pose.z - sinY * w.localX + cosY * w.localZ;
            const ground=this.trackData.findNearest(wx,wz,n.index);
            this.effects.emitSkidMark(key,wx,ground.y+.009,wz,pose.yaw,w.skidIntensity);
          } else this.effects.emitSkidMark(key,0,0,0,0,0);
        }

        /* Ground-hugging tyre and brake smoke driven by real wheel slip / braking. */
        const speedNow = Math.abs(entity.dyn.forwardSpeedMs || 0);
        const ctl = entity._lastControls;
        entity._smokeTimer = (entity._smokeTimer || 0) - dt;
        if (ctl && speedNow > 8 && entity._smokeTimer <= 0) {
          entity._smokeTimer = 0.085;
          if (!entity.isBike && ctl.brake > 0.55 && speedNow > 28) {
            this.effects.emitBrakeSmoke(pose.x, n.y + 0.25, pose.z, ctl.brake);
          }
          let slipping = false;
          for (let wi = 0; wi < entity.dyn.wheels.length; wi++) {
            if (entity.dyn.wheels[wi].grounded && entity.dyn.wheels[wi].skidIntensity > 0.42) { slipping = true; break; }
          }
          if (slipping && speedNow > 34) {
            this.effects.emitTyreSmoke(pose.x, n.y + 0.18, pose.z, pose.yaw, Math.min(1, speedNow / 120));
          }
        }
      }
    }

    _loop(now) {
      if (!this.active) return;
      this.rafId = requestAnimationFrame((t) => this._loop(t));
      const frameDt = clamp((now - this.lastT) / 1000, 0.001, C.MAX_FRAME_DT);
      this.lastT = now;

      if (!this.paused && !this.tuning) {
        if (this.phase === 'countdown') {
          this.countdown -= frameDt;
          if (this.countdown <= 0) {
            this.phase = 'racing';
            if (this.audio && this.audio.beep) this.audio.beep(880, 0.25, 'square', 0.16);
          }
        } else if (this.phase === 'racing') {
          this.raceTime += frameDt;
        }

document.getElementById('sim-count').textContent = this.phase==='countdown' ?
          Math.ceil(this.countdown) : this.raceTime<.75 ? 'GO' : '';
        const stepInfo = this.world.advance(frameDt, (ent, dt) => {
          const ctl = this._controlsFor(ent, dt);
          ent._lastControls = ctl;
          return ctl;
        });

        /* Update all 3D vehicle meshes & visual damage */
        this.world.entities.forEach((ent) => {
          const pose = this.world.getInterpolatedPose(ent, stepInfo.alpha);
          const mesh = this.meshes.get(ent.id);
          if (mesh) {
            LD.Scene3D.VehicleMeshes.updateMesh(mesh, pose, ent);
            this.visualDamage.update(ent, mesh, frameDt);
          }
        });

        /* Update effects, camera shake, audio & telemetry */
        const shakeOff = this.effects.getOffset(frameDt);
        this.effects.update(frameDt, this.sceneMgr.camera);
        const pPose = this.world.getInterpolatedPose(this.playerEntity, stepInfo.alpha);
        this.sceneMgr.updateCamera(this.playerEntity, pPose, shakeOff, frameDt);
        this.sceneMgr.environment?.update(frameDt,this.sceneMgr.camera.position,{
          player:this.playerEntity,field:this.world.entities,speedPct:Math.min(1,this.playerEntity.dyn.speedMs/80)
        });

        this.updateGuide(this);

        /* Compute standings & opponent deltas */
        const session = LD.SimBridge?.getSession();
        const director = session?.director?.player === this.playerEntity ? session.director : null;
        const ranks = director?.standings(this.world.entities);
        const sorted = ranks ? ranks.map(row => this.world.entityMap.get(row.id)) :
          this.world.entities.slice().sort((a, b) => b.progress.dist - a.progress.dist);
        const playerPos = sorted.indexOf(this.playerEntity) + 1;
        if (this.audio && this.audio.cheer && this.phase === 'racing') {
          if (playerPos < this._lastPlayerPos) this.audio.cheer(0.7);
          if (this.playerEntity.progress.finished && !this._finishJingle) {
            this._finishJingle = true;
            if (this.audio.jingle) this.audio.jingle();
          }
        }
        this._lastPlayerPos = playerPos;
        const speedRef = Math.max(20, this.playerEntity.dyn.speedMs || 25);
        const raceState = {
          phase: this.phase,
          status: this.phase === 'countdown' ? 'GRID' : undefined,
          countdown: Math.max(0, Math.ceil(this.countdown)),
          lap: Math.min(this.laps, this.playerEntity.progress.lap + 1),
          totalLaps: this.laps,
          position: playerPos,
          totalRacers: sorted.length,
          time: this.raceTime,
          bestLap: this.playerEntity.progress.bestLap,
          lastLap: this.playerEntity.progress.lastLap,
          ruleset: this.controls.settings.ruleset,
          manualTransmission: (this.controls.setup || this.controls.settings).manualTransmission,
          cameraMode: this.controls.settings.cameraMode,
          physicsBackend: this.world.bridge.backendName,
          playerPosXZ: { x: pPose.x, z: pPose.z, yaw: pPose.yaw },
          opponents: sorted.map((ent, idx) => ({
            position: idx + 1,
            name: ent.name,
            isPlayer: ent.isPlayer,
            color: ent.profile.colors.body,
            posXZ: { x: ent.currPose.x, z: ent.currPose.z },
            gapText: ranks ? director.gapText(ranks[idx],ranks[0],this.raceTime) : undefined
          }))
        };

        const telemetry = this.world.getTelemetry(this.playerEntity, raceState);

        if (this.cockpitHandle && this.cockpitHandle.group && this.cockpitHandle.group.visible) {
          this.cockpitHandle.update(telemetry, frameDt);
        }
        if (this.hud) this.hud.update(telemetry);

        if (this.audio && this.audio.setEngine && this.phase !== 'finished') {
          this.audio.setEngine(telemetry.rpmFrac, this.controls.throttleVal > 0.1, telemetry.offroad, telemetry.nitroActive);
        }
      }

      this.sceneMgr.render();
    }

    _bindOverlayUI() {
      const bind = (id, ev, fn) => {
        const el = document.getElementById(id);
        if (el) el.addEventListener(ev, fn);
      };
      bind('sim-pause-btn', 'click', () => this._handleAction('pause'));
      bind('cam-toggle-btn', 'click', () => this._handleAction('camera'));
      bind('sim-touch-btn', 'click', () => {
        this.touchVisible = !this.touchVisible;
        this._setTouchVisible(this.touchVisible);
      });
      bind('sim-unit-btn', 'click', () => {
        const next = this.controls.settings.unit === 'kmh' ? 'mph' : 'kmh';
        this.controls.settings.unit = next;
        this.controls.saveSettings();
        if (this.hud) this.hud.setUnit(next);
        if (this.cockpitBuilder) this.cockpitBuilder.setUnit(next);
        if (this.cockpitHandle) this.cockpitHandle.setUnit(next);
        this._syncDrawerValues();
      });
      bind('sim-drawer-btn', 'click', () => {
        const d = document.getElementById('sim-drawer');
        if (d) {
          this.tuning = !d.classList.toggle('hidden');
          this.controls.release();
          if (this.tuning) this._syncDrawerValues();
        }
      });
      bind('sim-close-btn', 'click', () => {
        const d = document.getElementById('sim-drawer');
        if (d) d.classList.add('hidden');
        this.tuning = false;
        this.controls.release();
      });
      bind('sim-repair-btn', 'click', () => this.repairVehicle(this.vehicleId));
      bind('sim-exit-btn', 'click', () => {
        this.stop();
        if (this.onExit) this.onExit(false);
      });
      bind('sim-line','change', e=>this.setLineMode(e.target.value));
      bind('sim-ruleset', 'change', (e) => {
        this.controls.settings.ruleset = e.target.value;
        this.controls.saveSettings();
      });
      bind('sim-hud-scale', 'input', (e) => {
        const v = Number(e.target.value);
        this.controls.settings.hudScale = v;
        this.controls.saveSettings();
        if (this.hud) this.hud.setScale(v);
        const lbl = document.getElementById('sim-hud-scale-val');
        if (lbl) lbl.textContent = v.toFixed(2) + 'x';
      });
      bind('sim-reset-keys', 'click', () => {
        this.controls.resetBindings();
        this._syncDrawerValues();
      });
    }

    setLineMode(mode) {
      this.controls.settings.lineMode = mode;
      this.controls.saveSettings();
      document.getElementById('sim-line').value = mode;
    }

    _syncDrawerValues() {
      this.refreshSetup?.();
      const s = this.controls.settings;
      const set = (id, prop, val) => {
        const el = document.getElementById(id);
        if (el) el[prop] = val;
      };
      set('sim-line','value',s.lineMode);
      set('sim-ruleset', 'value', s.ruleset);
      set('sim-hud-scale', 'value', s.hudScale);
      set('sim-hud-scale-val', 'textContent', s.hudScale.toFixed(2) + 'x');
      set('sim-unit-btn', 'textContent', 'UNIT: ' + s.unit.toUpperCase());
      set('cam-toggle-btn', 'textContent', 'CAM: ' + s.cameraMode.toUpperCase());
      set('sim-backend-badge', 'textContent', 'PHYSICS: ' + this.world.bridge.backendName.toUpperCase());
    }
  }

  LD.SimApp.SimulatorApp = SimulatorApp;
})();
