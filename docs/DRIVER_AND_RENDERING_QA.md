# Driver accounts and wet-weather QA

## Data flow

The Node 24 server serves the game and a same-origin JSON API. It injects a private, uncached snapshot into the page before the game scripts read their settings. Guests retain their original browser saves. A new driver starts a separate career. Registered saves come from SQLite. Race history and lap records cover the 3D simulator. Classic 2D retains its separate best-time keys.

- POST /api/register and /api/login accept a driver name and password. Names are case-insensitive and have 3-24 ASCII letters, digits, underscores or hyphens. Passwords have 12-128 characters. Node crypto uses a random salt and asynchronous scrypt (N 131072, r 8, p 1). Authentication attempts and concurrent derivations are limited.
- Session cookies are HttpOnly and SameSite Strict, expire after seven days and use Secure with an HTTPS origin. Only a token digest is stored in SQLite. Mutations require the configured origin and JSON. Logout revokes the active session. A storage notification refreshes tabs after identity changes.
- Generate a recovery code from a signed-in profile by confirming the current password. Store it privately. Generating another invalidates the previous one. POST /api/recover consumes the code and revokes previous sessions in one transaction. No email service is configured. Losing both password and code prevents self-service recovery.
- GET /api/me and the initial snapshot use the session identity. The profile shows recent finishes and track records. All six circuits remain available by design. Existing modes, challenges tracked by achievements, upgrades, credits, cosmetics, personal statistics and best laps use the existing progression format.
- POST /api/save validates the session owner and revision, then atomically upserts changed values and inserts uniquely identified finishes. Lap records retain the minimum time. Fleet selection, track, setup sheets, graphics, weather, audio and controls use the same adapter. Writes are event-driven, with a 300 ms debounce and immediate scheduling for finishes.
- A per-driver browser journal holds pending edits through refresh. Network retry backs off to 30 seconds. A stale version stops writes and asks for review on reload if values differ. Keep only one active driving tab per account. Two simultaneous offline tabs can compete for one journal. Clearing site data or disabling browser storage can remove unsent edits. On shared computers, finish syncing before signing out. Pending edits are local to the browser and are not encrypted. Never store passwords or recovery codes there.

### Operations

The default database is ~/.lighting-dash/players.sqlite. Set LD_DATABASE to a private path ending in .sqlite on persistent storage. No database password is needed. Startup runs schema.sql for a fresh database and applies the version 2 recovery migration in accounts.js. Foreign keys link sessions, saves and races to users. Indexes cover expiry, ownership, recent finishes and track times. Stop the server before copying the database and its WAL files, or use a SQLite online backup.

Use the default loopback binding for local play. For a hosted deployment, put the process behind HTTPS, set LD_ORIGIN to the exact public HTTPS origin without a trailing slash and forward the original Host header. Set PORT and HOST only as needed. The in-process limiter uses the socket IP, so add appropriate per-client throttling at the reverse proxy. Use one application process per database. Scores are client-reported, unsuitable for trusted competitive leaderboards. No external hosting or security audit was performed.

## Renderer and measurements

One existing animation loop feeds fixed-step physics, interpolated poses, the planar camera and the Three.js WebGL2 composer. Assets are the existing GLBs and procedural PBR maps. Changes include drilled brake rotors, fixed calipers, world-relative rain, slip-triggered tyre plumes, rain rings, projective reflection sampling, light cones and a linear-light grading adjustment. Fog and headlight shafts approximate scattering. Reflection uses a local horizontal plane and can diverge on hills. Models remain simplified.

The previous smoke call supplied numeric coordinates instead of a position object. Wetness never reached the reflection shader. The run-off displacement could exceed its clearance under the road. The previous stats counter reset between passes. The mirror rendered even on dry roads and repeated shadow work. Wet scenes now reuse shadow maps when available, update the High mirror every other frame and reduce bloom and occlusion buffer sizes. Medium skips SMAA. The adaptive resolution step is temporary and does not rebuild the entire scene or overwrite the driver's preference.

Press F8 or enable Live telemetry. The monitor samples CPU submission time, not GPU elapsed time. Draws and triangles include auxiliary passes. Visible counts are camera-frustum estimates, particle counts combine weather and pool estimates, and JS heap is browser-dependent. Chrome DevTools recorded 1,353 ms scripting, 468 ms loading and 59 ms painting during a 6.08 s baseline reload trace. DevTools was closed for the frame-rate comparison.

| Preset | Drawing buffer | Before FPS | After FPS | After ms/frame |
| --- | --- | ---: | ---: | ---: |
| Low | 983 x 467 | 60.58 | 59.97 | 16.68 |
| Medium | 1536 x 730 | 38.59 | 38.54 | 25.95 |
| High | 1728 x 821 | 28.88 | 27.24 | 36.71 |
| Ultra | 1920 x 912 | 19.46 | 21.65 | 46.19 |

Chrome guest window, Neon Bay, rain, McLaren MCL39, one rival, 15 warm-up frames and 60 timed frame intervals per preset. The baseline auto-scaled High to 90 percent. The final test explicitly matched those buffer sizes. These short samples vary with load and do not establish sustained performance. Low was closest to 60 FPS. High was slower in this run. No 90-120 FPS result was observed.

## Reproduction and scope

1. Run npm test. The six Node suites cover account ownership, validation, reset/revocation, duplicate writes, the actual storage adapter with an interrupted finish and simulated reload, handling, weather, 40 GLBs, AI laps, steering, collisions and four ten-minute simulated drives.
2. Run node tests/browser-accounts.js and open the printed loopback URL in a new private window. This creates disposable drivers in a temporary database. Chrome in the authoring environment timed out connecting to the isolated Node listener. The login, registration and recovery forms were checked separately in a rendered preview. Full browser-to-server sign-in remains unverified.
3. Run node tools/offline.js wet.html --graphics-checks and open wet.html in Chrome. Click Run wet grid. The Ultra pass checks PBR, planar reflection, bloom, fog, grading, detail and SSAO together. The test toggles six settings separately, triggers smoke and collision particles and repeats scene rebuilds. Three cycles showed 214 geometries and 58 textures each. No GL errors were reported. This does not rule out a slow memory leak, intermittent flicker or clipping on other circuits.
4. Run node tools/offline.js drive.html --checks for scripted Chrome sessions. All four vehicle classes passed idle, player authority, acceleration, steering, braking and engine output checks. Physical controllers, phones and extended GPU soak testing remain unverified.

## Change map and licenses

- New backend and UI files are accounts.js, schema.sql, js/player.js and css/driver.css. Integration changes cover server.js, index.html, js/main.js, progression, fleet, audio director, input controls, setups, graphics settings and weather.
- Rendering changes cover js/damage/effects.js, js/vehicles/garage-model.js and the scene3d environment, track, reflection, grading, volumetric fog, vehicle meshes, scene manager, simulator app and graphics UI. css/paddock.css controls the overlay.
- QA additions are tests/accounts.js, tests/reconnect.js, tests/browser-accounts.js and tests/wet-grid.js. Build and setup changes cover tools/offline.js, package.json, .gitignore and README.md.
- Original project code uses the repository MIT license. Three.js and its addons use the bundled MIT license. Rapier uses the bundled Apache 2.0 license. See vendor/licenses. Node supplies SQLite, HTTP and crypto. No new packages, recordings or third-party visual assets were added.
