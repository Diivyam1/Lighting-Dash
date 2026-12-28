# Lighting Dash 3D — Physics, Collision & Cockpit Architecture

This document explains the simulation model implemented across **Phase 3 (Physics & Controls)**, **Phase 4 (Collision, Crash & Damage)**, and **Phase 5 (3D Cockpits & Racing HUD)**, including approximations and known limitations.

## 1. Fixed-Timestep Simulation Architecture

- Simulation runs on a fixed `1/120 s` (120 Hz) physics step inside `js/sim/physics-world.js`, strictly decoupled from `requestAnimationFrame` display refresh rates.
- An accumulator collects clamped frame delta (`<= 50 ms`) and emits interpolation factor `alpha` so rendering at 60, 120, or 144 Hz stays smooth without changing braking distances, lap times, or collision outcomes.
- **Rapier3D Foundation (`js/sim/rapier-bridge.js`):** Loads `@dimforge/rapier3d-compat` via ES module import when online and WebAssembly is available. When offline (or in headless tests), it seamlessly uses a deterministic pure-JS SI-unit 3D rigid-body and raycast fallback and reports the active backend name (`rapier3d` vs `fallback-3d`).

## 2. Vehicle-Specific Dynamics (`js/sim/vehicles.js`)

Every vehicle uses its own SI-unit specification and handling profile:

| Vehicle | Class | Drivetrain | Mass (kg) | Power (kW) | Redline (RPM) | Special Dynamics |
| --- | --- | --- | ---: | ---: | ---: | --- |
| Vortex GT | Car | RWD | 1320 | 245 | 7,200 | Balanced sports coupe, progressive oversteer |
| Thunder SS | Car | RWD | 1650 | 358 | 6,400 | Heavy V8 muscle, low-end torque, softer suspension |
| Apex RS | Car | AWD | 1250 | 478 | 8,600 | Mid-engine AWD supercar (34/66 split), carbon brakes |
| Rally X | Car | AWD | 1280 | 228 | 6,800 | Tall gravel suspension, 50/50 AWD, strong handbrake |
| Strada FWD | Car | FWD | 1190 | 208 | 7,100 | Front-bias 62/38, power understeer, lift-off rotation |
| Apex F1-26 | F1 | RWD | 798 | 560 + 120 ERS | 15,000 | High downforce, slick tires, ERS energy, active DRS |
| Neon R1 | Superbike | RWD | 202 + 72 | 152 | 14,000 | Countersteer lean to 56°, wheelie impulse |
| Shadow Cruiser | Cruiser | RWD | 295 + 78 | 70 | 6,800 | Long wheelbase, low-end V-twin, 38° lean clearance |
| Volt RX | Superbike | RWD | 196 + 70 | 164 | 14,500 | Track-tuned geometry, 59° lean, sharper brakes |
| GP-26 Proto | MotoGP | RWD | 157 + 68 | 215 | 18,000 | Seamless box, winglets curb wheelie, 64° lean |

### Cars & Formula 1 (`js/sim/car-dynamics.js`)
- Four-wheel raycast suspension with per-corner spring stiffness ($k \cdot x$), asymmetric bump/rebound damping ($c \cdot \dot{x}$), and front/rear anti-roll bars.
- Dynamic longitudinal and lateral weight transfer scaled from CoG height, wheelbase, and track width.
- Ackermann-weighted front wheel steering angle with speed-sensitive reduction.
- Separate **FWD**, **RWD**, and **AWD** torque splits with limited-slip differential lock bias (`lockAccel` / `lockCoast`).
- Aerodynamic drag ($0.5 \rho v^2 C_d A$) and separate front/rear downforce ($0.5 \rho v^2 C_l A$). F1 DRS reduces drag and downforce when active above 140 km/h on straights.
- Configurable **ABS** (pulses brake slip at lockup threshold) and **TC** (cuts drive slip at wheelspin threshold).
- **Nitro** is strictly gated to `RULESET.ARCADE` and disabled on authentic F1 and MotoGP machines.

### Motorcycles (`js/sim/moto-dynamics.js`)
- Dedicated 2-wheel model (not a 4-wheel car disguised as a bike).
- Countersteering roll impulse driving lean-angle dynamics with speed-dependent stabilization.
- Independent front/rear telescopic suspension dive & squat.
- Camber thrust contribution in the tire model (`js/sim/tire-model.js`).
- Pitch wheelie torque under hard launch (moderated by anti-wheelie and MotoGP winglet front downforce) and stoppie pitch under heavy front braking.
- Non-graphic controlled fall & automatic upright recovery after severe impacts.

### Tires (`js/sim/tire-model.js`)
- Pacejka Magic Formula shape with combined longitudinal/lateral friction ellipse clamping.
- Subtle normal-load sensitivity, surface grip multipliers (`asphalt`, `curb`, `wet`, `gravel`, `grass`), and thermal/wear curves (shown on the HUD only when tire simulation is enabled).

## 3. Collision, Crash & Damage (`js/damage/`)

- Oriented XZ overlap + vertical check for vehicle-to-vehicle collisions, plus closed-loop track barrier plane resolution (`collision-system.js`).
- Mass- and velocity-dependent impulse responses with restitution clamped for high-speed stability, tangent sliding friction, positional overlap separation, and anti-stuck recovery.
- Zone-specific structural damage (`damage-model.js`) for cars/F1 (`frontBumper`, `rearBumper`, `leftSide`, `rightSide`, `hood`, `roof`, `windshield`, `headlightL/R`, `taillightL/R`, `suspensionFL/FR/RL/RR`, `engine`, `aeroFront`, `aeroRear`) and motorcycles (`frontFairing`, `leftFairing`, `rightFairing`, `tail`, `fork`, `engine`, `tires`).
- Non-destructive visual damage (`visual-damage.js`) backs up pristine vertex buffers before denting so **Garage Repair** restores assets completely without corruption.
- Pooled effects (`effects.js`) provide impact sparks, dust/smoke plumes, bouncing debris, persistent fading skid marks, camera shake, and cooldown-gated impact audio hooks.

## 4. Approximations & Known Limitations

1. **Tire Model:** Uses a steady-state simplified Pacejka curve with estimated longitudinal slip ratio from force demand rather than full transient relaxation-length tire integration and separate wheel rotational inertia ODEs.
2. **Track Banking:** Road surfaces assume predominantly vertical contact normal (`normalY ≈ 1.0`); heavily banked ovals are not currently authored.
3. **Rigid-Body Sync:** In Rapier3D mode, Rapier validates dynamic contacts and collision events while custom vehicle dynamics remain authoritative for yaw/pitch/roll/suspension forces to keep F1 and motorcycle handling crisp and jitter-free.
4. **Damage Visuals:** Procedural geometry denting and canvas crack overlays are used instead of pre-authored glTF morph targets (since this zero-build repository generates vehicle meshes procedurally).
5. **External CDN Assets:** Three.js and Rapier3D load via CDN ES modules when online; offline environments automatically use the built-in 2D retro renderer and fallback 3D physics backend.
6. **Mirrors:** Cockpit mirrors use stylized reflective panels rather than full multi-pass planar render targets to maintain high frame rates in browser software/integrated GPUs.
