# Enemy rendering · Task 007D.4.1

Frozen on December 18, 2026 by Filip (LuXa). Source paths below are relative to [prototypes](https://github.com/filipluksa222/final-stand/tree/d863cf4c233a0da43c2a90bc1830dcdc6a2b9f17/prototypes) at binary revision `d863cf4c233a0da43c2a90bc1830dcdc6a2b9f17`. The [approval record](https://github.com/filipluksa222/final-stand/blob/a746a86f3a6d3da410dd84c541efd8289e51bd29/prototypes/README.md) at `a746a86f3a6d3da410dd84c541efd8289e51bd29` refers to these same bytes. Vite copies `public/enemies/` to `dist/client/enemies/` once. The existing server serves these paths with ETags.

| Source                     | File in public/enemies |   Bytes | SHA-256                                                          |
| -------------------------- | ---------------------- | ------: | ---------------------------------------------------------------- |
| walker-motion/ordinary.glb | walker.glb             | 2535364 | a0fa6568a4e0c27dc64ae45d186ed46e284c3adf7fb03fdb7e2b6980ada8e7cc |
| runner/runner.glb          | runner.glb             | 2851376 | 9b337b14ccd94ea6485789208494fa3ed3d31864c807b9718180db8d2b1f8e45 |
| brute/brute.glb            | brute.glb              | 2871088 | 919a1bc86ee3b1b6fbab1a5715e337fbb7d9e93e98cf77e61544c63fe6a2aa8b |
| toxic/toxic.glb            | toxic.glb              | 2820092 | 630b3100befb800af139a74f42c4ad90722273ed1a5e477050369bd5611a92ab |
| walker-motion/elite.glb    | elite-walker.glb       | 2600372 | 33b7a7cef25f923af9612b4119b07f8f834bd415bbd4cf1749a2710e5a06b964 |
| elite-runner/elite.glb     | elite-runner.glb       | 2799020 | a2b3ac48a9d4344be474684561fc835434ae1eb087bc93d6d4666f4ae5552f29 |
| elite-brute/elite.glb      | elite-brute.glb        | 2900432 | d83a3c0d56b5e008af3198db5a0a6e125ccf99259115b324d3add1ccdd8b087a |
| elite-toxic/elite.glb      | elite-toxic.glb        | 2838208 | bb36715a6180c7236d51f5ba063d1daa2898388a78e33581eb6f2581a94dd06e |

## Design

Keep the existing RemoteBuffer, session loop, contact discs, Boss and procedural fallback. Adapt the Walker lab's 24 Hz mesh-space palette and instance transforms to the production material groups. The lab cycles every clip and lacks lifecycle control. In production, advance state per actor independently of visible slots, clamp one-shots, and use the same deformation for the last-target stencil. No per-enemy mixer, dynamic light or shadow pass.

Each scene owns one loader and one pending or settled request per selected variant. Vite and sirv use the same root-relative URLs. Release source skeletons after baking and dispose batches and shared textures on scene teardown. Failure is sticky within one scene to prevent repeated downloads. A new scene retries. Elites are opt-in only in isolated test code.
