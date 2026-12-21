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
- [WARLORD — Video Game Announcer](https://opengameart.org/content/warlord-video-game-announcer), recorded and produced by VoiceBosch (SoundBiter SFX). Original recordings and adapted clips are [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), separately from the source code. Silence trimmed, tails faded, downmixed to mono, moderately compressed, loudness adjusted, peak limited and encoded to Vorbis. See the shipped notice for the original WAV filenames and source directory. No endorsement implied.
- 36 clips total 529,886 bytes. The boss warning, other combat effects, monster calls, ambience, score and fallback patches are original Web Audio synthesis.

| WARLORD file            | Bytes | Use      |
| ----------------------- | ----: | -------- |
| start.ogg               | 13733 | Active   |
| rampage.ogg             | 18685 | Active   |
| double.ogg              | 17290 | Active   |
| triple.ogg              | 21141 | Active   |
| dominating.ogg          | 18126 | Active   |
| unstoppable.ogg         | 20400 | Active   |
| targetLocked.ogg        | 18646 | Reserved |
| firstBlood.ogg          | 19047 | Active   |
| headshot.ogg            | 17270 | Active   |
| multi.ogg               | 19023 | Active   |
| lastManStanding.ogg     | 26488 | Reserved |
| objectiveCompleted.ogg  | 25375 | Reserved |
| complete.ogg            | 19236 | Active   |
| missionFailed.ogg       | 20072 | Reserved |
| missionAccomplished.ogg | 21008 | Reserved |
| finalStand.ogg          | 19455 | Active   |
| annihilation.ogg        | 22494 | Active   |
| eradication.ogg         | 20359 | Active   |
| targetSecured.ogg       | 20198 | Reserved |
| over.ogg                | 21353 | Active   |

## FINAL STAND enemy models

The eight GLBs in `public/enemies` come from this project's approved prototype collection. See the [frozen inventory](docs/ENEMY_RENDERING_007D41.md) for source paths and hashes. No external artwork or additional third-party license is introduced.
