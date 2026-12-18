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
    models.begin();
    for (const [i, id] of ids.entries()) {
      const x = (i - (ids.length - 1) / 2) * 1.44;
      const model = models.assets.get(id);
      if (!model) throw Error(id);
      model.add(x, 9, Math.PI, action, seconds, 0, outline && !i);
    }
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
    scene,
    renderer,
    canvas,
    dispose() {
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
