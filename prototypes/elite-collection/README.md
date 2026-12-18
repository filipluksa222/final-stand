# FINAL STAND · Elite collection

**Visually approved and frozen on December 18, 2026 by Filip (LuXa).** The [collection freeze](../README.md#approved-asset-inventory) covers all eight animated variants and the final crimson Elite eyes at `d863cf4c233a0da43c2a90bc1830dcdc6a2b9f17`. Any visual change requires explicit owner authorization. The game remains at 0.9.4.1. The [static V2 reference](../elite-walker-v2/README.md) preceded the [approved animated Elite Walker](../walker-motion/APPROVAL.md).

[**Review all four faces in low light**](eyes.webp) · [Walker portrait](../walker-motion/elite-face.webp) · [Walker full body](../walker-motion/elite-full.webp) · [Walker at 5 and 10 m](../walker-motion/elite-night.webp)

The owner approved bright crimson, subtly emissive eyes on all four Elites. Only the eye treatment changed. Walker retains its dedicated Ember material. The other three use one additional group each to separate the eyes from enamel on the teeth and clothing. No new texture or light is required. The GLBs emit red directly. The stills and showcase add a small [review-only halo](../elite-tools/glow.js) around saturated red highlights. The individual motion reels and GIFs remain pre-revision movement references. Use the showcase and face studies for the approved eye treatment.

[All eight at matched scale](all.webp) · [Four Elites](elite.webp) · [Low light](night.webp) · [Seven-action showcase](showcase.mp4) · [Mixed instances](mixed.png)

![All eight variants, Ordinary on the left of each pair](all.webp)

The [studio](lineup.js) loads the eight animated GLBs at their authored scale. The stills share the same starting Idle pose time, floor, orthographic projection and lighting direction. The low-light study reduces lamp power while retaining the cool rim light. The 12 fps showcase starts each action simultaneously, loops the cycles at their own rates and holds shorter one-shots at their endpoints. Use the individual 24 fps reels to judge contacts.

| Species                              | Ordinary vs Elite                       | Animated Elite                    | Motion                                                                   | Triangles | Joints | Groups | GLB bytes |
| ------------------------------------ | --------------------------------------- | --------------------------------- | ------------------------------------------------------------------------ | --------: | -----: | -----: | --------: |
| [Walker](../walker-motion/README.md) | [Pair](walker.webp)                     | [GLB](../walker-motion/elite.glb) | [Reel](../walker-motion/motion.mp4) · [GIF](../walker-motion/motion.gif) |     5,892 |     19 |      8 | 2,600,372 |
| [Runner](../elite-runner/README.md)  | [Pair](../elite-runner/comparison.webp) | [GLB](../elite-runner/elite.glb)  | [Reel](../elite-runner/motion.mp4) · [GIF](../elite-runner/motion.gif)   |     5,810 |     20 |      7 | 2,799,020 |
| [Brute](../elite-brute/README.md)    | [Pair](../elite-brute/comparison.webp)  | [GLB](../elite-brute/elite.glb)   | [Reel](../elite-brute/motion.mp4) · [GIF](../elite-brute/motion.gif)     |     5,998 |     20 |      7 | 2,900,432 |
| [Toxic](../elite-toxic/README.md)    | [Pair](../elite-toxic/comparison.webp)  | [GLB](../elite-toxic/elite.glb)   | [Reel](../elite-toxic/motion.mp4) · [GIF](../elite-toxic/motion.gif)     |     5,960 |     21 |      7 | 2,838,208 |

## Approved visual characteristics

- **Walker** sets the baseline with its upright stance, raised shoulder lesions and hooked hand.
- **Runner** leans over the lead foot with an exposed ridge between raised shoulder blades. Watch the tucked heel and long arm drive in Run.
- **Brute** carries a sloping bank of plates above an enlarged fist. Watch the torso rotate before the slower strike and settle on impact with the floor.
- **Toxic** tilts away from a chain of shoulder growths. Watch the abdominal lobes recoil together and contract during Death.

The new [Runner](../elite-runner/bite.mp4), [Brute](../elite-brute/bite.mp4) and [Toxic](../elite-toxic/bite.mp4) face studies show Idle and Attack from three angles. Their model pages link to the original frames at rest and maximum opening.

## Mixed rendering check

The [smoke test](mixed.js) used Chromium 156 and ANGLE SwiftShader at Low with four instances of each Elite. The [existing crowd helper](../walker-motion/crowd.js) built one pose texture per variant. All seven sampled actions submitted 29 draws and 94,640 triangles per frame. WebGL reported no errors or context loss. The [recorded counts](mixed.json) went from 0 geometries and 1 renderer texture to 29 geometries and 21 textures, then returned to baseline on release.

The check samples each action once across staggered instances. It does not measure full-capacity gameplay, hardware FPS or one-shot state management. Physical GPU and LAN validation remain pending until December 19, 2026.

## Historical reproduction instructions

Do not run these commands against frozen assets or review media.

From this directory use Node 24, the installed repository lockfile, Chromium and FFmpeg with libx264. Override the Chromium path with `CHROMIUM`. To reapply the material in an existing animated Elite directory, back up hand edits and run `blender -b elite.blend --python-exit-code 1 -P ../elite-tools/eyes.py` there. This saves the scene and re-exports its GLB without rebaking actions. The [capture script](capture.mjs) starts a temporary loopback Vite server and writes the collection studies here and the Walker portrait set under `walker-motion`. The lab adapter exposes the original Walker graphics and disposal helpers in memory. All source GLBs are read-only inputs.

```sh
node capture.mjs portrait
node capture.mjs stills
node capture.mjs reel
node capture.mjs mixed
../../node_modules/.bin/biome format --write mixed.json
```
