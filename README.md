# Lighting Dash

A neon arcade racing game for the browser. Pick a **car** or a **bike**, choose one of three circuits, and race five rivals over three laps.

## Play now

The game needs no build step and no dependencies.

```bash
npm start
```

Then open <http://localhost:3001>. You can also just open `index.html` in a modern browser.

## Features

- **Two machines with different feel**
  - **Vortex GT (car):** 285 km/h, high grip, steady in corners.
  - **Neon R1 (bike):** 300 km/h, fast off the line, leans hard and drifts wide.
- **Three seeded circuits** — Neon Bay, Sunset Ridge and Midnight City. Each has its own road layout, hills and skyline.
- **Five AI rivals** who follow racing lines, avoid traffic and keep the pack close.
- **Nitro boost** — hold Shift or Space. Overtaking another racer refills part of the tank.
- **Three laps** with lap timing, best lap, live position and a results table.
- **Pseudo-3D road renderer** in plain canvas 2D: curves, crests, fog, parallax city skyline, roadside lamps, palms, billboards and curve warning signs.
- **All art is drawn in code.** No image or audio files are loaded.
- **Sound** made with the Web Audio API: engine pitch follows speed, plus off-road noise, crash, nitro whoosh and countdown beeps.
- **Touch controls** appear on phones and tablets. The layout works in landscape.
- **Best laps are saved** in `localStorage` for each circuit and machine.

## Controls

| Action | Keys |
| --- | --- |
| Gas | `↑` or `W` |
| Brake | `↓` or `S` |
| Steer | `←` `→` or `A` `D` |
| Nitro | `Shift` or `Space` |
| Pause | `P` or `Esc` |
| Sound on / off | `M` |
| Start race | `Enter` on the menu |

On a touch screen, use the buttons on the left to steer and the buttons on the right for gas, brake and nitro.

## Tips

- Stay on the road. Grass slows you down hard.
- The bike turns faster but slides wide in long corners. Ease off the gas or tap the brake.
- Save nitro for the straights. It also widens your view for a speed rush.

## Project layout

```
index.html          Page and UI overlays (menu, HUD, pause, results, touch pad)
css/style.css       Neon UI styling and responsive layout
js/config.js        Vehicle stats, circuits, palettes, rival list
js/utils.js         Math, random and time helpers
js/audio.js         Web Audio engine sound and effects
js/input.js         Keyboard and touch input
js/sprites.js       Code-drawn vehicles and roadside props
js/track.js         Seeded circuit builder
js/renderer.js      Pseudo-3D road renderer and player drawing
js/race.js          Physics, AI, laps, collisions and standings
js/main.js          Menus, HUD and the game loop
server.js           Zero-dependency static server for local play
```

## Credits

Built as an original browser game. The retro pseudo-3D road projection is a classic arcade technique, inspired by OutRun-style racers. Circuit layouts and AI use seeded random numbers, so every circuit is the same on every device.
