import * as T from "three";
import { crowd } from "../walker-motion/crowd.js";
import { graphics, inventory } from "../walker-motion/lab.js";

window.mixed = async () => {
  const { renderer, scene, camera } = graphics("low");
  const gl = renderer.getContext();
  const device = gl.getParameter(
    gl.getExtension("WEBGL_debug_renderer_info").UNMASKED_RENDERER_WEBGL,
  );
  const warm = new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial());
  scene.add(warm);
  renderer.render(scene, camera);
  scene.remove(warm);
  warm.geometry.dispose();
  warm.material.dispose();
  const start = { ...renderer.info.memory };
  const variants = ["walker-motion", "elite-runner", "elite-brute", "elite-toxic"];
  const models = [];
  for (const [j, key] of variants.entries()) {
    const actors = Array.from({ length: 4 }, (_, i) => ({
      x: (j - 1.5) * 2,
      z: 1 - i * 2,
      yaw: Math.PI - 0.2,
    }));
    models.push(await crowd(`../${key}/elite`, actors, scene));
  }
  const inv = inventory(scene, models[0].palette);
  const clips = ["Idle", "Walk", "Run", "Attack", "Hit", "Stunned", "Death"];
  const frames = [];
  let image;
  for (const clip of clips) {
    for (const model of models) model.update(0.31, clip);
    renderer.render(scene, camera);
    const { calls, triangles } = renderer.info.render;
    const pixel = new Uint8Array(4);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    if (gl.getError() !== gl.NO_ERROR || gl.isContextLost()) throw Error("Mixed WebGL failure");
    frames.push({ clip, calls, triangles });
    if (clip === "Walk") image = renderer.domElement.toDataURL().split(",")[1];
  }
  const active = { ...renderer.info.memory };
  inv.release();
  for (const model of models) model.dispose();
  renderer.render(scene, camera);
  const end = { ...renderer.info.memory };
  if (gl.getError() !== gl.NO_ERROR || gl.isContextLost()) throw Error("Mixed cleanup failure");
  renderer.dispose();
  renderer.forceContextLoss();
  return { device, variants, perVariant: 4, preset: "low", frames, start, active, end, image };
};
