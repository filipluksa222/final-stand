# Elite Walker V2 · visual review

**Historical, owner-approved static V2 reference. Preserve the original study and its previews.** The [approved animated Elite Walker](../walker-motion/APPROVAL.md) carries the final crimson eye treatment. The generation instructions below are archival.

[Full-body comparison, V1 left and V2 right](comparison.png) · [Face](face.png) · [Front](front.png) · [Side](side.png) · [Three-quarter](three-quarter.png) · [Distance](distance.png)

The infected shoulder follows the trapezius into the arm. Torn charcoal cotton exposes the branching vessels and tendons. The skull uses sculpted cross sections around the orbits, cheeks and jaw. The full-body comparison matches framing and scale. V2 uses a dimmer key and fill.

The distance render simulates a level, unobstructed standing camera on flat ground with the Walker 5 m ahead of the player. It uses 65° vertical field of view, a 3.35 m boom, 0.75 m shoulder offset and 1.77 m camera height from src/client/ui/settings.ts and src/shared/aim.ts. The studio scene omits the player, HUD and environment. Eye bloom depends on the viewer.

## Rebuild

From this directory run `blender -b --factory-startup --python-exit-code 1 -P generate.py` with Blender 4.3.2. The script resets the scene and overwrites generated files here. It reads the sibling V1 three-quarter PNG for comparison only. Back up hand edits first.

The source retains 125 editable parts plus the preview studio. The static GLB batches them into one mesh with eight materials and 5,892 triangles. Both files include the four 512 × 512 PNGs. Reuse skin.png and cloth.png as sRGB base colors and their -normal maps as non-color tangent normals at strength 0.65. The generator bakes seeded periodic noise, capillaries and weave to pixels via Blender's bundled NumPy. UVs use box projection at three repeats per meter. Projection changes can show seams at close range.

All assets originate in the project. No external assets, rig, animation or game integration.
