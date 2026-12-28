/* Lighting Dash — Phase 8 shared race-mode definitions and rule sets.
 * All modes use the same race engine; only the configuration differs. */
(function () {
  'use strict';

  window.LD = window.LD || {};

  const MODES = {
    quick: {
      id: 'quick', name: 'Quick Race', short: 'QUICK',
      desc: 'Three laps against five rivals. The classic Lighting Dash race.',
      laps: 3, aiCount: 5,
      rules: { grid: true, countdown: true, checkpoints: true, wrongWay: true }
    },
    championship: {
      id: 'championship', name: 'Championship', short: 'CHAMPIONSHIP',
      desc: 'Six rounds on all six circuits. Points decide the champion.',
      laps: 2, aiCount: 5, rounds: 6,
      points: [25, 18, 15, 12, 10, 8],
      rules: { grid: true, countdown: true, checkpoints: true, wrongWay: true, championship: true }
    },
    'time-trial': {
      id: 'time-trial', name: 'Time Trial', short: 'TIME TRIAL',
      desc: 'Empty track. Chase your personal best lap for the selected circuit.',
      laps: 3, aiCount: 0,
      rules: { grid: true, countdown: true, checkpoints: true, wrongWay: true, timeTrial: true }
    },
    elimination: {
      id: 'elimination', name: 'Elimination', short: 'ELIMINATION',
      desc: 'Every 20 seconds the last-place racer is out. Be the survivor.',
      laps: 8, aiCount: 5, eliminateEverySec: 20,
      rules: { grid: true, countdown: true, checkpoints: true, wrongWay: true, elimination: true, eliminateEverySec: 20 }
    },
    drift: {
      id: 'drift', name: 'Drift Challenge', short: 'DRIFT',
      desc: 'Two laps alone. Hold big slides with high speed to build a drift score.',
      laps: 2, aiCount: 0, driftTarget: 12000,
      rules: { grid: true, countdown: true, checkpoints: true, wrongWay: true, drifting: true, driftTarget: 12000 }
    },
    endurance: {
      id: 'endurance', name: 'Endurance', short: 'ENDURANCE',
      desc: 'Twelve laps. Tyres wear and fuel burns faster, so smoothness pays.',
      laps: 12, aiCount: 5, wearMul: 1.5, fuelMul: 1.3,
      rules: { grid: true, countdown: true, checkpoints: true, wrongWay: true, endurance: true, wearMul: 1.5, fuelMul: 1.3 }
    }
  };

  const DIFFICULTIES = {
    easy: { id: 'easy', label: 'Easy', skillMul: 0.86, aggression: 0.55 },
    normal: { id: 'normal', label: 'Normal', skillMul: 1.0, aggression: 1.0 },
    hard: { id: 'hard', label: 'Hard', skillMul: 1.07, aggression: 1.25 }
  };

  const AI_STYLES = [
    { id: 'smooth', label: 'Smooth', latBiasMul: 0.8, brakeCautious: 1.25, overtakeAggro: 0.55 },
    { id: 'aggressive', label: 'Aggressive', latBiasMul: 1.15, brakeCautious: 0.82, overtakeAggro: 1.35 },
    { id: 'defensive', label: 'Defensive', latBiasMul: 0.95, brakeCautious: 1.1, overtakeAggro: 0.75 }
  ];

  function defaultOptions() {
    return {
      modeId: 'quick', laps: null, aiCount: null, difficulty: 'normal', circuitIndex: 0,
      driverName: 'YOU', championship: null
    };
  }

  const RaceModes = {
    ORDER: ['quick', 'championship', 'time-trial', 'elimination', 'drift', 'endurance'],
    MODES: MODES,
    DIFFICULTIES: DIFFICULTIES,
    AI_STYLES: AI_STYLES,
    defaultOptions: defaultOptions,

    list: function () {
      return this.ORDER.map(function (id) { return MODES[id]; });
    },

    get: function (id) {
      return MODES[id] || MODES.quick;
    },

    difficulty: function (id) {
      return DIFFICULTIES[id] || DIFFICULTIES.normal;
    },

    /* Merges a mode with user options into the single config used by the race. */
    configFor: function (modeId, opts) {
      opts = opts || {};
      const mode = this.get(modeId);
      const rules = Object.assign({}, mode.rules);
      const laps = Math.max(1, Math.min(40, Number(opts.laps) || mode.laps));
      /* Time Trial is always solo: ignore any AI count passed in. */
      const rawAi = rules.timeTrial ? 0 : (opts.aiCount == null ? mode.aiCount : Number(opts.aiCount));
      const aiCount = Math.max(0, Math.min(5, rawAi || 0));
      const diff = this.difficulty(opts.difficulty);
      return {
        modeId: mode.id,
        modeName: mode.name,
        desc: mode.desc,
        laps: laps,
        aiCount: aiCount,
        difficulty: diff.id,
        skillMul: diff.skillMul,
        aggression: diff.aggression,
        rules: rules,
        points: mode.points ? mode.points.slice() : null,
        rounds: mode.rounds || 1,
        driftTarget: mode.driftTarget || null,
        eliminateEverySec: mode.eliminateEverySec || null,
        wearMul: mode.wearMul || 1,
        fuelMul: mode.fuelMul || 1,
        circuitIndex: Number(opts.circuitIndex) || 0,
        championship: opts.championship || null
      };
    },

    pointsFor: function (place, modeId) {
      const mode = this.get(modeId);
      const table = mode.points || [10, 7, 5, 3, 2, 1];
      return table[Math.max(0, Math.min(table.length - 1, (place || 1) - 1))] || 0;
    },

    /* Keeps upgrade and mode rules in one place: endurance multiplies wear/fuel. */
    applyModeToProfile: function (profile, cfg) {
      const p = JSON.parse(JSON.stringify(profile));
      if (cfg && cfg.modeId === 'endurance') {
        p.energy.fuelBurnPerKm = Number((p.energy.fuelBurnPerKm * (cfg.fuelMul || 1.5)).toFixed(3));
        p.tire.wearMul = cfg.wearMul || 1.5;
      }
      if (cfg && cfg.rules && cfg.rules.drifting) {
        /* Drift challenge uses a looser rear setup for easier slides. */
        p.tire.peakMu = Number((p.tire.peakMu * 0.94).toFixed(3));
        p.tire.D = p.tire.peakMu;
      }
      return p;
    }
  };

  LD.RaceModes = RaceModes;
})();
