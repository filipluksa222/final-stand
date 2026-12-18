# FINAL STAND · Enemy prototypes

**v0.9.5 Enemy Evolution · Visual prototype phase officially closed on December 18, 2026.** Filip (LuXa) visually approved and froze all eight animated variants, including the final crimson Elite eyes, at asset revision `d863cf4c233a0da43c2a90bc1830dcdc6a2b9f17`.

Approval covers geometry, anatomy, faces and mouths, clothing, mutations, materials, textures, eye treatments, rigs, skinning, all animations and visual presentation. Preserve the Blender scenes, GLBs, previews, reels and validation records exactly as delivered. Do not regenerate, optimize, replace or redesign frozen assets. Any intentional visual change requires explicit owner authorization. Reproduction commands in the studies are historical instructions.

## Approved asset inventory

These are the canonical animated assets for future integration. Each GLB contains the same seven named actions. **Idle**, **Walk**, **Run** and **Stunned** loop. **Attack**, **Hit** and **Death** play once. Hold the final Death pose.

| Enemy                             | Class    | Owner status | Animated GLB                      | Editable source                         | Triangles | Joints | Groups | GLB bytes | Preview                               |
| --------------------------------- | -------- | ------------ | --------------------------------- | --------------------------------------- | --------: | -----: | -----: | --------: | ------------------------------------- |
| [Walker](walker-motion/README.md) | Ordinary | Approved     | [GLB](walker-motion/ordinary.glb) | [Blender](walker-motion/ordinary.blend) |     5,072 |     19 |      7 | 2,535,364 | [View](elite-collection/walker.webp)  |
| [Walker](walker-motion/README.md) | Elite    | Approved     | [GLB](walker-motion/elite.glb)    | [Blender](walker-motion/elite.blend)    |     5,892 |     19 |      8 | 2,600,372 | [View](walker-motion/elite-full.webp) |
| [Runner](runner/README.md)        | Ordinary | Approved     | [GLB](runner/runner.glb)          | [Blender](runner/runner.blend)          |     5,998 |     19 |      8 | 2,851,376 | [View](runner/full.png)               |
| [Runner](elite-runner/README.md)  | Elite    | Approved     | [GLB](elite-runner/elite.glb)     | [Blender](elite-runner/elite.blend)     |     5,810 |     20 |      7 | 2,799,020 | [View](elite-runner/full.webp)        |
| [Brute](brute/README.md)          | Ordinary | Approved     | [GLB](brute/brute.glb)            | [Blender](brute/brute.blend)            |     5,994 |     20 |      6 | 2,871,088 | [View](brute/full.png)                |
| [Brute](elite-brute/README.md)    | Elite    | Approved     | [GLB](elite-brute/elite.glb)      | [Blender](elite-brute/elite.blend)      |     5,998 |     20 |      7 | 2,900,432 | [View](elite-brute/full.webp)         |
| [Toxic](toxic/README.md)          | Ordinary | Approved     | [GLB](toxic/toxic.glb)            | [Blender](toxic/toxic.blend)            |     5,720 |     21 |      6 | 2,820,092 | [View](toxic/full.png)                |
| [Toxic](elite-toxic/README.md)    | Elite    | Approved     | [GLB](elite-toxic/elite.glb)      | [Blender](elite-toxic/elite.blend)      |     5,960 |     21 |      7 | 2,838,208 | [View](elite-toxic/full.webp)         |

Counts and byte sizes come from the approved GLBs. Groups count material primitives. Each enemy name links to the original study and its limitations. The earlier approvals of the Ordinary Walker, Runner, Brute and Toxic and the [static Elite Walker V2](elite-walker-v2/README.md) remain on record. The [animated Walker approval](walker-motion/APPROVAL.md) identifies the final Elite asset separately from V2.

[Collection record](elite-collection/README.md) · [Matched lineup](elite-collection/all.webp) · [Four Elites](elite-collection/elite.webp) · [Low light](elite-collection/night.webp) · [Seven-action showcase](elite-collection/showcase.mp4)

## Permanent Elite eye identity

Preserve the [approved crimson eyes](elite-collection/eyes.webp) on all four Elites. Bright, vivid red material emission in the animated GLBs keeps the eyes visible in darkness. The soft halo in review renders is preview-only. Keep the glow restrained and atmospheric, with natural eye size and grounded biological horror styling. Avoid flashlight beams, excessive bloom, cartoon shapes and science-fiction effects. Keep Ordinary eyes unchanged. Future integration should preserve this distinction without individual dynamic lights or unnecessary rendering systems.

The individual full-length Elite reels and GIFs retain the earlier eye treatment. Use the updated showcase, [Walker portrait](walker-motion/elite-face.webp) and [Runner](elite-runner/bite.mp4), [Brute](elite-brute/bite.mp4) and [Toxic](elite-toxic/bite.mp4) facial studies for the approved appearance.

## Mouth design for future enemy models only

Start with realistic human facial proportions before introducing infection-related deformities. Evaluate the whole face for grounded biological horror. A convincing recessed cavity does not justify an oversized mouth.

- **Proportions.** Check mouth width and vertical opening against the size of the head. Keep lips thin enough to blend into the surrounding tissue. Avoid protruding rims, sharply outlined lips and corners pulled into a permanent grin.
- **Teeth and gums.** Use naturally sized teeth with irregular spacing and damage. Limit exposed gum tissue so the expression stays believable.
- **Depth.** Use shallow, recessed geometry with shading that darkens toward the throat. Separate the lips, gums, teeth and inner surfaces with subtle contours and lighting. A flat dark surface behind the teeth can make the opening look sealed.
- **Motion.** Prefer a closed or slightly open mouth at rest. Tailor jaw movement to each model. Allow a wider opening during Attack only when the anatomy supports it. A separate jaw joint is optional.
- **Review.** Watch Idle and Attack from the front, side and three-quarter angles, both close up and at actual gameplay distances. Check the entire face at rest and at the widest opening for natural proportions, visible depth and a readable expression. Reject cartoon-like exaggeration.

Use the [approved Brute mouth](brute/README.md#mouth) and its [Idle and Attack footage](brute/bite.mp4) for cavity construction and jaw articulation only. Its mouth size, lip thickness and overall facial proportions are unsuitable as targets for future models. Reuse existing resources and avoid unnecessary materials, textures, bones and geometry.

## Technical limits and outstanding checks

Visual approval does not establish hardware, gameplay, integration or production-release readiness. Production integration has not begun. The game remains at 0.9.4.1. This prototype work implemented no Elite gameplay statistics or spawn rules.

Chromium and ANGLE SwiftShader provided software rendering measurements. The [mixed Elite smoke test](elite-collection/mixed.json) covered 16 instances. Full-capacity production performance at 80 solo or 120 co-op enemies remains unverified. Physical GPU and LAN validation remain pending until December 19, 2026. See the [Walker measurements](walker-motion/PERFORMANCE.md), [Runner checks](runner/README.md#targeted-rendering-checks), [Brute checks](brute/README.md#targeted-rendering-checks) and [Toxic checks](toxic/README.md#targeted-rendering-checks).

The [crowd prototype](walker-motion/crowd.js) cycles pose rows without managing one-shot completion or clamping. Its 24 Hz matrix interpolation can differ from the authored deformation between samples. Ground-contact checks assume level terrain. Local intersections and projected texture seams can remain visible.

The existing Vite warning concerns a 555.96 kB rendering chunk above the 500 kB threshold. Repository-wide lint previously reported three Biome formatting errors in [walker-motion/README.md](walker-motion/README.md), [walker-motion/PERFORMANCE.md](walker-motion/PERFORMANCE.md) and [walker-motion/measurements.json](walker-motion/measurements.json). These files remain unchanged.
