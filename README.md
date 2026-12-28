# Lighting Dash

A neon arcade racing game for the browser. Start on the home page, pick a car or a bike in the garage, choose one of six circuits, and race five rivals over three laps.

## 3D Simulator (Phases 3, 4 & 5)

Launch **3D SIMULATOR** from the home screen (alongside **CLASSIC 2D** retro mode).

- **Phase 3 — Vehicle-Specific 3D Physics & Controls (`js/sim/`)**
  - Fixed `120 Hz` simulation loop (`physics-world.js`) decoupled from rendering with pose interpolation.
  - Rapier3D integration (`rapier-bridge.js`) with automatic deterministic pure-JS fallback when offline.
  - Pacejka-inspired tire model (`tire-model.js`), friction ellipse, surface grip multipliers, and optional thermal/wear simulation.
  - Distinct **FWD / RWD / AWD** cars (`vortex-gt`, `thunder-ss`, `apex-rs`, `rally-x`, `civic-fwd`), **Formula 1** (`apex-f1` with high downforce, hybrid ERS & DRS), and **Motorcycles** (`neon-r1` superbike, `shadow-cruiser`, `volt-rx`, `motogp-gp26` prototype with winglets and 64° lean).
  - Progressive analog throttle/brake, Gamepad API support, steering sensitivity & dead-zone, manual/auto transmission with clutch, handbrake, configurable ABS/TC, and nitro strictly restricted to **Arcade** mode.
- **Phase 4 — Collision, Crash & Damage (`js/damage/`)**
  - Oriented XZ vehicle-to-vehicle and barrier impact solver (`collision-system.js`) with severity tiers (`low`/`medium`/`high`), mass-weighted impulses, sliding friction, high-speed clamps, and anti-stuck recovery.
  - Structural damage zones (`damage-model.js`) for cars/F1 and motorcycles (with non-graphic tip-over recovery), non-destructive visual denting/scuffs/cracks/broken lights/detachable cosmetic parts (`visual-damage.js`), pooled sparks/smoke/debris/skid marks (`effects.js`), and full **Garage Repair**.
- **Phase 5 — 3D Cockpits & Premium Racing HUD (`js/cockpit/`, `js/hud/`)**
  - Distinct 3D cockpits per vehicle category (`car`, `f1`, `superbike`, `cruiser`, `motogp`) with animated steering/handlebars, live `CanvasTexture` instrument clusters, F1 Halo & 15 shift LEDs, and mirror/windshield crack hooks.
  - Dark-glass responsive HUD driven strictly by live physics telemetry: km/h ↔ mph toggle, SVG RPM arc + shift strip, gear, timers, live mini-map, opponent deltas, damage silhouettes, context-sensitive ERS/DRS/Nitro/Tire/Lean widgets, and configurable HUD scale (`0.75×`–`1.35×`).

See [`docs/PHYSICS_AND_LIMITATIONS.md`](docs/PHYSICS_AND_LIMITATIONS.md) for equations, vehicle specs, and limitations, and open `tests/acceptance.html` in a browser to run the automated acceptance suite.

## Vehicle Catalogue, Audio, Graphics & Race Modes (Phases 2, 6, 7 & 8)

- **Phase 2 — Vehicle catalogue (`js/vehicles/`, `data/vehicles/`, `tools/build-vehicle-registry.js`)**
  - 40 exact vehicles (10 F1, 10 supercars/hypercars, 10 superbikes, 10 MotoGP) with specs, physics/audio/camera profiles and an asset manifest.
  - No verified licensed GLB/glTF models are available yet: every entry is clearly marked **ASSET UNAVAILABLE** with a labelled placeholder preview (rotate/pitch/multi-angle) and an honest licence record. Never shows a different vehicle under a requested name.
  - Open **VEHICLE CATALOGUE** on the home or garage screen.
- **Phase 6 — Vehicle-specific audio (`js/audio/`)**
  - 18 engine profiles (F1 V6 hybrid, V8, V12, W16, flat-six, inline-4, V4, MotoGP prototypes, electric) with layered RPM audio, shifts, overrun, shutdown, environment, rain/crowd, spatial opponents with Doppler, interior filter, and a persistent mixer (master/engine/tyre/environment/SFX/music, mute). All sounds are **designed synthesis approximations** (no licensed recordings).
  - Open **AUDIO MIXER** on the home, garage or simulator drawer.
- **Phase 7 — Graphics & environments (`js/scene3d/`)**
  - ACES tone mapping, PBR materials, procedural HDR environment map, dynamic shadows, Low/Medium/High/Ultra presets with independent resolution scale, shadows, reflections and effects.
  - Per-track identity for all six circuits: Neon Bay city/neon, Aurora Coast ocean, Sunset Ridge mountains/trees, Midnight City rain/wet streets, Red Mesa desert/dust, Glacier Pass snow/ice; grandstands with spectators, pit building, puddles, weather particles, perf overlay and benchmark.
- **Phase 8 — AI, race modes & progression (`js/racing/`)**
  - Shared rules engine for **Quick Race, Championship, Time Trial, Elimination, Drift Challenge and Endurance**; configurable laps and AI field, AI skill/styles, overtaking, recovery, boundaries; checkpoints with anti-skip, wrong-way detection, positions, results.
  - Credits, rewards, achievements, stats, upgrades with trade-offs, paints, local save, export/import and a server-migration stub. The original seven vehicles plus the three 3D extras are owned from the start.
  - Open **RACE MODES** on the home or garage screen. See [`docs/PHASES_2_6_7_8.md`](docs/PHASES_2_6_7_8.md) for details, honest limitations and the list of items still needed. Run `tests/phases-2-6-7-8.html` for the 30 automated checks.

## Play now

The game needs no build step and no dependencies.

```bash
npm start
```

Then open <http://localhost:3001>. You can also just open `index.html` in a modern browser.

## How the game flows

1. **Home page** — shows your current machine and circuit. Choose **START RACE** or **GARAGE**.
2. **Race setup** — choose one of six circuits. Change your machine here too.
3. **Garage** — compare **4 cars** and **3 bikes** with stat bars, then pick one.
4. **Race** — countdown start, three laps, five rivals, lap timing and a results table.

## Machines

**Cars**

| Model | Top speed | Feel |
| --- | --- | --- |
| Vortex GT | 285 km/h | Balanced sport coupe. Sure brakes and a friendly chassis. |
| Thunder SS | 310 km/h | Muscle car. Huge top end, heavy in bends, weak brakes. |
| Apex RS | 330 km/h | Supercar. Fastest car off the line and on the straights. |
| Rally X | 248 km/h | Rally hatch. Lower top speed, best grip and best on grass. |

**Bikes**

| Model | Top speed | Feel |
| --- | --- | --- |
| Neon R1 | 300 km/h | Sport bike. Quick off the line, leans wide in long bends. |
| Shadow Cruiser | 262 km/h | Heavy cruiser with low-end pull. Calm and steady. |
| Volt RX | 340 km/h | Superbike. Highest top speed in the game, little patience. |

## Circuits

| Circuit | Type | Look |
| --- | --- | --- |
| Neon Bay | Mixed city bay | Night skyline with pink neon |
| Aurora Coast | Fast sweepers | Pink dawn by the sea |
| Sunset Ridge | Hill circuit | Golden hour hills and crests |
| Midnight City | Technical streets | Cyan dusk downtown |
| Red Mesa | Desert climbs | Warm desert rock |
| Glacier Pass | Ice pass | Blue ice walls and tight turns |

Every circuit has its own road layout, hills, skyline, palette and best-lap record.

## Driving model

The car and bike control is a small but real vehicle model, not a simple speed slider:

- **Engine:** power curve with torque that peaks in the mid range and falls at very low and very high rpm. Drive force is power divided by speed, limited by tyre grip.
- **Gearbox:** six-speed automatic with real gear ratios per model. It shifts up near the red line, shifts down when rpm drops, and cuts drive for a moment on each shift.
- **Brakes:** each model has its own brake force. Brake distance depends on speed and mass (for example, the Rally X stops much shorter than the Thunder SS).
- **Reverse:** stop the car, keep holding brake, and it engages reverse. Press gas to go forward again.
- **Resistance:** aero drag, rolling resistance and engine braking when you release the gas.
- **Grass and gravel:** less grip and extra drag. Rally X handles it best.
- **Nitro:** more engine power and a higher rev limit for a short burst. Overtaking a rival refills part of the tank.
- **HUD:** shows speed, gear, RPM bar with red line, nitro and lap data.

## Controls

| Action | Keys |
| --- | --- |
| Gas | `↑` or `W` |
| Brake / Reverse | `↓` or `S` |
| Steer | `←` `→` or `A` `D` |
| Nitro | `Shift` or `Space` |
| Pause | `P` or `Esc` |
| Sound on / off | `M` |
| Start race | `Enter` on the home or circuit screen |

On a touch screen, use the buttons on the left to steer and the buttons on the right for gas, brake and nitro.

In the 3D simulator, the touch pad adds handbrake, nitro and manual gear buttons. It shows automatically on touch devices. Use the **TOUCH** button on the top bar to switch it on or off. The SIMULATOR SETTINGS drawer lists all key bindings.

In RACE MODES (and in the classic circuit list), the selected circuit shows a preview map with its layout, start line and driving direction.

## Project layout

```
index.html          Page and UI overlays (home, race setup, garage, HUD, pause, results, touch pad)
css/style.css       Neon UI styling and responsive layout
js/config.js        Vehicle models, circuits, palettes, rivals, physics preparation
js/utils.js         Math, random and time helpers
js/audio.js         Web Audio engine sound and effects
js/input.js         Keyboard and touch input
js/sprites.js       Code-drawn vehicles (body styles) and roadside props
js/track.js         Seeded circuit builder with road styles
js/renderer.js      Pseudo-3D road renderer and player art
js/race.js          Engine, gearbox, brake physics, AI, laps, collisions and standings
js/main.js          Screens, garage, HUD and the game loop
js/vehicles/        Vehicle catalogue registry, preview and catalogue UI
js/audio/           Shared Web Audio director and mixer UI
js/scene3d/         Three.js scene manager, environments, graphics settings and UI
js/racing/          Race modes, rules director, progression, career/results UI and 3D bridge
js/sim/             Vehicle physics, damage integration and garage bridge
data/vehicles/      Generated vehicle catalogue and asset manifest JSON
tools/              Vehicle catalogue registry generator
tests/              Browser acceptance suites (Phases 3-5 and Phases 2, 6, 7, 8)
server.js           Zero-dependency static server for local play
```

## Credits

Built as an original browser game. The retro pseudo-3D road projection is a classic arcade technique, inspired by OutRun-style racers. Circuit layouts and AI use seeded random numbers, so every circuit is the same on every device.
