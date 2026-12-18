// Cheap cross-checks for recovered exports, captures and reports. No render or build.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { basename } from "node:path";
import { enemies } from "../../src/shared/enemies.ts";

const kind = basename(process.cwd()).slice(6);
const { speed, attack } = enemies[kind];
const report = JSON.parse(readFileSync("validation.json"));
const { results } = JSON.parse(readFileSync("measurements.json"));
const { Run, Idle, Attack, Death } = report.clips;
assert.equal(Run.speed, speed);
assert.equal(Attack.impact_s, Math.round(attack.windup * 24) / 24);
assert.equal(Attack.max_extension_s, Attack.impact_s);
assert.ok(Math.abs(Attack.hand_forward_m - attack.reach) < 0.002);
assert.ok(Math.abs(Attack.hand_lateral_m) < 0.01);
assert.ok(Attack.seconds - Attack.impact_s < attack.cooldown);
assert.ok(Death.settled_error < 0.0001);
for (const [file, size] of Object.entries(report.files)) assert.equal(statSync(file).size, size);
const bytes = readFileSync("elite.glb");
const asset = JSON.parse(bytes.toString("utf8", 20, 20 + bytes.readUInt32LE(12)));
assert.equal(bytes.length, bytes.readUInt32LE(8));
for (const material of asset.materials) {
  assert.equal(material.alphaMode ?? "OPAQUE", "OPAQUE");
  assert.ok(!material.emissiveTexture);
  if (material.name === "Ember") {
    const [red, green, blue] = material.emissiveFactor;
    assert.ok(red === 1 && green < 0.005 && blue < 0.005);
    assert.equal(material.extensions.KHR_materials_emissive_strength.emissiveStrength, 8);
  } else assert.ok(!material.emissiveFactor?.some(Boolean));
}
assert.equal(asset.materials.filter((m) => m.name === "Ember").length, 1);
const parts = asset.meshes[0].primitives;
assert.equal(parts.length, report.materials);
assert.equal(asset.skins[0].joints.length, report.joints);
assert.equal(
  parts.reduce((sum, p) => sum + asset.accessors[p.indices].count, 0),
  3 * report.triangles,
);
assert.equal(asset.animations.length, 7);
for (const animation of asset.animations) {
  const clip = report.clips[animation.name];
  assert.ok(animation.samplers.every((s) => asset.accessors[s.input].min[0] === 0));
  assert.equal(clip.start_s, 0);
  assert.ok(clip.min_z > -0.001 && clip.root_error < 1e-6);
  if (["Idle", "Walk", "Run", "Stunned"].includes(animation.name))
    assert.ok(clip.loop_error < 0.0001);
  if (animation.name !== "Death") assert.ok(clip.stance_error < 0.001 && clip.stance_drift < 0.001);
  const end = Math.max(...animation.samplers.map((s) => asset.accessors[s.input].max[0]));
  assert.ok(Math.abs(report.clips[animation.name].seconds - end) < 1e-5, animation.name);
}
assert.deepEqual(
  results.map((r) => [r.preset, r.count]),
  [
    ["high", 1],
    ["low", 16],
  ],
);
for (const r of results) {
  assert.equal(r.calls, parts.length);
  assert.equal(r.triangles, report.triangles * r.count);
  assert.deepEqual(r.start, r.end);
  assert.equal(r.active.geometries - r.start.geometries, r.calls);
  assert.equal(r.active.textures - r.start.textures, asset.images.length + 1);
  assert.equal(r.callbacks.length, 8);
  assert.equal(r.sync.length, 8);
  const mean = (a) => a.reduce((x, y) => x + y) / a.length;
  console.log(r.preset, "mean submission and synchronized ms", mean(r.callbacks), mean(r.sync));
}

for (const view of [
  "comparison",
  "full",
  "three-quarter",
  "face",
  "front",
  "side",
  "rear",
  "night",
  ...["mouth", "mouthSide", "mouthTurn"].flatMap((v) => [`${v}-Idle`, `${v}-Attack`]),
]) {
  const bytes = readFileSync(`${view}.webp`);
  assert.equal(bytes.toString("ascii", 8, 12), "WEBP");
  assert.equal(bytes.readUInt32LE(4) + 8, bytes.length);
}
assert.equal(readFileSync("instance.png").toString("ascii", 1, 4), "PNG");
const repeats = { Idle: 1, Walk: 3, Run: 4, Attack: 2, Hit: 2, Stunned: 1, Death: 1 };
const seconds = Object.entries(repeats).reduce(
  (sum, [name, n]) => sum + report.clips[name].seconds * n,
  30 / 24,
);
for (const [file, duration, fps] of [
  ["motion.mp4", seconds, 24],
  ["motion.gif", seconds, 12],
  ["bite.mp4", (Math.floor(Idle.seconds * 8) + Math.floor(Attack.seconds * 8) + 2) / 8, 8],
]) {
  const {
    streams: [stream],
  } = JSON.parse(
    execFileSync(
      "ffprobe",
      [
        "-v",
        "error",
        "-select_streams",
        "v:0",
        "-show_entries",
        "stream=duration,nb_frames,width,height",
        "-of",
        "json",
        file,
      ],
      { encoding: "utf8" },
    ),
  );
  assert.equal(Number(stream.nb_frames), Math.round(duration * fps), file);
  assert.ok(Math.abs(Number(stream.duration) - Math.round(duration * fps) / fps) < 0.02, file);
  console.log(file, stream.width, stream.height, stream.nb_frames, "frames");
}
console.log(
  "Validated exported clip timing, server references, draw counts, disposal and media lengths.",
);
