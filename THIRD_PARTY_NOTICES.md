# Third-party notices

Direct dependencies are sourced from the npm registry. Versions and transitive dependencies are recorded in package-lock.json. The production build generates dist/client/licenses.md for bundled dependencies. Retain the applicable upstream notices when redistributing software or assets.

| Direct packages                          | License declared by installed package |
| ---------------------------------------- | ------------------------------------- |
| three, socket.io, socket.io-client, sirv | MIT                                   |
| @fontsource/barlow-condensed             | OFL-1.1                               |
| @types/node, @types/three, vite, vitest  | MIT                                   |
| typescript, @playwright/test             | Apache-2.0                            |
| @biomejs/biome                           | MIT OR Apache-2.0                     |

Barlow Condensed by [The Barlow Project Authors](https://github.com/jpt/barlow) is bundled locally via [Fontsource](https://fontsource.org/fonts/barlow-condensed). Copyright 2017 The Barlow Project Authors. See the SIL Open Font License 1.1 in the package LICENSE file and generated browser notices.

The procedural scenery, pine emblem and menu paths were created for this project. The menu screenshot shows the application in Chromium. No external model, texture, icon or audio packs are included. Record source, creator, license and required attribution before introducing assets. Any repository code license applies separately and does not relicense third-party work.

## Task 007A visual sources

No external models, textures or asset packs were imported. The project creates the scenery, characters, equipment, sky, particle geometry and lamp falloff in `src/client/rendering/`. The menu paths, shop silhouettes and pine emblem are project drawings. Images in `docs/visuals/` are Chromium captures of that work. They are documentation only.

- [Quaternius, Ultimate Nature Pack](https://quaternius.com/packs/ultimatenature.html) lists 150 models, FBX, OBJ and Blend formats, a download link and [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) for this pack. We chose the procedural silhouettes to match the arena solids and avoid conversion. No pack files were downloaded or distributed.
- [Kenney, Nature Kit](https://kenney.nl/assets/nature-kit) returned HTTP 403 during evaluation. Availability and terms were unverified. No files were used.

The existing Barlow Condensed package supplies unmodified local font files from `node_modules/@fontsource/barlow-condensed/files/` through Vite. Retain the copyright and OFL text with those fonts.

## Task 007B audio

All sounds, ambient loops and music are original procedural work for FINAL STAND in `src/client/audio/synthesis.ts`. The client generates them in memory using the browser Web Audio API. No samples, external scores, audio libraries, visual assets or runtime services were added. There are no additional third-party audio licenses or attribution requirements.
