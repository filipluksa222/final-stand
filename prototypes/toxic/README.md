# FINAL STAND · Ordinary Toxic

[Collection freeze](../README.md#approved-asset-inventory) · December 18, 2026. Preserve this approved Ordinary variant, including its original eyes.

**0.9.5 Enemy Evolution · visually approved by the owner.** Approval covers the Ordinary Toxic model, mouth, materials and all seven animations as delivered at `fea32db17aac86e71ba4320252f80da54e25044a`. The owner accepts the minor visual imperfections and requests no corrections. This standalone prototype remains separate from the 0.9.4.1 game.

[Full body](full.png) · [Front](front.png) · [Side](side.png) · [Rear](rear.png) · [Face](face.png) · [Low light](night.png) · [Instanced Run](instance.png)

[Seven animations from two angles](motion.mp4) · [GIF](motion.gif) · [Mouth in motion](bite.mp4) · [Editable Blender scene](toxic.blend) · [Animated GLB](toxic.glb)

![Ordinary Walker, Elite Walker V2, Ordinary Runner, Ordinary Brute and proposed Ordinary Toxic at matched scale](comparison.png)

## Visual review

The low, veined abdomen pulls the silhouette forward. A second mass climbs the right shoulder and buries one eye. A long neck, narrow ribs, hanging hands and a crooked stance keep the upper body light. A split work shirt with broken reflective bands frames the sac. Olive and straw pigments concentrate on taut tissue. Exposed red strands, dark vessel branches and the stained hem carry the damage into the surrounding skin and clothing.

The [lineup](comparison.png) uses Idle at zero, common orthographic projection, lighting and floor, with no individual rescaling. At 1.821 m the Toxic starts close to Walker height. Look for its low center of mass beside the high shoulders of Brute, the tight waist of Runner and the shoulder infection of Elite Walker V2. The [low-light study](night.png) uses a 65° vertical field of view, a camera height of 1.77 m and two actors at 5 and 10 m of forward depth. At 10 m the pale abdomen and shoulder are easier to distinguish than the facial lesions. This is a reduced-light studio check without game scenery or HUD.

### Mouth

| Pose                               | Front                    | Three-quarter                |
| ---------------------------------- | ------------------------ | ---------------------------- |
| Idle at 2.500 s, minimum opening   | [View](mouth-Idle.png)   | [View](mouthTurn-Idle.png)   |
| Attack at 0.500 s, maximum opening | [View](mouth-Attack.png) | [View](mouthTurn-Attack.png) |

[Review both angles in motion](bite.mp4). Following the [mouth guidance](../README.md) and [Brute construction](../brute/README.md#mouth), the narrower skull omits the band behind the teeth. Five rings turn the sloping lip opening inward. Pigment deepens along the cheeks and palate toward the throat. Lips, gum ridges, broken teeth and tongue have separate contours. The lower rim, gum, tongue and teeth move with Jaw. The opening varies from 0° to 8.37° of additional rotation in Idle, reaching 14° at impact. The resting geometry already has a gap. Individual teeth, veins and the tip of the tongue show facets at this magnification.

## Timing

The [reel](motion.mp4) shows synchronized views at 24 fps and a moving floor grid for both gaits. It runs 19.417 seconds with repeats and a 1.25 s final hold. The GIF samples at 12 fps. The [validation report](validation.json) uses meters and seconds.

| Clip    | Reel start (s) | Intervals at 72 Hz | Clip (s) | Result and review cue                                                                     |
| ------- | -------------: | -----------------: | -------: | ----------------------------------------------------------------------------------------- |
| Idle    |          0.000 |                240 |    3.333 | Passed, loop. A double catch in the breath lifts the jaw and jerks the arms.              |
| Walk    |          3.333 |                 60 |    0.833 | Passed, loop. Side-to-side load shift, short double support and a rolling toe-off.        |
| Run     |          6.667 |                 48 |    0.667 | Passed, loop. Deeper lean, unequal arm drive, high knee and brief suspension.             |
| Attack  |         10.000 |                108 |    1.500 | Passed. Draw the left hand wide, twist through center and rake forward.                   |
| Hit     |         13.000 |                 48 |    0.667 | Passed. The sac recoils and the damaged arm folds before the knees sag.                   |
| Stunned |         14.333 |                144 |    2.000 | Passed, loop. Crouched sway broken by three spasms.                                       |
| Death   |         16.333 |                132 |    1.833 | Passed. The sac swells, collapses and stays deflated through a backward fall and rebound. |

Select **ToxicRig** in Blender and choose the action in the Action Editor. Play loops from frame 1 through the interval count above. The next frame duplicates the start. Include the last key for one-shots and clamp Death. GLB time begins at zero. The video repeats each gait for review, Attack and Hit twice each.

### Server references

[Shared values](../../src/shared/enemies.ts) give Toxic 125 base health, 0.34 m collision radius, 2.2 m/s movement and 20 base melee damage. [Wave logic](../../src/server/waves.ts) multiplies speed by min(1.35, 1 + 0.025 × (wave − 1)). Toxic enters at wave 7, giving 2.53 m/s of nominal travel then and 2.97 m/s at the cap from wave 15. Both gaits use 2.2 m/s at 1×. Walk covers 1.833 m per cycle and Run 1.467 m. During any later integration, use actual server displacement for travel and scale gait playback by actual speed divided by 2.2. Run is a cadence study. No additional chase speed or AI state was added.

[Melee logic](../../src/server/walkers.ts) rounds durations up to whole ticks at [30 Hz](../../src/shared/config.ts). The windup counter is set on acquisition and counts down on subsequent eligible ticks. A continuous 0.5 s windup takes exactly 15 ticks. Peak left fingertip extension occurs at 0.500 s (Blender frame 37, video frame offset 12), **1.200064 m forward**, 0.000064 m lateral and 1.196270 m high. The 1.2 m reach is a server range test with visibility, independent of the mesh. The 1.000 s animated recovery fits inside the separate 1.2 s / 36-tick cooldown. Repeats in the video are visual demonstrations. Network interpolation and interrupted windups are outside the study.

The server creates a 2.4 m zone when it removes a dead Toxic. It lasts 6 s (180 ticks) with a 1 s interval, 8 base damage before scaling, visibility and distance checks, and a 12-zone limit. The visual contraction starts around 0.42 s and finishes near 0.64 s. The Sac joint scales along its depth from 1.19× to 0.52×, taking the surface, vessels and pustules together. This visual cue never schedules damage. There are no independent growth objects, particles, fluids or new hazard mechanics.

## Asset and deformation checks

| Item                                    |                                  Result |
| --------------------------------------- | --------------------------------------: |
| Triangles                               |                                   5,720 |
| Skinned meshes / opaque material groups |                                   1 / 6 |
| Joints / maximum influences per vertex  |                                  21 / 2 |
| Embedded images                         |                                4 × 512² |
| GLB / Blender source                    |             2,820,092 / 3,191,339 bytes |
| MP4 / GIF / mouth MP4                   | 4,382,009 / 7,247,016 / 2,367,302 bytes |
| 24 Hz shared palette                    |  84 × 267 RGBA32F texels, 358,848 bytes |

The new mesh uses the [Walker hierarchy](../walker-motion/rig.py) with Toxic landmarks, Brute's jaw approach and one additional joint under Spine. Sac costs 17,088 bytes across the palette. The same skinning path handles the baked scale keys. All lesions stay in the skinned mesh. The fingers are rigid relative to each palm.

All art and code derive from this project, including the [V2](../elite-walker-v2/README.md) skin and cotton base colors and normal maps, [Walker motion baker](../walker-motion/motion.py), and adaptations of the [Brute](../brute/) sculpture, gait solver, studio and validation scripts. The four images are packed into each asset. The GLB uses Blighted skin, Weathered cotton, Waxed leather, Sinew, Enamel and Bile membrane. The membrane shares the skin normal. Vertex colors supply localized disease, throat shading and cloth stains. There is no emission, transparency, additional shader, external artwork or new dependency.

[Validation](validate.py) reopens the Blender source and checks the exported mesh, hierarchy, actions, finite float data, increasing timestamps from zero, embedded maps and normalized weights. It reimports the GLB and evaluates every skinned vertex at keys and half-frames, **1,567 samples at 144 Hz**. All seven passed. Maximum weight sum error was 2.98 × 10⁻⁸. The actor transform stayed fixed. All four loop endpoints matched exactly. Re-exporting the saved Blender scene in a separate process reproduced the GLB byte for byte.

| Action  | Max vertical stance error (mm) | Max horizontal drift (mm) |
| ------- | -----------------------------: | ------------------------: |
| Idle    |                          0.001 |                    <0.001 |
| Walk    |                          0.596 |                     0.185 |
| Run     |                          0.527 |                     0.119 |
| Attack  |                          0.038 |                     0.010 |
| Hit     |                          0.038 |                     0.016 |
| Stunned |                          0.002 |                    <0.001 |

Soles are measured against zero travel for stationary clips and constant backward travel during gait contact, using the front pivot in the last two 24 Hz intervals of toe-off. Walk plants for 11 of 20 intervals per foot. Run plants for 7 of 16. The second Walk foot begins on the toe, so the validator samples its flat touchdown half a cycle later for reference.

Worst penetration across all geometry was 0.596 mm in Walk. Death intentionally moves both feet. Maximum vertical foot error was 0.120 mm. The final back clearance was 0.736 mm and the final height 0.426 m. Maximum vertex change between the last two 24 Hz samples was below 0.001 mm. These measurements cover level-ground reimported poses. The crowd shader interpolates 24 Hz matrix rows between samples. Extremes can show overlap between the layered shirt, skin, hands and sac. The collision radius and hit zones remain the server's existing approximations.

## Targeted rendering checks

[Raw measurements](measurements.json) · [High preset capture](instance.png)

Chromium 156.0.8078.79 on Linux, ANGLE SwiftShader **software rendering**. The [capture adapter](capture.mjs) selects Run and uses the existing [Walker lab](../walker-motion/lab.js) and [instanced renderer](../walker-motion/crowd.js). Each case warms up for eight frames and measures eight. Submission includes updates and draw submission. Synchronized timing adds a blocking pixel readback.

| Preset   | Actors | Buffer    | Draws | Triangles | Mean submission | Mean synchronized | Estimated payload |
| -------- | -----: | --------- | ----: | --------: | --------------: | ----------------: | ----------------: |
| High, AA |      1 | 960 × 540 |     6 |     5,720 |        0.513 ms |         15.425 ms |          6.10 MiB |
| Low      |     16 | 691 × 388 |     6 |    91,520 |        0.500 ms |         75.413 ms |          6.11 MiB |

Both cases rose from 0 geometries / 1 renderer texture to 6 / 6, then returned to 0 / 1 after disposal. The four maps with mipmaps and the palette account for 5,951,248 bytes. The buffer estimates are 445,768 and 451,588 bytes. These counts omit driver overhead. With one Toxic batch, 80 solo or 120 co-op instances would submit 457,600 or 686,400 triangles by arithmetic. The full matrix was not repeated. Mixed variants require separate batches. These checks cannot establish device frame rates. **Physical GPU validation remains pending until December 19, 2026.**

## Reproduce

Use Blender 4.3.2 with its bundled Python and NumPy, Node 24, the repository lockfile, Chromium and FFmpeg with libx264 and ffprobe. Use `npm ci` once at the repository root on a fresh checkout. Set `CHROMIUM` if Chromium is outside `/usr/bin/chromium`. Run these commands in `prototypes/toxic/`. Generation overwrites the editable scene and GLB, so save any hand edits first.

```sh
blender -b --python-exit-code 1 -P generate.py
blender -b --python-exit-code 1 -P validate.py
node capture.mjs stills
node capture.mjs reel
node capture.mjs bite
node capture.mjs measure
../../node_modules/.bin/biome format --write validation.json measurements.json
node verify.mjs
python3 -m py_compile *.py
for f in *.js *.mjs; do node --check "$f" || exit 1; done
../../node_modules/.bin/biome check .
```

[Generation](generate.py) opens the V2 source, retains its materials and loads selected functions without executing the upstream generators. [Choreography](stride.py) drives the shared baker and adds scale keys. To export an edited scene with the supplied material nodes, **replace the generation command** with `blender -b toxic.blend --python-exit-code 1 -P export_toxic.py`. The [exporter](export_toxic.py) bypasses the preview color multiply in memory so glTF applies vertex colors once. The export is uncompressed. Blender may report an unavailable optional Draco library.

[Studio views](studio.js) use Three.js and a loopback Vite server. Use `node capture.mjs mouth` for just the four close-ups. The [encoder](reel.mjs) renders one cycle per clip and reuses it for repeats. The GIF retains the source reel's 24 fps caption and samples every other frame. [Verification](verify.mjs) checks the stored GLB, reports, gameplay references, PNG dimensions, draw counts, disposal and media lengths without rendering. Reruns can change timings and file sizes.

## Local regression checks

Node 24.22.3 passed typecheck (5.11 s wall time), 387 tests in 22 files (30.40 s Vitest) and production build (3.78 s wall time). The existing 555.96 kB rendering chunk warning remains. Two targeted Chromium game scenarios passed in 35.7 s, covering movement and pause plus Walker attacks, wave clearance, defeat and restart. The full game browser suite and remote CI were not run for this isolated prototype.

```sh
# From the repository root
npm run typecheck
npm run test
npm run build
CHROMIUM_PATH=/usr/bin/chromium npm run test:e2e -- --grep 'prototype draws, moves|Walker attacks, wave clearance'
npm run lint
```

Biome and syntax checks pass for this directory. Root lint still reports three pre-existing formatting failures in the [Walker README](../walker-motion/README.md), [performance notes](../walker-motion/PERFORMANCE.md) and [measurements](../walker-motion/measurements.json), plus eight informational suggestions in Walker scripts. Those assets and scripts remain unchanged.
