import * as T from "three";
import { soundtrack } from "../src/client/audio/events.ts";
import { defaults, Mixer } from "../src/client/audio/mixer.ts";
import { clips, futureSpeech } from "../src/client/audio/samples.ts";
import { landscape } from "../src/client/rendering/arena.ts";
import { flashlight } from "../src/client/rendering/flashlight.ts";
import { type Graphics, quality, resolution } from "../src/client/rendering/quality.ts";
import { walkers } from "../src/client/rendering/walkers.ts";
import { preferences } from "../src/client/ui/settings.ts";
import type { Frame } from "../src/shared/protocol.ts";

const frame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));

export async function render(graphics: Graphics, base: Frame) {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(65, 16 / 9, 0.1, 100);
  const renderer = new T.WebGLRenderer({ antialias: graphics === "high", stencil: true });
  renderer.shadowMap.enabled = !!quality[graphics].shadow;
  renderer.setPixelRatio(resolution(graphics, 1));
  renderer.setSize(800, 450);
  const land = landscape(scene, graphics),
    lamp = flashlight(scene);
  const actors = walkers(
    scene,
    document.createElement("div"),
    { ...preferences(), graphics },
    renderer,
  );
  await actors.loaded;
  if (actors.diagnostics().loaded.length !== 4) throw Error("Incomplete Ordinary model set");
  actors.apply(base, true);
  camera.position.set(0, 2.1, 21);
  camera.lookAt(0, 1, 8);
  const rows = [];
  const materials = new Set<T.Material>();
  scene.traverse((n) => {
    if (n instanceof T.Mesh || n instanceof T.Sprite) materials.add(n.material);
  });
  for (const stage of ["day", "night", "beam", "blackout", "emergency", "restore"]) {
    const dark = stage === "blackout" || stage === "emergency";
    lamp.set(stage === "beam" || stage === "emergency");
    land.update((stage === "day" ? 75 : 590) * 30, dark);
    const costs = [];
    for (let i = 0; i < 16; i++) {
      await frame();
      const t = performance.now();
      lamp.aim(camera, { x: 0, z: 18 }, 0);
      actors.draw(camera, 0);
      renderer.render(scene, camera);
      if (i >= 4) costs.push(performance.now() - t);
    }
    const canvas = renderer.domElement;
    const gl = renderer.getContext();
    const pixels = new Uint8Array(canvas.width * canvas.height * 4);
    gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    let brightness = 0;
    for (let i = 0; i < pixels.length; i += 4)
      brightness += (pixels[i] ?? 0) + (pixels[i + 1] ?? 0) + (pixels[i + 2] ?? 0);
    rows.push({
      stage,
      graphics,
      visible: actors.rendered(),
      calls: renderer.info.render.calls,
      ...renderer.info.memory,
      materials: materials.size,
      medianMs: costs.sort((a, b) => a - b)[6],
      meanRgb: brightness / (pixels.length * 0.75),
      image:
        graphics === "high" && stage !== "restore"
          ? canvas.toDataURL("image/jpeg", 0.88)
          : undefined,
    });
  }
  actors.dispose();
  land.dispose();
  lamp.dispose();
  // Three retains one PBR lookup texture until renderer disposal.
  if (
    scene.children.length ||
    renderer.info.memory.geometries ||
    renderer.info.memory.textures !== 1
  )
    throw Error(JSON.stringify(renderer.info.memory));
  renderer.dispose();
  if (scene.children.length || renderer.info.memory.geometries || renderer.info.memory.textures)
    throw Error(JSON.stringify({ children: scene.children.length, ...renderer.info.memory }));
  renderer.forceContextLoss();
  return rows;
}

export async function audio(base: Frame) {
  let contexts = 0;
  const ctx = new AudioContext(),
    capture = ctx.createMediaStreamDestination();
  // Check real disconnects independently of the mixer's bookkeeping.
  const live = new Set<AudioNode>();
  function track<N extends AudioNode>(create: () => N) {
    return () => {
      const node = create();
      const disconnect = node.disconnect.bind(node);
      live.add(node);
      node.disconnect = () => {
        live.delete(node);
        disconnect();
      };
      return node;
    };
  }
  ctx.createBufferSource = track(ctx.createBufferSource.bind(ctx));
  ctx.createGain = track(ctx.createGain.bind(ctx));
  ctx.createStereoPanner = track(ctx.createStereoPanner.bind(ctx));
  const limiter = ctx.createWaveShaper.bind(ctx);
  ctx.createWaveShaper = () => {
    const n = limiter();
    n.connect(capture);
    return n;
  };
  const mixer = new Mixer(() => {
    contexts++;
    return ctx;
  });
  mixer.unlock();
  await ctx.resume();
  const deadline = performance.now() + 15000;
  while (mixer.resources().decoded !== clips.length) {
    if (performance.now() > deadline) throw Error(JSON.stringify(mixer.resources()));
    await frame();
  }
  const permanent = live.size; // master plus five category gains
  const chunks: Blob[] = [];
  const recorder = new MediaRecorder(capture.stream);
  recorder.ondataavailable = (e) => chunks.push(e.data);
  const done = new Promise<void>((resolve) => {
    recorder.onstop = () => resolve();
  });
  recorder.start();
  const start = ctx.currentTime;
  mixer.mix(0, true, false);
  const sequence = ["pistol", "shotgun", "headKill", "double", "sniper", "bossWave"] as const;
  const offsets = [0, 0.38, 0.9, 1.2, 2.55, 3.55];
  for (const [i, name] of sequence.entries()) {
    while (ctx.currentTime - start < (offsets[i] ?? 0)) await frame();
    mixer.play(name, i === 2 || i === 3 || i === 5 ? "interface" : "weapons", undefined, 4);
  }
  while (ctx.currentTime - start < 5.35) await frame();
  recorder.stop();
  await done;
  mixer.stop();
  let voices = 0,
    beds = 0;
  const sessions = [];
  for (let session = 0; session < 4; session++) {
    mixer.unlock();
    const sound = soundtrack(mixer);
    sound.reset(base);
    mixer.mix(0.5, false, false);
    mixer.mix(0.5, true, true);
    const origin = { x: 1, y: 1, z: 1 };
    mixer.listen(origin, 0);
    for (let i = 1; i <= 80; i++) {
      sound.apply(
        {
          ...base,
          tick: base.tick + i,
          run: { ...base.run, ticks: base.run.ticks + i, bossWave: true },
          players: Object.fromEntries(
            Object.entries(base.players).map(([id, p]) => [
              id,
              { ...p, score: { ...p.score, kills: i } },
            ]),
          ),
          eliminations: [{ id: i, owner: "a", streak: i }],
          pickups: [{ owner: "a", type: "ammo", amount: 12 }],
          shots: [
            {
              shooter: "a",
              weapon: "smg",
              origin,
              point: origin,
              hit: { zone: "head", id: 2, damage: 12 },
            },
            { shooter: "b", weapon: "lmg", origin, point: origin },
          ],
        },
        "a",
      );
      mixer.play("warning", "enemies", origin, 5);
      mixer.play("shuffle", "enemies", origin, 1);
      mixer.play("step", "environment", origin);
      mixer.play("frag", "weapons", origin, 5);
      mixer.play("hurt", "interface", undefined, 4);
      mixer.play("multi", "interface", undefined, 5);
      const counts = mixer.counts();
      voices = Math.max(voices, counts.voices);
      beds = Math.max(beds, counts.beds);
    }
    sessions.push({
      transientNodes: live.size - permanent,
      ...mixer.counts(),
      ...mixer.resources(),
    });
    mixer.configure({ ...defaults, muted: true });
    const after = mixer.counts();
    if (live.size !== permanent || after.voices || after.beds) throw Error("Mute leaked nodes");
    mixer.configure(defaults);
    mixer.stop();
  }
  // Verify reserved speech outside the game cache, with the same decoder.
  for (const name of futureSpeech) {
    const res = await fetch(`/audio/${name}.ogg`);
    const buffer = await ctx.decodeAudioData(await res.arrayBuffer());
    if (buffer.duration < 0.5 || !buffer.getChannelData(0).some((v) => Math.abs(v) > 0.1))
      throw Error(name);
  }
  await ctx.close();
  const data = await new Blob(chunks).arrayBuffer();
  let binary = "";
  for (const byte of new Uint8Array(data)) binary += String.fromCharCode(byte);
  return {
    contexts,
    voices,
    beds,
    sessions,
    after: { ...mixer.counts(), transientNodes: live.size - permanent },
    sampleRate: ctx.sampleRate,
    recording: btoa(binary),
  };
}
