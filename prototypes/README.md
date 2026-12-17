# FINAL STAND · Enemy prototypes

The owner has visually approved the [Ordinary Walker](walker-motion/README.md), [Elite Walker V2](elite-walker-v2/README.md), [Ordinary Runner](runner/README.md) and [Ordinary Brute](brute/README.md) for the 0.9.5 Enemy Evolution milestone. Preserve these models, including their mouths, animations and materials. The prototypes remain separate from the 0.9.4.1 game.

## Mouth design for future enemy models only

An open mouth should read as a recessed cavity. A flat black or dark-grey surface behind the teeth can make the opening look sealed.

- Use shallow, recessed geometry and shading that darkens toward the back of the mouth. Give the lips, gums, teeth and inner mouth distinct edges or lighting where appropriate.
- Review both Idle and Attack in motion. Check the resting pose and the widest opening for visible depth and separation, especially from the front and at a three-quarter angle.
- Keep the established horror style and prioritize a convincing silhouette over anatomical precision. Reuse existing resources and avoid unnecessary materials, textures, bones and geometry.

The [approved Brute mouth](brute/README.md#mouth) shows how a recessed cavity and an articulated jaw keep the teeth, gums and tongue distinct through [Idle and Attack](brute/bite.mp4). Future prototypes can use this as a visual reference. A separate jaw joint is optional.

## Outstanding checks

Physical GPU validation remains pending until December 19, 2026. The [Walker measurements](walker-motion/PERFORMANCE.md), [Runner checks](runner/README.md#targeted-rendering-checks) and [Brute checks](brute/README.md#targeted-rendering-checks) used software rendering and cannot establish hardware performance.

Repository-wide lint previously reported three Biome formatting errors in [walker-motion/README.md](walker-motion/README.md), [walker-motion/PERFORMANCE.md](walker-motion/PERFORMANCE.md) and [walker-motion/measurements.json](walker-motion/measurements.json). These files remain unchanged.
