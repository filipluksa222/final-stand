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

The procedural scenery, pine emblem and menu paths were created for this project. The menu screenshot shows the application in Chromium. No external model, texture or icon packs are included. Record source, creator, license and required attribution before introducing assets. Any repository code license applies separately and does not relicense third-party work.

## Task 007A visual sources

No external models, textures or asset packs were imported. The project creates the scenery, characters, equipment, sky, particle geometry and lamp falloff in `src/client/rendering/`. The menu paths, shop silhouettes and pine emblem are project drawings. Images in `docs/visuals/` are Chromium captures of that work. They are documentation only.

- [Quaternius, Ultimate Nature Pack](https://quaternius.com/packs/ultimatenature.html) lists 150 models, FBX, OBJ and Blend formats, a download link and [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) for this pack. We chose the procedural silhouettes to match the arena solids and avoid conversion. No pack files were downloaded or distributed.
- [Kenney, Nature Kit](https://kenney.nl/assets/nature-kit) returned HTTP 403 during evaluation. Availability and terms were unverified. No files were used.

The existing Barlow Condensed package supplies unmodified local font files from `node_modules/@fontsource/barlow-condensed/files/` through Vite. Retain the copyright and OFL text with those fonts.

## Task 007B audio

At 007B, all sounds, ambient loops and music were original procedural work for FINAL STAND in `src/client/audio/synthesis.ts`. The client generates them in memory using the browser Web Audio API. No samples, external scores, audio libraries, visual assets or runtime services were added. There are no additional third-party audio licenses or attribution requirements.

## Task 007D.2 · locally served audio

Retain [the shipped notice](public/audio/NOTICE.txt) with the game. All audio files below are mono 44.1 kHz Ogg Vorbis in public/audio. File sizes in bytes follow the filename stems in order.

- [Gunshot Sounds](https://opengameart.org/content/gunshot-sounds) by Tabasco, © 2009 Vincent Sevedge. The listing says CC0. We retain the archive's [CC BY 3.0 Unported](https://creativecommons.org/licenses/by/3.0/) attribution and license. Edited field recordings, trimmed, filtered, retimed and layered with bass transients, mechanical details and short reflections. Suffixes 0 and 1 designate separate takes or composites. CZ-52 (cz.wav) → pistol 6896/6876 and smg 6155/5919. SKS (sks.wav) → ar 7598/7290 and lmg 8840/8693. Mosin Nagant (mosin.wav) → sniper 12840/13457 and, combined with shotty.wav, shotgun 10294/10512.
- [Gun Reload Sound Effects](https://opengameart.org/content/gun-reload-sound-effects) by BMacZero, [CC0](https://creativecommons.org/publicdomain/zero/1.0/). Trimmed, filtered and levelled clipload1.wav → reload 6554, clipload2.wav → insert 5701, both spliced → chamber 7205, singlebullet1.wav → shell 5657. Clip transients also layered into SMG, AR and LMG.
- Original English announcements rendered offline via FFmpeg Flite with [CMU Arctic RMS](https://github.com/marytts/voice-cmu-rms/blob/master/LICENSE.txt), Carnegie Mellon University, [Flite terms](https://github.com/festvox/flite/blob/master/COPYING). Permissive use including commercial distribution. Only rendered clips ship. Lowered pitch, band EQ, compression, radio reflections and a synthesized impact. double 15449, triple 14758, multi 14429, bossWave 18783. Reserved only for later use are quad 13338, rampage 16240, bloodbath 15406, carnage 12863, massacre 14249, annihilation 20439 and extinction 17643.
- 27 clips total 304,084 bytes. Other combat sounds, monster calls, ambience, score and fallback patches are original Web Audio synthesis.
