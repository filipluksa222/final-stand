import * as T from "three";
import { landscape } from "../src/client/rendering/arena.ts";
import {
  type Action,
  actions,
  elites,
  ordinary,
  type Variant,
} from "../src/client/rendering/enemyAssets.ts";
import { crowd } from "../src/client/rendering/enemyCrowd.ts";
import { flashlight } from "../src/client/rendering/flashlight.ts";
import { type Graphics, quality, resolution } from "../src/client/rendering/quality.ts";
import { walkers } from "../src/client/rendering/walkers.ts";
import { preferences } from "../src/client/ui/settings.ts";
import type { Frame } from "../src/shared/protocol.ts";

export async function studio(
  graphics: Graphics = "high",
  keys: Variant[] = [...ordinary, ...elites],
  width = 1152,
) {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(65, 16 / 9, 0.04, 100);
  const renderer = new T.WebGLRenderer({
    antialias: graphics === "high",
    stencil: true,
    preserveDrawingBuffer: true,
  });
  renderer.setSize(width, (width * 9) / 16);
  renderer.setPixelRatio(resolution(graphics, 1));
  renderer.shadowMap.enabled = !!quality[graphics].shadow;
  const land = landscape(scene, graphics),
    lamp = flashlight(scene);
  const start = performance.now();
  const models = crowd(scene, renderer, keys);
  await models.ready;
  const load = performance.now() - start;
  if (models.assets.failed.size) throw Error([...models.assets.failed].join(","));
  const gl = renderer.getContext();
  const canvas = renderer.domElement;
  document.body.append(canvas);
  const pixel = new Uint8Array(4);
  const shadows = new T.InstancedMesh(
    new T.CircleGeometry(1, 10).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      color: 0x101425,
      transparent: true,
      opacity: 0.37,
      depthWrite: false,
    }),
    132,
  );
  shadows.frustumCulled = false;
  scene.add(shadows);
  const matrix = new T.Matrix4(),
    frustum = new T.Frustum(),
    bounds = new T.Sphere(new T.Vector3(), 3);
  function draw(
    ids: Variant[],
    action: Action,
    seconds: number,
    night = false,
    distance = ids.length > 4 ? 5.7 : 3.3,
    beam = false,
    outline = false,
  ) {
    camera.position.set(0, 1.32, 9 + distance);
    camera.lookAt(0, 1, 9);
    land.update((night ? 590 : 75) * 30);
    lamp.set(beam);
    lamp.aim(camera, camera.position, 0);
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(
      matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    shadows.count = 0;
    models.begin();
    for (const [i, id] of ids.entries()) {
      const x = (i - (ids.length - 1) / 2) * 1.44;
      bounds.center.set(x, 1, 9);
      if (!frustum.intersectsSphere(bounds)) continue;
      const radius = id.endsWith("brute") ? 0.62 : 0.42;
      shadows.setMatrixAt(
        shadows.count++,
        matrix.makeScale(radius, 1, radius).setPosition(x, 0.032, 9),
      );
      const model = models.assets.get(id);
      if (!model) throw Error(id);
      model.add(x, 9, Math.PI, action, seconds, 0, outline && !i);
    }
    shadows.instanceMatrix.needsUpdate = true;
    models.end();
    renderer.render(scene, camera);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    if (gl.getError() || gl.isContextLost()) throw Error("WebGL error");
    return {
      ...renderer.info.memory,
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
    };
  }
  return {
    draw,
    actions,
    load,
    ordinary,
    elites,
    keys,
    models,
    inventory() {
      const inventory = [];
      for (const key of keys) {
        const model = models.assets.get(key);
        if (!model) throw Error(key);
        let geometry = 0,
          instances = 0;
        const attributes = new Set<T.BufferAttribute>();
        const extents = [];
        for (const [clip, seconds] of [
          ["Idle", 0],
          [
            "Attack",
            key.endsWith("walker")
              ? 0.57
              : key.endsWith("runner")
                ? 7 / 24
                : key.endsWith("brute")
                  ? 0.75
                  : 0.5,
          ],
        ] as const) {
          models.begin();
          model.add(0, 0, Math.PI, clip, seconds);
          models.end();
          const box = new T.Box3(),
            point = new T.Vector3(),
            posed = new T.Vector3();
          for (const mesh of scene.children) {
            if (
              !(mesh instanceof T.InstancedMesh) ||
              !mesh.visible ||
              !mesh.geometry.hasAttribute("poseFlash")
            )
              continue;
            const a = mesh.geometry.attributes;
            for (const att of [...Object.values(a), mesh.geometry.index, mesh.instanceMatrix])
              if (att instanceof T.BufferAttribute) attributes.add(att);
            const data = model.palette.image.data as unknown as Float32Array;
            const row = a.poseFlash.getX(0),
              stride = model.palette.image.width * 4;
            mesh.getMatrixAt(0, matrix);
            for (let i = 0; i < a.position.count; i++) {
              point.fromBufferAttribute(a.position, i);
              posed.set(0, 0, 0);
              for (let j = 0; j < 4; j++) {
                const w = a.skinWeight.getComponent(i, j);
                if (!w) continue;
                const start = a.skinIndex.getComponent(i, j) * 12;
                for (let r = 0; r < 3; r++) {
                  let value = 0;
                  for (let k = 0; k < 4; k++) {
                    const p = Math.floor(row) * stride + start + r * 4 + k;
                    const x = data[p] ?? 0;
                    value +=
                      (k === 3 ? 1 : point.getComponent(k)) *
                      (x + ((data[p + stride] ?? x) - x) * (row % 1));
                  }
                  posed.setComponent(r, posed.getComponent(r) + w * value);
                }
              }
              box.expandByPoint(posed.applyMatrix4(matrix));
            }
          }
          extents.push({ clip, top: box.max.y, ground: box.min.y, forward: box.max.z });
        }
        for (const a of attributes) {
          if (a instanceof T.InstancedBufferAttribute) instances += a.array.byteLength;
          else geometry += a.array.byteLength;
        }
        inventory.push({
          key,
          geometry,
          instances,
          palette: model.palette.image.data?.byteLength,
          extents,
        });
      }
      return inventory;
    },
    scene,
    renderer,
    canvas,
    dispose() {
      shadows.removeFromParent();
      shadows.geometry.dispose();
      shadows.material.dispose();
      shadows.dispose();
      models.dispose();
      land.dispose();
      lamp.dispose();
      const end = { children: scene.children.length, ...renderer.info.memory };
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
      return end;
    },
  };
}

// Run with the same renderer, lights, fixed grid, camera, update sequence and readback
// on both revisions. Only walkers.ts and its outline helper change in the Vite harness.
export async function measure(graphics: Graphics, base: Frame, baseline: boolean) {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(65, 16 / 9, 0.04, 100);
  camera.position.set(0, 7, 23);
  camera.lookAt(0, 1, 7);
  const renderer = new T.WebGLRenderer({ antialias: graphics === "high", stencil: true });
  renderer.setSize(640, 360);
  renderer.setPixelRatio(resolution(graphics, 1));
  renderer.shadowMap.enabled = !!quality[graphics].shadow;
  const gl = renderer.getContext();
  const pixel = new Uint8Array(4);
  const land = landscape(scene, graphics);
  land.update(75 * 30);
  const lamp = flashlight(scene);
  const measurements = [];
  const start = performance.now();
  const actors = walkers(
    scene,
    document.createElement("div"),
    { ...preferences(), graphics },
    renderer,
  );
  await actors.loaded;
  const load = performance.now() - start;
  if (!baseline && actors.diagnostics().loaded.length !== 4) throw Error("Missing models");
  const cases =
    graphics === "high"
      ? [80, 120]
      : graphics === "medium"
        ? [40]
        : ([1, 16, 40, 80, 120, "boss", "hits"] as const);
  let tick = 0;
  for (const scenario of cases) {
    const count = typeof scenario === "number" ? scenario : scenario === "boss" ? 17 : 28;
    base.run.pending = 1;
    base.enemies = Array.from({ length: count }, (_, i) => [
      i + 1,
      scenario === "boss" && !i ? "boss" : (ordinary[i % 4] ?? "walker"),
      count === 1 ? 0 : ((i % 12) - 5.5) * 150,
      1290 - Math.floor(i / 12) * 67,
      3142,
      70,
      "chase",
    ]);
    base.tick = ++tick;
    actors.apply(base, true);
    const samples: number[][] = [];
    for (let step = -3; step < 12; step++) {
      if (scenario === "hits" && step === 0) {
        base.enemies.length = 16;
        for (const e of base.enemies) e[5] -= 20;
      }
      for (const e of base.enemies) e[3] += 3;
      base.tick = ++tick;
      actors.apply(base, false);
      const t = performance.now();
      actors.draw(camera, 1 / 30);
      const u = performance.now();
      renderer.render(scene, camera);
      const v = performance.now();
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      const end = performance.now();
      if (gl.getError() || gl.isContextLost()) throw Error("WebGL error");
      if (step >= 0) samples.push([u - t, v - t, end - t]);
    }
    const summary = [0, 1, 2].map((k) => {
      const sorted = samples.map((s) => s[k] ?? 0).sort((a, b) => a - b);
      return [sorted.reduce((a, b) => a + b) / 12, sorted[5], sorted[10]].map((n) =>
        Number(n?.toFixed(3)),
      );
    });
    const { calls, triangles } = renderer.info.render;
    if (actors.rendered() !== count) throw Error(`Submitted ${actors.rendered()}/${count}`);
    measurements.push({
      scenario,
      submitted: actors.rendered(),
      calls,
      triangles,
      ...renderer.info.memory,
      summary,
    });
  }
  const device = gl.getExtension("WEBGL_debug_renderer_info");
  const info = device ? gl.getParameter(device.UNMASKED_RENDERER_WEBGL) : "unknown";
  const size = [gl.drawingBufferWidth, gl.drawingBufferHeight];
  actors.dispose();
  land.dispose();
  lamp.dispose();
  const end = { children: scene.children.length, ...renderer.info.memory };
  if (end.children || end.geometries || end.textures !== (baseline ? 0 : 1))
    throw Error(JSON.stringify(end));
  renderer.dispose();
  renderer.forceContextLoss();
  return { baseline, graphics, size, info, load, measurements, end };
}
