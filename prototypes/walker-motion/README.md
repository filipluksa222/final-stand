# Walker motion study

[Motion reel](motion.mp4) · [GIF](motion.gif) · [Silhouette comparison](comparison.png) · [Horde measurements](PERFORMANCE.md)

| Model | Editable scene | Animated asset | Triangles |
| --- | --- | --- | ---: |
| Ordinary | [Blender](ordinary.blend) | [GLB](ordinary.glb) | 5,072 |
| Elite | [Blender](elite.blend) | [GLB](elite.glb) | 5,892 |

Both scenes use the same 19-joint hierarchy, named actions and embedded V2 material maps. Each GLB is self-contained. The ordinary Walker omits the lesion clusters, chest growths, inflamed vessel and hooked nails. Its eyes use non-emissive enamel. All content derives from the project's [approved V2](../elite-walker-v2/README.md).

## Motion

Select the Walker armature and open the Action Editor to switch actions. The scene starts on Idle. Set the playback range to frames 1 through the duration in frames below for a repeating preview. Each action includes its endpoint one frame later. In a GLB viewer use repeat for the four cycles and play the other three once. Clamp Death at the end.

| Action | Frames at 24 fps | Playback | Motion |
| --- | ---: | --- | --- |
| Idle | 72 | Loop | Breathing, shoulder drift and head movement |
| Walk | 20 | Loop | 1.50 m per cycle at 1.8 m/s |
| Run | 16 | Loop | 2 m per cycle at 3 m/s, brief flight |
| Attack | 28 | Once | Wind-up, leading arm strike at about 0.57 s, recovery |
| Hit | 14 | Once | Recoil and forward recovery |
| Stunned | 48 | Loop | Bent knees and swaying head |
| Death | 38 | Once | Buckle, backward fall and settle |

Travel is in place. Move the character at the indicated speed along its facing direction to keep the feet planted in world space. Scale the animation rate with travel speed. The reel moves the floor grid instead. The two character views share the same time. The comparison still uses matching angles.

## Reproduce

Run these commands from this directory. The first command overwrites only the two generated scene and GLB pairs here. Back up hand edits before rebuilding.

```sh
blender -b --python-exit-code 1 -P rig.py
blender -b --python-exit-code 1 -P validate.py
node run.mjs preview
node run.mjs
node report.mjs
```

Blender 4.3.2 supplies the Python modules. Use Node 24 with the repository's existing Three.js, Vite and Playwright packages, local Chromium (override the executable with CHROMIUM), and FFmpeg for the reel. The runner serves a private loopback page during capture and benchmarking. It uses no external services or game session.

- [rig.py](rig.py) reads V2, assigns weights by named anatomical region and height, joins the parts, and adds a deforming armature. Adjust the landmarks and region names to fit another humanoid. The rig uses Blender meters, Z up, facing negative Y.
- [motion.py](motion.py) solves the two leg segments analytically from ankle targets and the rest joints. It converts world orientations to parent-relative quaternion keys. Edit pose curves and regenerate, or edit the baked keys directly. The rig has no live IK controls, finger bones or cloth simulation.
- [validate.py](validate.py) reimports each GLB and checks its skinned triangles, bones, embedded images, actions, finite vertex positions, stance heights, ground penetration, loop endpoints and final fall height at authored frames. These checks do not detect every local intersection or interpolation artifact.
- [studio.js](studio.js) and [preview.mjs](preview.mjs) render the exported actions with Three.js AnimationMixer. The lab uses a separate instancing shader for timing. The GLBs store emissive eyes. Bloom depends on the viewer.
