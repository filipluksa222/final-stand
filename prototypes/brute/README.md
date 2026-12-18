# FINAL STAND · Ordinary Brute

[Collection freeze](../README.md#approved-asset-inventory) · December 18, 2026. Preserve this approved Ordinary variant, including its original eyes.

**0.9.5 Enemy Evolution · visually approved by the owner.** The approval covers the model, mouth design and all seven animations at `f5052ae`. Standalone prototype on the 0.9.4.1 game tree. No gameplay or balance changes.

[Full body](full.png) · [Front](front.png) · [Side](side.png) · [Rear](rear.png) · [Portrait](face.png) · [Instanced Run](instance.png)

[Seven-action reel](motion.mp4) · [GIF](motion.gif) · [Mouth in motion](bite.mp4) · [Editable Blender source](brute.blend) · [Animated GLB](brute.glb)

![Ordinary Walker, Elite Walker V2, Ordinary Runner and Ordinary Brute at the same scale](comparison.png)

## Visual review

The Brute leads with the infected left shoulder. A high trapezius buries the neck, and a barrel chest drops into a broad stance. The larger forearm ends in a clenched fist with individually curled fingers. Torn quarry workwear on the opposite wrist, waist and shin breaks up the dark outline. Exposed muscle runs diagonally from the chest into the damaged deltoid. The figure stands 2.12 m tall at the start of Idle.

The [comparison](comparison.png) uses one orthographic camera, shared lighting and floor, Idle at time zero and no per-actor scale correction. Look at the span between fists, the height of the shoulder above the jaw and the bent knees. The Walker stands more upright, Elite Walker V2 carries a localized shoulder growth and the Runner leans forward over a narrow waist.

### Mouth

| Pose                    | Front                    | Three-quarter                |
| ----------------------- | ------------------------ | ---------------------------- |
| Idle, minimum opening   | [View](mouth-Idle.png)   | [View](mouthTurn-Idle.png)   |
| Attack, maximum opening | [View](mouth-Attack.png) | [View](mouthTurn-Attack.png) |

[Watch both angles together](bite.mp4). The jaw moves 0–6° with the breath, then opens to 14° at impact. The skull mesh omits the band behind the teeth. Five rings return from the lip boundary into narrowing cheek walls, palate, floor and throat. Vertex pigment darkens toward the recess. The tongue, gums, lips and broken teeth have distinct contours. The lower row and tongue follow the jaw while the upper row stays with the head. The neck was pulled back to keep skin out of the opening. The review covers the breath, windup, strike and recovery. Individual teeth and the corners of the lips remain angular at this magnification.

## Timing and movement

The [reel](motion.mp4) shows two synchronized angles at 24 fps with a moving floor grid for both gaits. It runs 21.25 s including repeats and a final hold. The GIF uses 12 fps. Times below mark the start of each section.

| Action  | Reel start | Intervals at 72 fps | Seconds | Review cue                                                        |
| ------- | ---------: | ------------------: | ------: | ----------------------------------------------------------------- |
| Idle    |       0.00 |                 252 |   3.500 | Loop. Heavy inhale raises the chest and draws the shoulders back. |
| Walk    |       3.50 |                  84 |   1.167 | Loop. Brief double support, then a late heel lift.                |
| Run     |       7.00 |                  60 |   0.833 | Loop. Short steps, greater knee lift, suspension and arm drive.   |
| Attack  |      10.33 |                 132 |   1.833 | Wind up, drive the left fist, follow through and recover.         |
| Hit     |      14.00 |                  60 |   0.833 | The shoulders recoil before the knees give.                       |
| Stunned |      15.67 |                 168 |   2.333 | Loop. A deep crouch with lateral sway and a lagging head.         |
| Death   |      18.00 |                 144 |   2.000 | Buckle, fall backward, rebound and settle. Hold the last frame.   |

[Enemy definitions](../../src/shared/enemies.ts) give the 350-health Brute one base speed of 1.5 m/s. Both gaits use that value. Walk travels 1.75 m per cycle and Run 1.25 m on the reference grid. [Wave scaling](../../src/server/waves.ts) adds 2.5% per wave after the first, capped at 1.35×. A future client should scale playback to actual travel and derive actor translation from server positions. Run is a motion study. No new gameplay speed or state was introduced.

**Production integration review.** At 0.750 s into Attack, the left fist extends 1.701 m forward, 15.1 cm beyond the configured melee reach of 1.55 m. During integration, check whether players near the edge of melee range see contact when the server registers a miss. The approved animation and server hit detection remain unchanged.

[Server logic](../../src/server/walkers.ts) rounds the windup up to 23 ticks at 30 Hz (about 0.767 s) and starts a separate 48-tick cooldown (1.6 s) on damage. The clip spends 1.083 s recovering after impact. The server owns the full cooldown. The reel repeats Attack for review.

In Blender, select **BruteRig** and choose an action in the Action Editor. Idle opens by default. For loops play frames 1 through the interval count above. The next frame duplicates the start. Include the last frame for one-shots. The exported GLB shifts the first key to zero. The retained motion videos were captured before this timestamp correction, so both views sample the same poses up to 1/72 s later on the video timeline than the corrected GLB. The pose values, geometry and materials are identical. Use the GLB and measured times for frame-level checks. The four mouth stills use the corrected timeline.

## Asset and validation

| Item                                   |                                   Result |
| -------------------------------------- | ---------------------------------------: |
| Triangles                              |                                    5,994 |
| Skinned meshes / material groups       |                                    1 / 6 |
| Joints / maximum influences per vertex |                                   20 / 2 |
| Embedded images                        |                                 4 × 512² |
| GLB / Blender source                   |              2,871,088 / 3,261,293 bytes |
| Reel / GIF / bite video                | 7,129,797 / 11,809,592 / 3,389,551 bytes |
| Crowd palette at 24 Hz                 |   80 × 307 RGBA32F texels, 392,960 bytes |

Ordinary Walker has 5,072 triangles, Elite Walker V2 has 5,892 and Runner has 5,998. The Brute uses the [Walker hierarchy](../walker-motion/rig.py) with new landmarks and one extra child of Head for the jaw. The [crowd shader](../walker-motion/crowd.js) reads the joint count dynamically. The extra joint adds 19,648 bytes across the palette. The rig uses baked quaternion keys, rigid fingers and no cloth simulation.

The four packed images are the [V2](../elite-walker-v2/README.md) skin and cotton color and normal pairs. Blighted skin, Weathered cotton, Waxed leather, Sinew and Enamel share the existing project materials with local tint and finish changes. Quarry canvas uses the existing cloth normal. Vertex colors carry the wounds, stains and oral shading. Each GLB embeds its own images. A future loader could share identical maps between variants. All geometry is procedural project work. No external asset, new dependency or paid service was added.

[Validation JSON](validation.json) records distances in meters. [The validator](validate.py) reads GLB structure and timestamps, reimports the file in Blender and checks the skeleton, packed images, weights, actor origin, action durations, loop closure and every skinned vertex at keys and half-frames. All seven passed across 1,807 samples at 144 Hz. All four loop endpoints matched exactly. Actor transform error was zero throughout. Maximum weight-sum error was 2.98 × 10⁻⁸.

| Action  | Maximum vertical stance error | Maximum horizontal stance drift |
| ------- | ----------------------------: | ------------------------------: |
| Idle    |                     <0.001 mm |                       <0.001 mm |
| Walk    |                      0.354 mm |                        0.129 mm |
| Run     |                      0.708 mm |                        0.158 mm |
| Attack  |                      0.073 mm |                        0.015 mm |
| Hit     |                      0.023 mm |                        0.010 mm |
| Stunned |                     <0.001 mm |                       <0.001 mm |

Drift compares the sole against constant backward travel during stance, using the front pivot for the final two 24 Hz intervals of toe-off. Stationary actions use zero travel. Death intentionally moves the feet during the fall. Its maximum vertical foot error was 0.110 mm. The final back clearance was 0.763 mm and the final height was 0.598 m. Worst ground penetration across all geometry was 0.708 mm in Run. These are level-ground measurements of reimported poses. The crowd renderer interpolates matrices at 24 Hz and can differ between rows. Layered anatomy, cuffs and fingers can intersect at extreme poses.

## Targeted rendering checks

[Raw measurements](measurements.json) · [High preset capture](instance.png)

Chromium 156 on Linux using ANGLE SwiftShader **software rendering**. The [capture adapter](capture.mjs) selects Run in the [Walker lab](../walker-motion/lab.js) and leaves the renderer and shader unchanged. Each case warms up for eight frames and measures eight. Means include update and draw submission. The synchronized column adds blocking pixel readback.

| Preset   | Actors | Buffer    | Draws | Triangles | Submission | Synchronized | Estimated payload |
| -------- | -----: | --------- | ----: | --------: | ---------: | -----------: | ----------------: |
| High, AA |      1 | 960 × 540 |     6 |     5,994 |   2.763 ms |    46.575 ms |          6.16 MiB |
| Low      |     16 | 691 × 388 |     6 |    95,904 |   0.837 ms |   213.475 ms |          6.17 MiB |

Both cases passed WebGL error and context checks. Renderer geometry/texture counts went from 0/1 to 6/6 and back to 0/1 on release. The remaining PBR lookup belongs to the renderer. The estimates include attributes, indices, instance data, maps with mipmaps and the pose palette, excluding driver overhead. Each case used 5,985,360 estimated texture bytes.

These short samples check batching and resource disposal. The 80 solo and 120 co-op caps are unchanged. No full crowd benchmark matrix was repeated. Hardware performance and frame rates at those caps remain unverified. Physical GPU validation is pending until December 19, 2026. One-shot playback still needs clamping in a future client because the lab cycles rows.

## Reproduce

Use Blender 4.3.2, Node 24, the root lockfile, Chromium and FFmpeg with libx264 and ffprobe. Use `npm ci` once at the repository root on a fresh checkout. Set `CHROMIUM` if Chromium is outside `/usr/bin/chromium`. Run the following in `prototypes/brute/`. Back up hand edits before generating. Each command replaces its corresponding outputs.

```sh
blender -b --python-exit-code 1 -P generate.py
blender -b --python-exit-code 1 -P validate.py
node capture.mjs stills
node capture.mjs reel
node capture.mjs bite
SCRATCH=. node capture.mjs measure
../../node_modules/.bin/biome format --write validation.json measurements.json
node verify.mjs
../../node_modules/.bin/biome check .
```

[Generation](generate.py) opens the V2 source, retains its materials and loads selected functions without executing the upstream generators. [Choreography](stride.py) drives the Walker baker. For an edited Brute scene that retains the supplied material nodes, **replace the generation command** with `blender -b brute.blend --python-exit-code 1 -P export_brute.py`. The [exporter](export_brute.py) bypasses the preview color multiply in memory to avoid applying vertex color twice.

[Studio views](studio.js) use Three.js and a loopback Vite server. Use `node capture.mjs mouth` for just the four close-ups. The [encoder](reel.mjs) renders one cycle per clip and reuses it for repeats. [Verification](verify.mjs) checks the stored GLB and reports against server values and probes the media without rerendering. Software timings vary with system load.

## Local regression checks

Node 24.22.3 passed typecheck, 387 tests in 22 files and the production build. Vite retained the 555.96 kB chunk warning. Two targeted Chromium game scenarios passed in 41.0 s, covering movement and pause plus Walker attacks, wave clearance, defeat and restart. The prototype studio and lab use their own Playwright captures. The full game browser suite and remote CI were not run as part of this review.

Biome passed for this directory. Root lint still reports three existing formatting errors in [Walker README](../walker-motion/README.md), [performance notes](../walker-motion/PERFORMANCE.md) and [measurements](../walker-motion/measurements.json), plus eight informational suggestions in Walker scripts. The approved directories remain unchanged.
