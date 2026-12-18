# FINAL STAND · Enemy prototypes

The owner has visually approved the [Ordinary Walker](walker-motion/README.md), [Elite Walker V2](elite-walker-v2/README.md), [Ordinary Runner](runner/README.md), [Ordinary Brute](brute/README.md) and [Ordinary Toxic](toxic/README.md) for the 0.9.5 Enemy Evolution milestone. Preserve all five models, including their mouths, animations, textures, materials and visual previews. The guidance below applies only to future models. The prototypes remain separate from the 0.9.4.1 game.

## Mouth design for future enemy models only

Start with realistic human facial proportions before introducing infection-related deformities. Evaluate the whole face for grounded biological horror. A convincing recessed cavity does not justify an oversized mouth.

- **Proportions.** Check mouth width and vertical opening against the size of the head. Keep lips thin enough to blend into the surrounding tissue. Avoid protruding rims, sharply outlined lips and corners pulled into a permanent grin.
- **Teeth and gums.** Use naturally sized teeth with irregular spacing and damage. Limit exposed gum tissue so the expression stays believable.
- **Depth.** Use shallow, recessed geometry with shading that darkens toward the throat. Separate the lips, gums, teeth and inner surfaces with subtle contours and lighting. A flat dark surface behind the teeth can make the opening look sealed.
- **Motion.** Prefer a closed or slightly open mouth at rest. Tailor jaw movement to each model. Allow a wider opening during Attack only when the anatomy supports it. A separate jaw joint is optional.
- **Review.** Watch Idle and Attack from the front, side and three-quarter angles, both close up and at actual gameplay distances. Check the entire face at rest and at the widest opening for natural proportions, visible depth and a readable expression. Reject cartoon-like exaggeration.

Use the [approved Brute mouth](brute/README.md#mouth) and its [Idle and Attack footage](brute/bite.mp4) for cavity construction and jaw articulation only. Its mouth size, lip thickness and overall facial proportions are unsuitable as targets for future models. Reuse existing resources and avoid unnecessary materials, textures, bones and geometry.

## Elite prototypes awaiting owner visual approval

[Owner-requested crimson eye revision](elite-collection/eyes.webp) · [Updated Elite Walker portrait](walker-motion/elite-face.webp)

All four animated Elites now have bright red, subtly emissive eyes for visibility in darkness. The revision leaves the approved Ordinary enemies, facial structure and movement unchanged.

[Collection review](elite-collection/README.md) · [All eight at matched scale](elite-collection/all.webp) · [Four Elite silhouettes](elite-collection/elite.webp) · [Low light](elite-collection/night.webp) · [Animation showcase](elite-collection/showcase.mp4)

The [animated Elite Walker](walker-motion/elite.glb) uses the approved V2 design. The following three standalone studies await owner review.

- [Elite Runner](elite-runner/README.md)
- [Elite Brute](elite-brute/README.md)
- [Elite Toxic](elite-toxic/README.md)

## Outstanding checks

Physical GPU validation remains pending until December 19, 2026. The [Walker measurements](walker-motion/PERFORMANCE.md), [Runner checks](runner/README.md#targeted-rendering-checks), [Brute checks](brute/README.md#targeted-rendering-checks) and [Toxic checks](toxic/README.md#targeted-rendering-checks) used software rendering and cannot establish hardware performance.

Repository-wide lint previously reported three Biome formatting errors in [walker-motion/README.md](walker-motion/README.md), [walker-motion/PERFORMANCE.md](walker-motion/PERFORMANCE.md) and [walker-motion/measurements.json](walker-motion/measurements.json). These files remain unchanged.
