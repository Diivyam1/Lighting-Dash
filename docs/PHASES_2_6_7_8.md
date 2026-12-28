# Lighting Dash — Phases 2, 6, 7 & 8

This document describes the vehicle pipeline (Phase 2), the audio system (Phase 6), the graphics/environment upgrade (Phase 7) and the race modes / progression layer (Phase 8), with honest notes on assets, licences and limits.

Open `tests/phases-2-6-7-8.html` in a browser to run the 30 automated checks for these phases. The existing `tests/acceptance.html` still covers Phases 3–5.

---

## Phase 2 — Real vehicle model pipeline

### What exists now

- **Master catalogue (40 exact identities, 10 per category)**
  - Formula 1: McLaren MCL39, Ferrari SF-25, Red Bull RB21, Mercedes W16, Aston Martin AMR25, Alpine A525, Williams FW47, Haas VF-25, Racing Bulls VCARB 02, Sauber C45.
  - Supercars/hypercars: Ferrari SF90 Stradale, Lamborghini Revuelto, McLaren 750S, Bugatti Chiron Super Sport, Koenigsegg Jesko Absolut, Rimac Nevera, Mercedes-AMG One, Aston Martin Valkyrie, Porsche 911 GT2 RS, Ford GT.
  - Superbikes: Ducati Panigale V4 R, BMW M 1000 RR, Kawasaki Ninja H2R, Aprilia RSV4 Factory, Honda CBR1000RR-R Fireblade SP, Yamaha YZF-R1M, Kawasaki ZX-10RR, Ducati Panigale V4 S, Suzuki Hayabusa, MV Agusta F4 RC.
  - MotoGP: Ducati Desmosedici GP25, GP24, Yamaha YZR-M1, Honda RC213V, KTM RC16, Aprilia RS-GP, Suzuki GSX-RR, Honda RC211V, Ducati GP7, Yamaha M1 (2004).
  - Note: a separate `cars-bikes.txt` file was not present in the repository or workspace. The 40 exact names above (from the task brief) are used verbatim and this is recorded in the generated catalogue.
- **Source of truth:** `tools/build-vehicle-registry.js` validates 10 per category and generates:
  - `js/vehicles/catalogue-data.js` (`LD.VehicleCatalogueData`, loaded by the game),
  - `data/vehicles/catalogue.json`,
  - `data/vehicles/assets.manifest.json`.
- **Registry:** `js/vehicles/registry.js` (`LD.VehicleRegistry`) provides lookup by id/category/name, audio and physics profile mapping, asset status, report text, and `loadAsset()` with graceful failure.
- **Every entry records:** id, make, model, category, model year, asset paths, specifications, physics profile, audio profile and camera settings. Powertrains map correctly: Rimac Nevera → `electric-quad-motor`, Ferrari SF90 → `v8-twin-turbo-hybrid`, Lamborghini Revuelto → `v12-naturally-aspirated`, F1 cars → `f1-v6-hybrid-turbo`, MotoGP → `motogp-*` prototype profiles (never a road-bike profile).
- **Catalogue UI (home → VEHICLE CATALOGUE):** category tabs, 40 cards, specs, licence/asset record, missing-asset message, multi-angle placeholder preview (rotate/pitch/auto-rotate/prev/next) and a "TRY LOAD 3D MODEL" action that reports missing assets clearly.

### Assets: what is not available (honest status)

- **0 of 40 GLB/glTF models are present.** No legally verified, redistributable model of these exact vehicles/years was available offline or from a source whose licence could be confirmed. Each entry is therefore marked `status: "unavailable"` with a clearly labelled **PLACEHOLDER PREVIEW** (rotated-box silhouette per body type).
- Licence fields are intentionally `null` / `licenseVerified: false`. No source, creator or licence is invented.
- No other vehicle is ever shown under a requested name. No geometry is claimed to be manufacturer-accurate.
- The 40 catalogue vehicles are **catalogue + placeholder only** and are not selectable for 3D racing yet. The original 10 playable 3D vehicles use the procedural meshes from Phases 3–5.

### To complete Phase 2 properly

1. Obtain licensed GLB/glTF files for each exact vehicle/year (with interior, wheels/brakes, halo/wings, fairings etc.), plus LODs and PBR textures.
2. Fill the licence record per asset (source URL, creator, licence text, attribution, redistribution/editorial-use limits) and run `node tools/build-vehicle-registry.js`.
3. Add a GLTF loader path so `registry.loadAsset(id)` mounts the verified model in the catalogue preview and the 3D garage. Keep the placeholder for any vehicle without a verified asset.

---

## Phase 6 — Immersive vehicle audio

### What exists now

- `js/audio/audio-director.js` — one shared `AudioDirector` (`LD.getAudio()`) for the classic 2D game and the 3D simulator, built on the Web Audio API.
- **18 vehicle-specific profiles** (`LD.AudioStream.PROFILES` / `LD.AudioDirector.PROFILES`):
  - F1 V6 turbo hybrid; V6 turbo hybrid / twin-turbo; V8 naturally aspirated, twin-turbo and twin-turbo hybrid; V12 naturally aspirated; W16 quad-turbo; flat-six turbo; inline-4 turbo, naturally aspirated, supercharged, superbike and big-bore; V4 road superbike; V2 cruiser; MotoGP V4, inline-4, V4 800 and V5; electric quad-motor.
- **Dynamic engine model:** three crossfaded timbre layers driven by RPM (low/mid/high + redline), exhaust/intake noise layer, turbo/supercharger whine or electric motor whine, throttle/load factor, gear-shift cut with overrun pops (petrol only), engine braking, startup/shutdown via `startRace()` / `stopRace()` and `beep()` start lights.
  - Rimac Nevera uses `electric-quad-motor` with no combustion layer, no exhaust noise and zero exhaust events.
  - MotoGP uses dedicated `motogp-*` profiles (higher redline, seamless power, different filter/growl) and never the road-bike `v4-road-superbike` profile.
- **Environmental audio:** tyre squeal (slip + hard braking), road noise, wind, surface layer (asphalt/wet/gravel/grass/snow), rain, crowd and pit ambience; collisions use noise bursts.
- **Spatial audio:** per-opponent voices with stereo pan from relative direction, distance attenuation, pitch Doppler shift, plus interior/exterior filtering and cockpit damping.
- **Mixer UI (home → AUDIO MIXER, garage and simulator drawer):** master, engine, tyre, environment, SFX, music sliders; mute; music on/off; reset; profile label. Settings persist in `localStorage` (`lightingdash.audio.v1`).
- **Lifecycle:** first real gesture unlocks the AudioContext; `stopRace()` plays the shutdown tail, then stops and disconnects every race source and clears opponent voices; leaving to home stops the race audio; pause silences the engine.
- **Sync:** the 3D bridge sends actual RPM fraction, throttle, braking, gear, speed, slip and load each frame; smoothing uses `setTargetAtTime`, with a compressor/limiter on the master bus to avoid clipping. Classic 2D mode keeps its compatibility calls (`setEngine`, `beep`, `crash`, `boost`, `jingle`, `silenceEngine`).

### Honest limitations

- **All sounds are designed Web Audio synthesis approximations, not recorded samples.** No licensed recordings were available. This is labelled in the mixer UI, in each profile descriptor (`approximation: true`) and in `getDebugState()`.
- No convolution reverb impulse responses are included; spatial width uses panning/Doppler/filtering only.
- Verified in a desktop Chromium browser with a suspended/resumed AudioContext (graph builds, shifts/pops/opponents/teardown counted). Real-speaker listening and phone audio were not tested.

### To complete Phase 6 properly

1. Record or license multi-RPM recordings for each engine family, loop/crossfade them, and keep synthesis as fallback. Update the label to "recorded" only when rights are verified.
2. Add convolution/algorithmic reverbs per environment (tunnel, city, coast, desert, ice).
3. Listen-test on real speakers, headphones and phones; tune mix balance, Doppler strength and interior damping.

---

## Phase 7 — High-fidelity graphics and environments

### What exists now

- `js/scene3d/graphics-settings.js` — Low / Medium / High / Ultra presets, device capability detection (renderer string, cores, memory, DPR), safe defaults, persistent overrides (`lightingdash.graphics.v1`) for resolution scale, shadows, reflections, effects and texture quality.
- `js/scene3d/scene-manager.js` — ACES Filmic tone mapping, sRGB output, PBR materials, PMREM-generated environment map from a procedural sky (no external HDR needed), sun directional light with camera-following shadows, hemisphere/ambient fill, dynamic shadow map size/distance per preset, fog control, resize with resolution-scale cap, renderer info/perf stats (`getPerfStats`).
- `js/scene3d/environment.js` — per-track identity and scenery:
  - **Neon Bay** — city blocks with lit windows, neon signs, grandstands, pit building, puddles.
  - **Aurora Coast** — ocean plane, coastal grandstands/pit, dawn palette.
  - **Sunset Ridge** — trees, mountain ridge scrub, warm sunset lighting.
  - **Midnight City** — dense lit buildings, neon signs, **rain** particles and wet asphalt.
  - **Red Mesa** — rocks, scrub, **dust** particles, desert palette.
  - **Glacier Pass** — **snow** particles, ice walls, cold palette.
  - Shared: grandstands with instanced spectators, pit building, trees/rocks, puddles, wet-road material shift, rain/snow/dust particle systems that follow the camera, procedural sky/env map.
- `js/scene3d/graphics-ui.js` — simulator drawer controls (quality preset, resolution scale, shadows, reflections, effects, GPU tier label), perf readout HUD (`FPS · FRAME ms · DRAW · TRI · TEX · HEAP · preset @ scale`), and a benchmark button producing a frame-time report. Vehicle paint/metal/glass materials get env-map polish.
- Weather/atmosphere is applied per circuit in both the scene manager and the audio environment (rain/wet sounds on Midnight City, reduced crowd in Time Trial, etc.).

### Honest limitations

- Post-processing effects (motion blur, bloom/lens glare) are **not** enabled; only selective particle effects, skid marks, damage sparks/smoke and env-map reflections are used. This favours clarity and frame rate.
- Environment map is procedural, not a downloaded HDR panorama.
- No compressed texture pipeline (KTX2/Basis) yet; procedural CanvasTextures are used for windows, etc.
- Performance was spot-checked in one cloud Chromium instance (software GL): Low preset on Midnight City reported ~43 FPS / 23 ms frame with ~495 draw calls, 8k triangles; Ultra was not benchmarked across devices. No mobile/phone GPU measurements.

### To complete Phase 7 properly

1. Benchmark all six circuits at Low/Medium/High/Ultra on real target devices (desktop, laptop iGPU, phone) and record FPS/frame time/memory/artifacts.
2. Add optional post-processing (bloom/lens flare/motion blur) gated by Ultra with a clear off switch, and verify no artifacts.
3. Add real HDR environment maps and optionally KTX2 textures; add LOD levels for models once GLBs exist.
4. Visual review on real hardware (headlights/taillights, puddles, spectators, weather balance).

---

## Phase 8 — AI opponents, race modes and progression

### What exists now

- `js/racing/race-modes.js` — six modes using **one shared race engine**:
  - **Quick Race** (3 laps, 5 rivals), **Championship** (6 rounds, 25-18-15-12-10-8 points, season table), **Time Trial** (solo always, 3 laps, ghosts of best lap saved locally), **Elimination** (last place eliminated every 20 s), **Drift Challenge** (looser rear setup, drift score/angle/combo HUD), **Endurance** (12 laps, higher tyre wear and fuel burn).
  - Difficulties Easy/Normal/Hard scale AI skill and aggression; AI driving styles smooth/aggressive/defensive.
- `js/racing/race-director.js` — shared rules engine: 12 checkpoints per lap with teleport/skip protection (jumps over more than 3 sectors are not counted and flag the lap), wrong-way detection from velocity against track tangent, standings from laps/checkpoints/progress with eliminated racers last, finish/results computation with estimated times for non-finishers, elimination timer, drift scoring.
- **AI opponents:** configurable field size (0–5), racing-line waypoints, corner braking, lane bias, style modifiers, overtaking offsets, off-track recovery steering, and hard containment inside track boundaries; eliminated AI racers stop.
- **Race flow:** grid + 3-2-1 countdown, configurable laps (1–40), checkpoints, live position, wrong-way warning, finish detection, results overlay with rewards, achievements and championship table; next round / race again / home.
- `js/racing/progression.js` (`LD.Progression`, localStorage `lightingdash.profile.v1`):
  - 2500 starting credits; the **original seven vehicles** (`vortex-gt`, `thunder-ss`, `apex-rs`, `rally-x`, `neon-r1`, `shadow-cruiser`, `volt-rx`) plus the three 3D extras (`civic-fwd`, `apex-f1`, `motogp-gp26`) are owned from the start — no grinding wall.
  - Race rewards, achievement bonuses, 9 achievements, stats (races, wins, podiums, distance, top speed, best drift, best laps, modes, championships), 4 upgrade types with costs and explicit trade-offs (engine: +6% power but +8 kg, +4% fuel burn, +8% heat risk; tyres: grip + drag; brakes: braking force + weight; weight: mass reduction + cost), 4 paints (factory/midnight/chrome/neon) with unlock conditions.
  - Save export/import, `mergeRemoteProfile()` rule (max credits, union owned/achievements, best laps) and a `migrateToServer(apiBase)` stub documenting the future `/profiles` endpoint.
- `js/racing/sim-bridge.js` patches the existing `SimulatorApp` prototype (no duplicated engine): configurable laps/AI, mode rules, upgrades/paint applied to the player profile, AI style/overtaking/recovery, director updates, audio sync/opponents, finalize → results overlay + rewards + championship.
- `js/racing/career-ui.js` and `js/racing/sim-results-ui.js` — Race Modes & Progression screen (modes, upgrades & paint, awards & stats) and results overlay.

### Also fixed during integration

- The 3D physics spawn placed cars at `height * 0.5` above the ground, which left suspension raycasts out of reach on several profiles (wheels ungrounded, zero speed). Vehicles now spawn at suspension ride height and follow track elevation in `PhysicsWorld`.
- `SimulatorApp` always used 3 laps; the shared bridge now sets `app.laps` from the mode configuration. Time Trial ignores any AI count and runs solo.

### Honest limitations

- Online/server profiles are not implemented (no account backend); local save is authoritative.
- Tested a full Quick Race end-to-end (solo + 2 AI, 1 lap) with results, rewards and save update, plus unit checks for every mode rule. Championship multi-round flow, Elimination live match, Drift live match and Endurance live match were verified at the rules/config level, not by playing full sessions each.
- AI/vehicle balance, drift targets and endurance wear rates need play-tuning.
- Rapid input automation was used for the test driver, not a human playtest.

### To complete Phase 8 properly

1. Play-test every mode end-to-end in 3D (including a full 6-round Championship) and tune AI difficulty, drift targets, elimination pacing, rewards and upgrade costs.
2. Add a server profile backend and wire `migrateToServer` / `mergeRemoteProfile` to real accounts for online play and leaderboards.
3. Add ghost replay data for Time Trial and per-mode tutorial/help text.

---

## Summary of items still needed

1. **Licensed GLB/glTF models** for the 40 exact vehicles (with licence/attribution records, LODs, PBR textures) and a GLTF loading path; they are currently catalogue-only placeholders.
2. **Licensed audio recordings** for authentic engine sounds; current audio is labelled synthesis.
3. **Real-device testing**: phones, tablets, low-end GPUs, real speakers/headphones, touch controls with the new overlays.
4. **Graphics QA**: all six circuits × four presets with recorded FPS/frame time/memory/artifacts; optional post-processing (bloom/motion blur) and HDR maps.
5. **Full play-through tuning** of all six race modes, AI balance, economy and progression.
6. **Online profile backend** with account login for server-side saves/leaderboards.
7. **Rapier CDN URL** returns 404 in this environment; the game runs on the deterministic fallback physics backend (`fallback-3d`). Rapier WASM integration was not verified.
