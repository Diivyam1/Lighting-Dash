# Lighting Dash

A neon arcade racing game for the browser. Start on the home page, pick a car or a bike in the garage, choose one of six circuits, and race five rivals over three laps.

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
server.js           Zero-dependency static server for local play
```

## Credits

Built as an original browser game. The retro pseudo-3D road projection is a classic arcade technique, inspired by OutRun-style racers. Circuit layouts and AI use seeded random numbers, so every circuit is the same on every device.
