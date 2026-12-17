# FINAL STAND · Elite collection

**0.9.5 Enemy Evolution visual review.** Elite Walker V2 is the approved reference. Elite Runner, Brute and Toxic await owner visual approval. These standalone prototypes leave the 0.9.4.1 game unchanged.

[All eight at matched scale](all.webp) · [Four Elites](elite.webp) · [Low light](night.webp) · [Seven-action showcase](showcase.mp4) · [Mixed instances](mixed.png)

![All eight variants, Ordinary on the left of each pair](all.webp)

The [studio](lineup.js) loads the eight animated GLBs at their authored scale. The stills share the same starting Idle pose time, floor, orthographic projection and lighting direction. The low-light study reduces lamp power while retaining the cool rim light. The 12 fps showcase starts each action simultaneously, loops the cycles at their own rates and holds shorter one-shots at their endpoints. Use the individual 24 fps reels to judge contacts.

| Species                              | Ordinary vs Elite                       | Animated Elite                    | Motion                                                                   | Triangles | Joints | Groups | GLB bytes |
| ------------------------------------ | --------------------------------------- | --------------------------------- | ------------------------------------------------------------------------ | --------: | -----: | -----: | --------: |
| [Walker](../walker-motion/README.md) | [Pair](walker.webp)                     | [GLB](../walker-motion/elite.glb) | [Reel](../walker-motion/motion.mp4) · [GIF](../walker-motion/motion.gif) |     5,892 |     19 |      8 | 2,600,356 |
| [Runner](../elite-runner/README.md)  | [Pair](../elite-runner/comparison.webp) | [GLB](../elite-runner/elite.glb)  | [Reel](../elite-runner/motion.mp4) · [GIF](../elite-runner/motion.gif)   |     5,810 |     20 |      6 | 2,797,420 |
| [Brute](../elite-brute/README.md)    | [Pair](../elite-brute/comparison.webp)  | [GLB](../elite-brute/elite.glb)   | [Reel](../elite-brute/motion.mp4) · [GIF](../elite-brute/motion.gif)     |     5,998 |     20 |      6 | 2,898,832 |
| [Toxic](../elite-toxic/README.md)    | [Pair](../elite-toxic/comparison.webp)  | [GLB](../elite-toxic/elite.glb)   | [Reel](../elite-toxic/motion.mp4) · [GIF](../elite-toxic/motion.gif)     |     5,960 |     21 |      6 | 2,836,608 |

## What to inspect

- **Walker** sets the baseline with its upright stance, raised shoulder lesions and hooked hand.
- **Runner** leans over the lead foot with an exposed ridge between raised shoulder blades. Watch the tucked heel and long arm drive in Run.
- **Brute** carries a sloping bank of plates above an enlarged fist. Watch the torso rotate before the slower strike and settle on impact with the floor.
- **Toxic** tilts away from a chain of shoulder growths. Watch the abdominal lobes recoil together and contract during Death.

The new [Runner](../elite-runner/bite.mp4), [Brute](../elite-brute/bite.mp4) and [Toxic](../elite-toxic/bite.mp4) face studies show Idle and Attack from three angles. Their model pages link to the original frames at rest and maximum opening.

## Mixed rendering check

The [smoke test](mixed.js) used Chromium 156 and ANGLE SwiftShader at Low with four instances of each Elite. The [existing crowd helper](../walker-motion/crowd.js) built one pose texture per variant. All seven sampled actions submitted 26 draws and 94,640 triangles per frame. WebGL reported no errors or context loss. The [recorded counts](mixed.json) went from 0 geometries and 1 renderer texture to 26 geometries and 21 textures, then returned to baseline on release.

The check samples each action once across staggered instances. It does not measure full-capacity gameplay, hardware FPS or one-shot state management. Physical GPU and LAN validation remain pending until December 19, 2026.

## Reproduce

From this directory use Node 24, the installed repository lockfile, Chromium and FFmpeg with libx264. Override the Chromium path with `CHROMIUM`. The [capture script](capture.mjs) starts a temporary loopback Vite server and writes only the review outputs here. The lab adapter exposes the original Walker graphics and disposal helpers in memory. All source GLBs are read-only inputs.

```sh
node capture.mjs stills
node capture.mjs reel
node capture.mjs mixed
../../node_modules/.bin/biome format --write mixed.json
```
