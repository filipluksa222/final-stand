import { baseline } from "virtual:walker";
import * as T from "three";
import { resolution } from "../../src/client/rendering/quality.ts";
import { crowd } from "./crowd.js";

function graphics(preset) {
  const renderer = new T.WebGLRenderer({ stencil: true, antialias: preset === "high" });
  renderer.setPixelRatio(resolution(preset, 1));
  renderer.setSize(960, 540);
  renderer.debug.onShaderError = (gl, program, vs, fs) => {
    throw Error(gl.getProgramInfoLog(program) + gl.getShaderInfoLog(vs) + gl.getShaderInfoLog(fs));
  };
  const scene = new T.Scene();
  scene.background = new T.Color(0x27323c);
  scene.add(new T.HemisphereLight(0xfff8ef, 0x9398a6, 1.35));
  const light = new T.DirectionalLight(0xffe6d1, 2.4);
  light.position.set(-3, 4, 3);
  scene.add(light);
  const camera = new T.PerspectiveCamera(65, 16 / 9, 0.04, 100);
  camera.position.set(0, 4, 8);
  camera.lookAt(0, 1, -5);
  return { renderer, scene, camera };
}

function inventory(scene, palette) {
  const meshes = [],
    buffers = new Set(),
    textures = new Set(),
    materials = new Set();
  if (palette) textures.add(palette);
  scene.traverse((o) => {
    if (!o.isMesh) return;
    meshes.push(o);
    materials.add(o.material);
    for (const attr of [
      ...Object.values(o.geometry.attributes),
      o.geometry.index,
      o.instanceMatrix,
    ])
      if (attr) buffers.add(attr.array.buffer);
    for (const prop of Object.values(o.material)) if (prop?.isTexture) textures.add(prop);
  });
  const bytes = [...buffers].reduce((n, b) => n + b.byteLength, 0);
  let textureBytes = 0;
  for (const t of textures) {
    let { width: w, height: h } = t.image;
    for (;;) {
      textureBytes += w * h * (t.type === T.FloatType ? 16 : 4);
      if (!t.generateMipmaps || (w === 1 && h === 1)) break;
      w = Math.max(w >> 1, 1);
      h = Math.max(h >> 1, 1);
    }
  }
  return {
    bytes,
    textureBytes,
    release() {
      for (const mesh of meshes) {
        scene.remove(mesh);
        mesh.dispose();
        mesh.geometry.dispose();
      }
      for (const m of materials) m.dispose();
      for (const t of textures)
        if (t !== palette) {
          t.dispose();
          t.image.close?.();
        }
    },
  };
}

window.measure = async (preset, variant, count, samples) => {
  const { renderer, scene, camera } = graphics(preset);
  const gl = renderer.getContext();
  const device = gl.getParameter(
    gl.getExtension("WEBGL_debug_renderer_info").UNMASKED_RENDERER_WEBGL,
  );
  // Three r187 lazily retains a renderer-owned DFG lookup for PBR materials.
  // Initialize it in every case so teardown compares like with like.
  const warm = new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial());
  scene.add(warm);
  renderer.render(scene, camera);
  scene.remove(warm);
  warm.geometry.dispose();
  warm.material.dispose();
  const actors = Array.from({ length: count }, (_, i) => ({
    x: count === 1 ? 0 : ((i % 12) - 5.5) * 1.25,
    z: -Math.floor(i / 12) * 1.55,
    type: "walker",
    behavior: "chase",
    yaw: Math.PI,
  }));
  const model =
    variant === "baseline" ? baseline(scene, actors) : await crowd(variant, actors, scene);
  const inv = inventory(scene, model.palette);
  const pixel = new Uint8Array(4);
  const callbacks = [],
    sync = [];
  const start = { ...renderer.info.memory };
  for (let i = 0; i < samples + 8; i++) {
    const t = performance.now();
    model.update(i / 60);
    renderer.render(scene, camera);
    const submitted = performance.now();
    // Bound queue depth equally. The blocking read is outside callback timing.
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    if (i >= 8) {
      callbacks.push(submitted - t);
      sync.push(performance.now() - t);
    }
  }
  if (gl.getError() !== gl.NO_ERROR || gl.isContextLost()) throw Error("WebGL error");
  const { calls, triangles } = renderer.info.render;
  const expected = { ordinary: 5072, elite: 5892 };
  if (expected[variant] && triangles !== expected[variant] * count)
    throw Error("Triangle mismatch");
  const active = { ...renderer.info.memory };
  const image = count === 1 && preset === "high" ? renderer.domElement.toDataURL() : null;
  inv.release();
  model.dispose();
  renderer.render(scene, camera);
  const end = { ...renderer.info.memory };
  const size = [gl.drawingBufferWidth, gl.drawingBufferHeight];
  const aa = gl.getContextAttributes().antialias;
  renderer.dispose();
  renderer.forceContextLoss();
  return {
    device,
    preset,
    variant,
    count,
    size,
    aa,
    calls,
    triangles,
    bytes: inv.bytes,
    textureBytes: inv.textureBytes,
    start,
    active,
    end,
    callbacks,
    sync,
    image,
  };
};
