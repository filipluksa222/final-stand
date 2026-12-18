# FINAL STAND · Ordinary Runner

[Collection freeze](../README.md#approved-asset-inventory) · December 18, 2026. Preserve this approved Ordinary variant, including its original eyes.

**0.9.5 Enemy Evolution · visually approved by the owner.** Isolated prototype on the 0.9.4.1 game tree.

The owner approved the Ordinary Runner model and animation reel at `f0aba88`. The [shared visual guidance](../README.md) applies to future enemy models only. Physical GPU validation remains pending.

[Motion reel](motion.mp4) · [Animated GIF](motion.gif) · [Editable Blender scene](runner.blend) · [Animated GLB](runner.glb)

![Ordinary Walker and Runner in matched idle poses](comparison.png)

[Full body](full.png) · [Front](front.png) · [Side](side.png) · [Rear](rear.png) · [Face](face.png) · [Walker comparison](comparison.png)

The Runner loads its weight over a bent lead leg. A narrow waist, exposed ribs, high shoulder blades, corded forearms, bare calves and open hands separate its outline from the Walker. Torn rust fabric and the opposite shin wrap carry the diagonal across the silhouette. The recessed eyes use non-emissive enamel. The broken crest, lowered jaw, asymmetric teeth and split cheeks build on the [V2 head](../elite-walker-v2/README.md).

## Motion review

The reel shows two synchronized views of the exported GLB. The floor moves under each gait. Run starts at 5.25 s. Watch the leading hand reach, the opposite elbow pull back, the foot roll onto the toe and the trailing heel tuck before the next plant.

| Action  | Blender intervals at 96 fps | Duration | Playback                                       |
| ------- | --------------------------: | -------: | ---------------------------------------------- |
| Idle    |                         240 |  2.500 s | Loop, shallow breaths and shoulder drift       |
| Walk    |                          88 |  0.917 s | Loop, crouched stalk                           |
| Run     |                          56 |  0.583 s | Loop, two steps over 2.625 m                   |
| Attack  |                          88 |  0.917 s | Once, extension at 0.292 s                     |
| Hit     |                          56 |  0.583 s | Once, recoil and fold                          |
| Stunned |                         176 |  1.833 s | Loop, knees bent and head swinging             |
| Death   |                         136 |  1.417 s | Once, buckle and fall back, hold the last pose |

Select **RunnerRig** in Blender and use the Action Editor. The scene opens on Idle. For a loop, play frames 1 through the interval count above. The next frame duplicates the start. Include the last frame for one-shots. The rig has baked quaternion keys, no live IK controls, finger bones or cloth simulation.

The actor origin remains fixed. Hip movement includes weight shifts, the lunge and a local backward fall. A future client should derive travel from authoritative positions, use playback rate proportional to actual speed and clamp one-shots. The prototype [crowd helper](../walker-motion/crowd.js) cycles pose rows for the lab and does not implement one-shot state management. Walk uses an illustrative 1.65 m/s. Run uses the configured 4.5 m/s. The strike pose approximates the 0.3 s windup at the nearest 24 Hz sample. The server still owns windup, hits and cooldown. No integration or balance changes.

## Geometry and validation

| Measurement                    |                     Result |
| ------------------------------ | -------------------------: |
| Triangles                      |                      5,998 |
| GLB                            | 2,851,376 bytes (2.72 MiB) |
| BLEND                          | 3,129,523 bytes (2.98 MiB) |
| Skinned mesh / material groups |                      1 / 8 |
| Joints                         |                         19 |
| Packed maps                    |                   4 × 512² |

The ordinary Walker has 5,072 triangles and Elite has 5,892. The extra 106 over Elite support a distinct hairline, mouth and exposed limb anatomy. The [Walker hierarchy](../walker-motion/rig.py) retains its names and parents with new joint landmarks and weights. Seven V2 materials return along with both skin and cloth color/normal pairs. The eighth material reuses the cloth normal with rust dye and vertex stains. Each file embeds the maps. A future loader could deduplicate them across variants.

[Validation data](validation.json) uses meters. The validator reads the GLB structure and reimports it into Blender, checking hierarchy against ordinary, material groups, packed maps, triangle budget, weights, action names, durations and finite skinned positions. It checks every key and halfway between keys, 1,687 samples in total. All four loop endpoints matched exactly. Death ended 0.516 m high.

| Gait | Maximum vertical stance error | Maximum horizontal stance drift |
| ---- | ----------------------------: | ------------------------------: |
| Walk |                      0.107 mm |                        0.013 mm |
| Run  |                      0.888 mm |                        0.309 mm |

Drift compares sole vertices with constant backward travel at the reference speed. During toe-off the front pivot stays planted while the heel rises. Maximum penetration across all samples was 0.888 mm. These measurements cover the reimported GLB on level ground. The crowd shader linearly interpolates matrices sampled at 24 Hz. It can deform joints differently between samples. Intersections between layered cloth, fingers and anatomy can still occur. Box-projected UVs and the angular hair and teeth are visible in close-up.

## Targeted rendering checks

[Raw samples](measurements.json) · [Instanced Run at lab distance](instance.png)

Chromium 156 on Linux, ANGLE SwiftShader. The Runner adapter selects Run in the [Walker lab](../walker-motion/lab.js) and uses the existing pose texture and shader unchanged. Each case warms up for eight frames and measures eight more. Times below are means. Submission includes animation update and draw submission. Synchronized time adds blocking pixel readback.

| Preset   | Actors | Buffer    | Draws | Triangles | Submission | Synchronized | Estimated payload |
| -------- | -----: | --------- | ----: | --------: | ---------: | -----------: | ----------------: |
| High, AA |      1 | 960 × 540 |     8 |     5,998 |   0.775 ms |     41.38 ms |          6.05 MiB |
| Low      |     16 | 691 × 388 |     8 |    95,968 |   0.950 ms |    145.00 ms |          6.06 MiB |

Both cases passed WebGL error and context checks. Renderer geometry/texture counts went from 0/1 to 8/6 and back to 0/1 after release. One renderer-owned PBR lookup remains until renderer disposal. Payload includes attribute buffers and estimated textures with mipmaps and the pose palette. It excludes driver overhead. These short software samples check batching and cleanup. They do not predict gameplay FPS. The full Walker matrix was not repeated. Physical GPU testing remains deferred to December 19, 2026.

## Reproduce

Use Blender 4.3.2, Node 24, the repository lockfile (`npm ci` at the root), Chromium and FFmpeg with libx264. Override `CHROMIUM` if needed. Run from this directory. Back up hand edits before regenerating.

```sh
blender -b --python-exit-code 1 -P generate.py
blender -b --python-exit-code 1 -P validate.py
node capture.mjs stills
node capture.mjs reel
SCRATCH=. node capture.mjs measure
../../node_modules/.bin/biome format --write measurements.json validation.json
```

[Generation](generate.py) opens the V2 source and loads selected helper definitions without running either upstream generator. [Stride curves](stride.py) drive the existing [Walker baker](../walker-motion/motion.py). [Validation](validate.py) rewrites the validation JSON. [Capture](capture.mjs) starts a loopback Vite server, renders [studio views](studio.js) through Three.js and encodes the [reel](reel.mjs). The measure command writes the two-case JSON and saves the High frame when SCRATCH is set. Timing varies with load. All assets are procedural project work using the existing pipeline and dependencies.
