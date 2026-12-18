# FINAL STAND · Elite Brute

**Visually approved and frozen on December 18, 2026 by Filip (LuXa).** The [collection freeze](../README.md#approved-asset-inventory) covers all eight animated variants and the final crimson Elite eyes at `d863cf4c233a0da43c2a90bc1830dcdc6a2b9f17`. Any visual change requires explicit owner authorization. Standalone prototype on the 0.9.4.1 game tree.

[Editable Blender scene](elite.blend) · [Animated GLB](elite.glb) · [Synchronized reel](motion.mp4) · [GIF](motion.gif) · [Facial motion](bite.mp4)

![Ordinary and Elite at matched scale](comparison.webp)

The [Ordinary Brute](../brute/README.md) wears a torn work uniform. Here a broken bib hangs from the right shoulder, opposite a bank of overlapping dermal plates that climbs above the left ear. A split chest, exposed forearm muscles and thicker planted legs support the lopsided mass. The broad jaw hinges under a scarred brow.

A slow uneven inhalation raises the whole chest. Walk and Run share the ordinary chase speed but differ in cadence, heel lift, compression and arm drive. Attack coils for 0.75 s, extends the heavier fist, then tips the shoulder into the follow-through. Hit gives a short recoil. Stunned sways under the weight of the plates. Death drops the hips first and rolls the shoulders back with a small rebound.

## Visual review

The owner approved bright red eyes that glow subtly in darkness. A dedicated emissive material isolates them from the teeth and clothing. No other visual redesign was made. Review the [dark portraits](../elite-collection/eyes.webp), facial motion below and [updated showcase](../elite-collection/showcase.mp4). The individual movement reel and GIF predate the eye revision.

[Full body](full.webp) · [Front](front.webp) · [Side](side.webp) · [Rear](rear.webp) · [Three-quarter](three-quarter.webp) · [Face](face.webp) · [Low light](night.webp) · [Instanced Run](instance.png)

The lips follow the edges of an opening cut through the face. The recessed walls darken behind short, uneven teeth. A separate jaw carries the chin and lower row. The [three-angle study](bite.mp4) samples Idle and Attack at 8 fps with the impact frame included. The lower row shows the same poses about five metres away with a 65° vertical field of view.

| Pose                   | Front                      | Three-quarter                 | Profile                       |
| ---------------------- | -------------------------- | ----------------------------- | ----------------------------- |
| Rest                   | [Front](mouth-Idle.webp)   | [Turn](mouthTurn-Idle.webp)   | [Side](mouthSide-Idle.webp)   |
| Maximum Attack (10.6°) | [Front](mouth-Attack.webp) | [Turn](mouthTurn-Attack.webp) | [Side](mouthSide-Attack.webp) |

## Motion and validation

The [validator](validate.py) reopens the source, checks GLB structure, hierarchy, embedded textures, finite data, normalized weights and action timing, then samples the reimported mesh at every key and half-frame. [Raw results](validation.json) cover 2,011 samples at 144 Hz. The origin stayed fixed. All four loop endpoints matched within 0.0000 mm. Worst penetration was 0.650 mm. Death ends 0.628 m high with 0.0007 mm final hold displacement.

| Clip    | Intervals at 72 fps | Seconds | Playback | Max stance error / horizontal drift (mm) |
| ------- | ------------------: | ------: | -------- | ---------------------------------------: |
| Idle    |                 288 |   4.000 | Loop     |                            0.001 / 0.001 |
| Walk    |                  84 |   1.167 | Loop     |                            0.285 / 0.091 |
| Run     |                  60 |   0.833 | Loop     |                            0.650 / 0.161 |
| Attack  |                 150 |   2.083 | Once     |                            0.011 / 0.003 |
| Hit     |                  69 |   0.958 | Once     |                            0.014 / 0.007 |
| Stunned |                 192 |   2.667 | Loop     |                            0.001 / 0.001 |
| Death   |                 159 |   2.208 | Once     |                                     Fall |

Measure stance against backward belt travel at 1.5 m/s for both gaits, using the toe pivot during push-off. The strike pose at 0.750 s uses the [ordinary server definition](../../src/shared/enemies.ts) as a visual reference. All Elite timings are provisional. The server retains movement, hit and cooldown authority. Play the one-shots once and clamp Death. The unchanged [crowd helper](../walker-motion/crowd.js) cycles pose rows for the lab.

## Geometry and Chromium checks

One skinned mesh, 5,998 triangles, 20 joints, 7 material groups and 2,900,432 GLB bytes. Four packed 512² maps reuse the project's skin and cotton color and normal pairs. Vertex colors carry local pigmentation.

[Walker lab measurements](measurements.json) used Chromium 156.0.8078.79 with ANGLE SwiftShader, eight warmups and eight timed samples per case. Synchronized time includes blocking readback. Payload estimates include attributes, mipmaps and the pose palette, excluding driver overhead.

| Preset | Actors | Buffer    | Draws | Triangles | Buffer bytes | Texture bytes | Mean submission / sync (ms) |
| ------ | -----: | --------- | ----: | --------: | -----------: | ------------: | --------------------------: |
| High   |      1 | 960 × 540 |     7 |     5,998 |      474,080 |     6,028,880 |               0.312 / 17.59 |
| Low    |     16 | 691 × 388 |     7 |    95,968 |      480,860 |     6,028,880 |               0.400 / 79.12 |

Both passed WebGL error and context checks. Geometries/textures went from 0/1 to 7/6 and back to 0/1 after disposal. The remaining lookup belongs to the renderer. Software measurements cannot establish hardware FPS. Physical GPU and LAN validation remain pending until December 19, 2026.

## Reproduce

Use Blender 4.3.2, Node 24 with the repository lockfile installed, Chromium (override with `CHROMIUM`) and FFmpeg with libx264. Run from this directory after backing up any hand edits. The [sculpture](generate.py) and [motion curves](stride.py) use [shared tools](../elite-tools/), the original Walker rig and its quaternion baker. All art is procedural project work.

```sh
blender -b --python-exit-code 1 -P generate.py
blender -b --python-exit-code 1 -P validate.py
node capture.mjs stills
node capture.mjs bite
node capture.mjs measure
node capture.mjs reel
node ../elite-tools/verify.mjs
../../node_modules/.bin/biome format --write measurements.json validation.json
```

Select **EliteBruteRig** in the Action Editor. Frame 1 starts each clip. The sample after the listed interval count closes a loop or holds a one-shot endpoint. Baked keys have no live IK or finger controls. The 24 Hz pose palette interpolates matrices and can differ between samples from the reimported GLB. Angular features, projected texture seams and occasional overlaps in layered tissue, fingers or clothing remain possible. Contact checks assume a level floor.
