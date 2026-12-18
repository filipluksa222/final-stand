# Elite Walker · first visual review

**Historical static first study.** The [approved animated Elite Walker](../walker-motion/APPROVAL.md) carries the final crimson eye treatment. The generation instructions below are archival.

[Three-quarter](three-quarter.png) · [Front](front.png) · [Side](side.png)

A torn high-visibility jacket leaves the infected chest exposed. A fan of bony growths lifts one shoulder above the other. The stance and hand positions are static.

Run `blender -b --factory-startup --python-exit-code 1 -P generate.py` from this folder with Blender 4.3.2. The script resets the scene and replaces the source, GLB and three previews beside the script. Back up hand edits before regenerating.

The editable scene keeps 85 separate model parts plus the preview floor, camera and lights. The GLB combines the character into one mesh with 10 materials and 2,708 triangles. The eyes use emissive material. The surrounding glow comes from the preview compositor and depends on viewer bloom in other renderers.

All geometry and materials originate in the script. No external assets, textures, rig, animations or gameplay dependencies.
