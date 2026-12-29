# Lighting Dash — rendering pipeline and AAA roadmap

This document is the engineering map for the Three.js 3D simulator. It records the
current implementation, the research basis, the remaining work and the acceptance
criteria used for QA. The game is intentionally built around the existing engine,
physics, controls, menus and progression; rendering work is additive and must not
replace those systems.

## Stack and constraints

- Runtime: WebGL2 through Three.js, bundled in `vendor/`. No build step or new
  runtime dependency is required for the current renderer.
- Post-processing: vendored Three.js addons (`EffectComposer`, `RenderPass`,
  `ShaderPass`, `UnrealBloomPass`, `SSAOPass`, `SMAAPass`, `OutputPass`).
- Materials: procedural canvas textures for PBR sets, with a deterministic cache.
  No external image/GLB assets are loaded by the rendering path. This keeps the
  offline single-file build working and avoids missing-texture failures.
- Physics/gameplay: the existing Rapier bridge with a deterministic fallback,
  vehicle simulation, damage, race director and progression remain unchanged.
- WebGPU: not enabled. The current pipeline is WebGL2/Three.js. WebGPU would be a
  separate renderer/adapter path and is not required for the browser coverage
  targeted here.

## Current pipeline (as of this document)

1. `js/scene3d/scene-manager.js` creates the scene, camera, PMREM environment,
   sun/hemisphere/rim lights, shadow map and a composer.
2. Composer order is: `RenderPass` → optional SSAO (Ultra only) → `UnrealBloomPass`
   → color-grade pass → `SMAAPass` → `OutputPass`. The planar reflection target
   is rendered before the composer; volumetric fog and detail props live in the
   scene.
3. `js/scene3d/track-3d.js` builds road/apron ribbons with procedural asphalt,
   grass, concrete and metal maps; a `WetSheen` overlay samples the planar
   reflection when the surface is wet.
4. `js/scene3d/planar-reflection.js` renders a mirrored camera into a half/partial
   resolution `WebGLRenderTarget`, hides the road/apron/ground for the mirror,
   and feeds the reflection matrix to `WetSheen`.
5. `js/scene3d/volumetric-fog.js` adds camera-following haze planes and additive
   light-shaft cylinders, driven by weather and quality.
6. `js/scene3d/detail-kit.js` adds instanced trackside detail (barriers, posts,
   lamps, boards, cones, stands) when prop density and quality allow.
7. `js/scene3d/pbr-textures.js` generates albedo, roughness and normal maps
   deterministically; `js/scene3d/vehicle-meshes.js` builds procedural vehicles
   with clearcoat/glass/lights and syncs wheels, brakes and damage in
   `updateMesh`.
8. `js/scene3d/graphics-settings.js` holds Low/Medium/High/Ultra presets, device
   detection and persistent overrides. `js/scene3d/graphics-ui.js` exposes the
   drawer and performance benchmark.

The current composer is HDR-capable when the renderer supports a half-float target;
the grade pass is intentionally before `OutputPass` so tone mapping and sRGB
conversion remain in one place. The grade pass now supports six cinematic profiles
plus white-balance, shadow/highlight and sharpen controls while preserving HDR
values. Planar reflections include oblique clipping, resolution scaling and
frame skipping. Volumetric fog includes height/distance scattering and headlight
shafts. The PBR generator now emits AO, metalness and displacement maps.

## Research references

- Three.js `webgl_materials_physical_clearcoat` and `webgl_materials_physical`
  examples: clearcoat, clearcoat roughness/normal, metalness/roughness and
  transmission behavior. License: MIT (three.js).
- Three.js `webgl_postprocessing_unreal_bloom`, `webgl_postprocessing_ssao`,
  `webgl_postprocessing_smaa`, `webgl_postprocessing_output` and the `Reflector`
  addon: bloom/SSAO/SMAA/output separation and planar mirror/oblique-clipping
  patterns. License: MIT.
- `three-volumetric-pass` and Three.js WebGPU volumetric-fog example: raymarched
  screen-space volumetrics, depth reconstruction, height falloff and denoising
  references. These inform the next volumetric iteration; the current browser
  path intentionally uses cheaper screen-following haze/shafts.
- Public racing/shaders references such as `atharvjain214/Car-racing-3d` and
  `R3DIANCE/threejs-cyberpunk` were consulted for technique structure (wet PBR,
  planar reflection, bloom, volumetric light). No code was copied; this project
  keeps its own procedural texture generation and material layout.
- All third-party code used by the project remains under its upstream license.
  Three.js is MIT. No audio, model or texture asset is redistributed from a
  third party.

## Roadmap and acceptance criteria

### A. Vehicle PBR and detail

- Upgrade road-car and bike bodies to `MeshPhysicalMaterial` with clearcoat,
  clearcoat roughness, metalness/roughness, glass transmission/thickness, and
  sensible env-map intensity.
- Add brake discs/calipers, tire tread/hub details, steering wheel, dashboard,
  seats and console where visible. Keep existing damage handles, wheel spin,
  steering and suspension behavior intact.
- Acceptance: all 40 vehicles build without errors; low/mid/high render without
  shader errors; damage update still changes taillight intensity; no visible
  interior clipping from the default chase camera; frame budget does not regress
  on the reference hardware used for QA.

### B. PBR maps and material pipeline

- Extend generated sets with AO, metalness and displacement maps (where useful)
  and apply them consistently in track, environment and vehicle paths.
- Add material presets for paint, carbon, rubber, glass, aluminum, chrome,
  plastic, leather and tire, with roughness/metalness ranges rather than one
  global value.
- Acceptance: `featureReport()` reports active asphalt/apron maps; low preset
  falls back safely; no missing-map or shader-compilation errors; textures remain
  deterministic across reloads.

### C. Planar reflections

- Add reflection resolution/quality per preset, an update interval/frame-skip
  policy, oblique clipping, and a wetness-driven overlay.
- Keep reflections off on Low and when effects are disabled; use partial
  resolution on Medium; full/quality settings on High/Ultra.
- Acceptance: reflection-on/off pixel difference is nonzero on wet circuits;
  overlay is hidden when dry; no below-ground clipping in the mirror; low preset
  has no reflection pass; memory/draw-call impact is measured.

### D. Emissive and bloom

- Add/verify HDR emissive for headlights, brake/tail lights, neon, floodlights,
  LED boards and dashboard-style emitters; keep intensities below clipping until
  bloom, then let `OutputPass` tone-map.
- Expose bloom intensity/threshold behavior through quality and the UI; keep a
  controlled glow, not a white silhouette.
- Acceptance: night/rain screenshots show light pools and glow; daytime bloom is
  reduced; no shader errors; bloom strength tracks the UI value.

### E. Volumetric atmosphere

- Add height falloff, distance/scattering falloff, weather-driven density
  (clear/cloudy/mist/fog/rain/snow/night), and headlight/light-shaft interaction.
- Keep the cheap screen-following haze/shafts for performance; document when a
  raymarched volumetric pass would be required for true 3D integration.
- Acceptance: fog density changes with weather/quality; Low disables volumetric
  without hiding the environment; shafts are visible at night/rain; no transparent
  sorting artifacts on the track; frame-time impact measured.

### F. Color grading

- Add six profiles (Realistic Daylight, Golden Hour, Cinematic Racing, Night
  Racing, Rainy Atmosphere, High-Contrast Motorsport) with temperature, contrast,
  saturation, shadow/highlight and vignette/sharpen controls.
- Keep the pass before `OutputPass`, preserve HDR values where possible, and add a
  subtle LUT-like split-tone path without a large 3D LUT texture.
- Acceptance: profiles apply live, preserve existing materials, and do not crush
  shadows or clip all highlights; Low preset remains clean.

### G. Integrated lighting, performance and settings

- Add a professional settings dashboard: texture quality, shadow quality,
  reflection quality/resolution, fog quality, AA, resolution scale, bloom, fog,
  grade profile/parameters, automatic optimization, FPS display.
- Implement conservative automatic resolution fallback (one-way, user-overridable),
  frustum culling (existing), instancing (existing), shadow-map tuning, and
  reflection/post-processing budget scaling. Add contact/soft shadow improvements
  where they do not destabilize the existing shadow camera.
- Acceptance: all presets apply without restart; Low/Medium/High/Ultra all start
  on all six circuits; auto-optimization only downgrades; no runtime errors;
  FPS/frame-time reports are recorded.

### H. QA and release

- Test every feature independently and together, all six circuits, four presets,
  day/night/rain/storm/snow, and both cars/bikes. Check shader compilation, missing
  textures, reflection clipping, shadow flicker, fog sorting, memory growth and
  gameplay/controls.
- Add repeatable headless acceptance checks and pixel-difference tests. Record
  performance on the reference environment and document hardware limits.
- Commit each tested milestone with a meaningful message; push; keep a clean working
  tree. Do not create empty commits or rewrite history to inflate contribution counts.

## Known limitations / honest notes

- Vehicles are procedural, not licensed photogrammetry/GLB models; exact
  manufacturer geometry and interior fidelity remain out of scope without assets.
- Procedural canvas textures are not KTX2/Basis-compressed. They are adequate for
  the prototype but are not a production texture pipeline.
- Volumetric fog is a screen-following haze/shaft approximation, not a full
  raymarched 3D volume; true height/distance integration and headlight scattering
  are being improved incrementally.
- Planar reflections are a separate mirror render, not screen-space reflections;
  they are intentionally limited to the wet road/apron to control cost.
- The headless QA environment uses software WebGL in places, so FPS numbers are
  relative smoke signals, not hardware benchmarks. Visual review on real GPUs is
  still required for final AAA presentation.