# Lighting Dash

Race cars and motorcycles in WebGL, or pick **Classic 2D** for the original arcade game. All 40 machines in the 3D garage are available from the start.

## Realism pass

Run `node tools/offline.js Lighting-Dash-realistic.html` to package the local game with its vehicles, renderer and audio. Open the resulting HTML directly for guest play. Use the server below for accounts.

- Road albedo and roughness now share four worn tyre paths and a centre seam. The texture repeats approximately every 22 metres. Rain darkens the surface, breaks up reflections and produces short-lived spray from the rear axle.
- The sky, terrain and paint respond to weather. The studio has a brushed platform. Painted panels, smoked glass, slicks, intake recesses and forged metal use separate finishes.
- F8 displays frame statistics. With automatic optimization enabled, sustained overload reduces shadow resolution, then mirror frequency and finally drawing resolution without modifying the saved preset. The earlier benchmark in the QA report predates these changes.
- `node tests/realism.js` measures generated asphalt buffers, checks fleet finish names, simulates frame pressure and checks tyre and wind audio parameters. These tests do not measure GPU frame rate or final screen brightness.

## Driver accounts and live telemetry

Use **Node.js 24** and run `node server.js` from the repository root. Open [localhost:3001](http://localhost:3001). No package installation is required. The server creates and migrates SQLite at `~/.lighting-dash/players.sqlite`. Override the path with `LD_DATABASE` before startup if needed. Keep the database outside the web directory.

Select **Sign in** and then **New driver? Create account**. Each driver has a separate career. Create a single-use recovery code in your profile before you need it. A star next to your name indicates unsaved changes or a sync issue. Open your profile for details. Guest progress stays separate. The single-file offline export supports guest play only.

Press **F8** in a 3D race to toggle live frame, physics, rendering, particle and memory statistics. Low is the best starting point for 60 FPS on the tested laptop. Higher presets add wet-road reflections, bloom, fog and grading. Ultra adds ambient occlusion.

See [setup, migrations, performance comparison, test coverage and licenses](docs/DRIVER_AND_RENDERING_QA.md). Run `npm test` with npm installed, or run the seven Node scripts listed in package.json individually.

## Phase 4.1 driving notes

In a normal 3D race, **D** steers right even when held. To watch the AI drive, open the game with `?demo=1` for a single spectator session. When resuming or reconnecting a controller, centre the stick and release the triggers before driving. Brake takes priority over throttle.

Engines use original Web Audio synthesis. The firing patterns approximate different engine families. They are not manufacturer recordings. RPM, throttle, boost and gear changes shape the sound, while tyre slip and road conditions drive the noise layers. Rival voices use relative motion and distance.

### Reproduce the checks

Run `node tests/phase41.js` for four vehicle classes, grip changes, impacts, AI separation, frame rates and endurance. Run `node tests/race-controls.js`, `node tests/apex.js`, `node tests/weather.js` and `node tests/storm.js` for additional fleet and control coverage.

Build a separate test page with `node tools/offline.js check41.html --checks`. Open it in Chrome, click **Run Phase 4.1 checks**, and keep the tab active without pressing driving keys. The test launches four races, sends keyboard events and samples the engine bus. Expect four PASS lines followed by COMPLETE. Omit `--checks` for the playable build.

## Play

Run `node server.js` from this directory and open [localhost:3001](http://localhost:3001) in a browser with hardware acceleration enabled. Three.js, Rapier and the vehicle files are bundled in this repository. No package installation is required.

For a single file that works without a server, run `node tools/offline.js` and open **Lighting-Dash.html** in Chrome or Edge. Use the generated file when playing directly from disk. Loading the source index from disk may block module and model requests.

1. Choose **Garage**, pick a class and machine, then press **Select vehicle**. Drag the model to turn it. The home screen remembers the selection on this browser.
2. **Quick race** starts a three-lap race against five rivals from the same vehicle class. **Events & circuits** lets you set a different circuit, mode, difficulty, lap count and field size.
3. **Driving settings** controls automatic or manual shifting, steering, ABS, traction control, graphics, weather and time of day. Choose **Thunderstorm** for rain, road spray and lightning. Lightning can be switched off independently. Reduced-motion settings also disable flashes and automatic showroom spin by default.

## 3D rendering pipeline

The 3D mode uses a Three.js/WebGL2 renderer with procedural PBR maps, planar wet-road
reflections, emissive bloom, volumetric haze/light shafts, instanced trackside detail
and a cinematic grade pass. The pipeline lives in `js/scene3d/` and is documented in
[`docs/RENDERING_PIPELINE.md`](docs/RENDERING_PIPELINE.md), including the architecture,
research references, remaining AAA roadmap and acceptance criteria.

Quality presets are Low/Medium/High/Ultra. The video panel exposes resolution scale,
shadows, reflections, effects, color grade strength, bloom, volumetric fog, performance
readout and a 5-second benchmark. Graphics choices persist in the browser and apply
without restarting the race. The planar reflection is intentionally limited to the wet
road/apron; volumetric haze/shafts are a performant atmospheric approximation rather
than a full raymarched volume. See the roadmap for known limits and the next iteration.

## Vehicle setups

Open **Driving settings** on the home screen or **Settings** during a 3D race. Opening the panel on track suspends driving and race timing. **Done** resumes the session. The selected vehicle has three independent setups saved in the browser on this device.

| Setup | Starting point |
| --- | --- |
| Road | Balanced steering, throttle and brakes. Inherits your earlier input preferences on first use. |
| Attack | Faster steering and throttle, stronger brakes, less stability assistance and more downforce on cars. |
| Rain | Gentler pedal inputs, more stability and higher downforce on cars. Set weather separately under **Race**. |

Each slot stores steering response, gamepad dead zone, throttle response, brake pressure, front bias, transmission, ABS and traction control. On cars, additional downforce increases drag. On bikes, lean response and wheelie control replace stability and aero. Chase distance and field of view are also saved per slot. **Reset setup** restores only the active slot. The Race, Graphics and Controls pages contain global preferences and the key guide.

## Racing line

Follow the arrows through each bend. Cyan marks Neon Bay, mint marks Aurora Coast, lime marks Sunset Ridge, violet marks Midnight City, blue marks Red Mesa and pink marks Glacier Pass. **Amber** advises lifting, and **red** advises braking. The number above the road is a suggested speed for your current position in the selected units. Compact screens prioritise the arrows.

The guide estimates a line and braking speeds from curvature, grip, vehicle mass, brakes and downforce. It cannot account for other drivers, damage, tyre heat or a different approach line. Drive to the available space. Press **L** or open **Race** to cycle between the full line, braking zones and off.

## 3D driving

| Input | Action |
| --- | --- |
| W or up arrow | Accelerate |
| S or down arrow | Brake. Hold after stopping to reverse an automatic car |
| A and D or left and right arrows | Steer a car or lean a bike |
| Space | Use the handbrake on supported cars or the rear brake on a bike |
| Q and E | Shift down and up in manual mode |
| C | Hold the clutch in manual mode |
| Shift | Request overboost under load on turbo engines, or nitro where allowed in Arcade |
| R and F | Hold DRS or change ERS strategy on supported vehicles |
| V | Cycle camera |
| L | Cycle racing line |
| H | Repair |
| P or Esc | Pause or resume |
| M | Toggle sound |

The touch pad includes steering, brake, accelerator, rear brake, boost and manual shift buttons. Use **Touch** on the race toolbar to toggle it. The speedometer, race timing and minimap follow the simulation.

## Circuits

| Circuit | 3D lap | Character |
| --- | ---: | --- |
| Neon Bay | 3.78 km | Neon waterfront with a double sweep |
| Aurora Coast | 3.96 km | Open, fast bends along the ocean |
| Sunset Ridge | 4.25 km | Hills and linked turns |
| Midnight City | 3.64 km | Tight streets with wet conditions by default |
| Red Mesa | 4.16 km | Desert climbs and dust |
| Glacier Pass | 4.42 km | Snow and mountain switchbacks |

The three-and-a-half-minute lighting cycle starts at a circuit-specific time. Fixed day and night are available. Wet conditions reduce tyre grip for the whole field. Classic 2D keeps its own machines, controls and longer procedural routes.

## Models and simulation

The Blender models are original exterior concepts with simplified liveries and shared parametric construction within classes. They approximate the listed vehicles. They are not manufacturer scans, engineering models or measured reproductions. The catalogue figures are reference targets. Handling, telemetry, engine audio, rider movement, damage and weather are game simulations.

- `assets/vehicles` contains 40 GLBs with a body and separately animated wheels. The game can fall back to a simplified class mesh if a race asset fails to load.
- `blender/export_garage.py` converts the separate Blender source collection. With that collection available, run `blender -b --python blender/export_garage.py -- "../3D models"` to regenerate the GLBs. This overwrites the generated assets.
- `node tools/build-vehicle-registry.js` regenerates the JS catalogue, JSON catalogue and asset manifest.
- `node tools/train-drivers.js` optimizes steering lookahead, steering gain, cornering and braking parameters through simulated laps. It rewrites `js/racing/policy.js`. Rivals use these parameters alongside traffic checks, lane selection and distinct driving styles. The controller uses no human telemetry.
- `node tests/apex.js` checks saved setups, wet steering, automatic reverse, guide speeds on all six tracks, tyre marks and chase framing.
- `node tests/race-controls.js` checks grid order, time gaps, elimination, restarting, manual shift inputs and automatic pausing when the tab is hidden.
- `node tests/storm.js` checks the GLB structure and wheel assemblies, acceleration and braking for 40 vehicles, shift protection, boost cooling and 24 solo AI laps.
- `node tests/weather.js` builds six track scenes with local weather, storm and clear presets. It checks the Three.js scene data without a GPU. For a visual check, run a race with each class, inspect the minimap and switch weather during a race.

Older browser test pages are in `tests/acceptance.html` and `tests/phases-2-6-7-8.html`. The phase documents in `docs/` describe earlier builds.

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
server.js           Local HTTP server with SQLite driver accounts
```

## Credits

Built as an original browser game. The retro pseudo-3D road projection is a classic arcade technique, inspired by OutRun-style racers. The six 3D circuit layouts use fixed control points.
