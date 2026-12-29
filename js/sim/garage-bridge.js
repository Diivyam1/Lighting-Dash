/* Lighting Dash 3D — bridges extended vehicle roster (FWD, F1, MotoGP) and Garage Repair into the UI. */
(function () {
  'use strict';

  const C = LD.CONFIG;
  const Vehicles = LD.Sim.VEHICLES;

  /* Add extended Phase 3 vehicle profiles to legacy garage lists so they appear cleanly everywhere. */
  const EXTRA_CAR_KEYS = ['civic-fwd', 'apex-f1'];
  const EXTRA_BIKE_KEYS = ['motogp-gp26'];

  function addLegacyProxy(id) {
    if (C.vehicles[id]) return;
    const p = Vehicles.get(id);
    if (!p) return;
    const isF1 = p.category === 'f1';
    const isMotoGP = p.category === 'motogp';
    C.vehicles[id] = {
      id: p.id,
      name: p.name,
      type: p.type,
      label: p.label,
      style: isF1 ? 'super' : (isMotoGP ? 'super' : 'rally'),
      desc: p.desc,
      maxSpeedKmh: p.maxSpeedKmh,
      boostKmh: p.maxSpeedKmh + 18,
      mass: p.mass,
      drag: p.aero.cdA * 0.55,
      rollCrr: p.tire.rollCrr,
      traction: Math.min(1.0, p.tire.peakMu * 0.65),
      brakeForce: p.brakes.maxForce,
      engineBrake: p.engine.engineBrakeNm * 12,
      idleRpm: p.engine.idleRpm,
      redlineRpm: p.engine.redlineRpm,
      peakFrac: 0.66,
      shiftTime: p.engine.shiftTime,
      finalDrive: p.engine.finalDrive,
      wheelRadius: p.wheelRadius,
      steer: isF1 ? 2.65 : (isMotoGP ? 3.0 : 2.35),
      centrifugal: isF1 ? 0.22 : 0.30,
      offroadGrip: p.tire.offroadGrip,
      hitHalf: p.type === 'bike' ? 0.10 : 0.14,
      hitLong: p.type === 'bike' ? 255 : 320,
      worldWidth: p.type === 'bike' ? 360 : 540,
      cameraHeight: p.type === 'bike' ? 1020 : 1120,
      colors: p.colors,
      stats: p.stats
    };
    const ms = p.maxSpeedKmh / 3.6;
    C.vehicles[id].maxSpeedMs = ms;
    C.vehicles[id].boostMaxMs = (p.maxSpeedKmh + 18) / 3.6;
    C.vehicles[id].roll = p.mass * C.gravity * p.tire.rollCrr;
    C.vehicles[id].power = p.engine.peakPowerKw * 1000;
    C.vehicles[id].gearRatios = p.engine.gearRatios;
    C.vehicles[id].launchRpm = p.engine.redlineRpm * 0.55;
    C.vehicles[id].reverseMaxMs = p.type === 'car' ? 6.5 : 3.5;
    C.vehicles[id].reverseForce = p.mass * 2.4;
    C.vehicles[id].maxSpeed = p.maxSpeedKmh * C.speedKmhDivisor;
    C.vehicles[id].aiAccel = 12000;
    C.vehicles[id].aiBrake = 26000;
  }

  EXTRA_CAR_KEYS.forEach((id) => {
    addLegacyProxy(id);
    if (!C.carModels.includes(id)) C.carModels.push(id);
  });
  EXTRA_BIKE_KEYS.forEach((id) => {
    addLegacyProxy(id);
    if (!C.bikeModels.includes(id)) C.bikeModels.push(id);
  });

  window.addEventListener('DOMContentLoaded', () => {
    const audio = LD.getAudio();
    const simApp = new LD.SimApp.SimulatorApp({
      canvas: document.getElementById('game3d'),
      hudContainer: document.getElementById('hud-3d'),
      audio: audio,
      onExit: () => {
        if (LD.getAudio()) LD.getAudio().stopRace();
        ['sim-results', 'race-modes', 'catalogue'].forEach((id) => {
          const el = document.getElementById(id);
          if (el) el.classList.add('hidden');
        });
        const home = document.getElementById('home');
        if (home) home.classList.remove('hidden');
        simApp.updateRepairUI();
        if (LD.CareerUI && LD.CareerUI.refresh) LD.CareerUI.refresh();
      }
    });
    window.LD.simApp = simApp;

    if (new URLSearchParams(location.search).get('demo') === '1') {
      let tries = 0;
      const timer = setInterval(() => {
        tries++;
        if (!LD.simApp || LD.simApp.active || LD.simApp._starting) return;
        if (tries > 30) { clearInterval(timer); return; }
        LD.simApp.startDemo(0, 6);
      }, 400);
    }

    const getSelectedVehicle = () => {
      const card = document.querySelector('#garage-cards .model-card.selected');
      if (card && card.dataset.model) return card.dataset.model;
      const label = document.getElementById('home-machine');
      if (label) {
        const txt = label.textContent || '';
        const match = Object.keys(C.vehicles).find((k) => txt.startsWith(C.vehicles[k].name));
        if (match) return match;
      }
      return 'vortex-gt';
    };

    const getSelectedCircuit = () => {
      const card = document.querySelector('#circuit-cards .track-card.selected');
      return card ? Number(card.dataset.circuit) || 0 : 0;
    };

    const launch3D = document.getElementById('home-3d-btn');
    if (launch3D) {
      launch3D.addEventListener('click', () => {
        audio.unlock();
        ['home', 'race-setup', 'garage', 'results', 'pause', 'hud'].forEach((id) => {
          const el = document.getElementById(id);
          if (el) el.classList.add('hidden');
        });
        LD.SimBridge.launch({ circuitIndex:getSelectedCircuit() });
      });
    }

    const repairBtn = document.getElementById('garage-repair-btn');
    if (repairBtn) {
      repairBtn.addEventListener('click', () => {
        simApp.repairVehicle(getSelectedVehicle());
      });
    }

    const garageBtn = document.getElementById('home-garage-btn');
    if (garageBtn) {
      garageBtn.addEventListener('click', () => setTimeout(() => simApp.updateRepairUI(), 30));
    }
  });
})();
