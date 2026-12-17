// Cheap cross-checks for recovered exports, captures and reports. No render or build.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { balance } from "../../src/server/waves.ts";
import { config } from "../../src/shared/config.ts";
import { enemies, toxicZone } from "../../src/shared/enemies.ts";

process.chdir(fileURLToPath(new URL(".", import.meta.url)));
const report = JSON.parse(readFileSync("validation.json", "utf8"));
const { results } = JSON.parse(readFileSync("measurements.json", "utf8"));
const { Walk, Run, Attack, Idle } = report.clips;
const { speed, attack } = enemies.toxic;
assert.equal(enemies.toxic.health, 125);
assert.equal(enemies.toxic.radius, 0.34);
assert.deepEqual(attack, { damage: 20, reach: 1.2, windup: 0.5, cooldown: 1.2 });
assert.deepEqual(toxicZone, { radius: 2.4, seconds: 6, interval: 1, damage: 8, limit: 12 });
assert.equal(balance.speedStep, 0.025);
assert.equal(balance.maxSpeedFactor, 1.35);
assert.equal(balance.introduction.toxic, 7);
for (const gait of [Walk, Run]) {
  assert.equal(gait.speed, speed);
  assert.equal(gait.stride, speed * gait.seconds);
}
assert.equal(Attack.impact_s, attack.windup);
assert.equal(Attack.max_extension_s, attack.windup);
assert.ok(Math.abs(Attack.hand_forward_m - attack.reach) < 0.002);
assert.ok(Math.abs(Attack.hand_lateral_m) < 0.01);
assert.ok(Attack.seconds - attack.windup <= attack.cooldown);
const ticks = (time) => Math.ceil(time * config.targetHz);
assert.equal(ticks(attack.windup), 15);
assert.equal(ticks(attack.cooldown), 36);
console.log("Windup and cooldown in server ticks", ticks(attack.windup), ticks(attack.cooldown));
for (const [file, size] of Object.entries(report.files)) assert.equal(statSync(file).size, size);
const bytes = readFileSync("toxic.glb");
const asset = JSON.parse(bytes.toString("utf8", 20, 20 + bytes.readUInt32LE(12)));
assert.equal(bytes.length, bytes.readUInt32LE(8));
for (const material of asset.materials) {
  assert.equal(material.alphaMode ?? "OPAQUE", "OPAQUE");
  assert.ok(!material.emissiveTexture && !material.emissiveFactor?.some(Boolean));
}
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
for (const [file, w, h] of [
  ...["full", "front", "side", "rear"].map((view) => [view, 1080, 1350]),
  ...["face", "mouth-Idle", "mouthTurn-Idle", "mouth-Attack", "mouthTurn-Attack"].map((view) => [
    view,
    1040,
    1040,
  ]),
  ["instance", 960, 540],
  ["comparison", 2920, 1190],
  ["night", 1600, 900],
]) {
  const png = readFileSync(`${file}.png`);
  assert.equal(png.toString("ascii", 1, 4), "PNG");
  assert.equal(png.readUInt32BE(16), w, file);
  assert.equal(png.readUInt32BE(20), h, file);
}
const repeats = { Idle: 1, Walk: 4, Run: 5, Attack: 2, Hit: 2, Stunned: 1, Death: 1 };
const seconds = Object.entries(repeats).reduce(
  (sum, [name, n]) => sum + report.clips[name].seconds * n,
  30 / 24,
);
for (const [file, duration, fps] of [
  ["motion.mp4", seconds, 24],
  ["motion.gif", seconds, 12],
  ["bite.mp4", Idle.seconds + Attack.seconds, 12],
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
  assert.ok(Math.abs(Number(stream.duration) - duration) < 0.02, file);
  console.log(file, stream.width, stream.height, stream.nb_frames, "frames");
}
console.log(
  "Validated exported clip timing, server references, draw counts, disposal and media lengths.",
);
