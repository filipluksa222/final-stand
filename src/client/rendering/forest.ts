import * as T from "three";
import { type FpsLimit, FramePacer } from "../game/pacing.ts";
import { batch } from "./batch.ts";
import { type Graphics, quality, resolution } from "./quality.ts";

function texture(width: number, height: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  paint(ctx);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

export function forest(
  container: HTMLElement,
  unavailable: () => void,
  settings: { graphics: Graphics; fpsLimit: FpsLimit },
) {
  const mode = settings.graphics;
  const renderer = new T.WebGLRenderer({ antialias: mode !== "low" });
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(48, 1, 0.1, 100);
  camera.position.set(0, 3.3, 15);
  camera.lookAt(0, 2.45, 0);
  renderer.shadowMap.enabled = !!quality[mode].shadow;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  scene.fog = new T.FogExp2(0x487b90, 0.036);
  let seed = 301;
  function random() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  const sky = texture(mode === "high" ? 2048 : 1024, mode === "high" ? 1152 : 576, (c) => {
    if (mode !== "high") c.scale(0.5, 0.5);
    const gradient = c.createLinearGradient(0, 0, 0, 600);
    gradient.addColorStop(0, "#08182e");
    gradient.addColorStop(0.55, "#255170");
    gradient.addColorStop(1, "#e3ac87");
    c.fillStyle = gradient;
    c.fillRect(0, 0, 2048, 1152);
    for (let i = 0; i < 650; i++) {
      c.fillStyle = `rgba(234,252,255,${random()})`;
      c.fillRect(random() * 2048, random() * 470, 2, 2);
    }
    const halo = c.createRadialGradient(1160, 188, 42, 1160, 188, 310);
    halo.addColorStop(0, "#ccffffac");
    halo.addColorStop(0.24, "#89e9ff47");
    halo.addColorStop(1, "#84dbff00");
    c.fillStyle = halo;
    c.fillRect(0, 0, 2048, 600);
    c.fillStyle = "#effffb";
    c.beginPath();
    c.arc(1160, 188, 62, 0, 2 * Math.PI);
    c.fill();
    for (let layer = 0; layer < 3; layer++) {
      c.fillStyle = ["#48667d", "#32546b", "#234659"][layer] ?? "";
      c.beginPath();
      c.moveTo(0, 700);
      for (let x = 0; x <= 2100; x += 30)
        c.lineTo(x, 324 + layer * 66 + Math.sin(x * 0.012 + layer) * 52 + random() * 44);
      c.lineTo(2100, 700);
      c.fill();
    }
  });
  scene.background = sky;
  const ambient = new T.HemisphereLight(0xb9e8ff, 0x697497, 1.05);
  const moon = new T.DirectionalLight(0xadcfff, 2.15);
  moon.position.set(-6, 12, -8);
  moon.castShadow = true;
  moon.shadow.mapSize.set(quality[mode].shadow, quality[mode].shadow);
  Object.assign(moon.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14 });
  moon.shadow.normalBias = 0.035;
  scene.add(ambient, moon);
  const { shape, cube, pine, rock, bake } = batch();
  shape(cube, 0x263e40, 0, -0.16, 0, 110, 0.3, 110);
  function tree(x: number, z: number, h: number) {
    shape(cube, 0x29232a, x, h * 0.34, z, h * 0.045, h * 0.7, h * 0.045);
    for (let i = 0; i < 4; i++) {
      const r = h * (0.22 - i * 0.034);
      shape(
        pine,
        [0x0b282b, 0x103538, 0x174342, 0x215450][i] ?? 0,
        x,
        h * (0.35 + 0.16 * i),
        z,
        r,
        h * 0.4,
        r,
        random() * 4,
      );
    }
  }
  for (let i = 0; i < 145; i++) tree(random() * 80 - 40, -10 - random() * 33, 3 + random() * 7);
  for (let i = 0; i < 50; i++)
    tree((i % 2 ? 1 : -1) * (9 + random() * 14), random() * 18 - 10, 5 + random() * 10);
  tree(-2, -4, 9);
  tree(8.7, -3, 10);
  tree(9, 4, 10);
  tree(-3.9, 6, 10);
  tree(-4.2, 9, 9);
  // Local cabin coordinates, with the porch facing the clearing.
  const yaw = -0.32;
  function cabin(
    tint: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    tilt = 0,
  ) {
    shape(
      cube,
      tint,
      4.35 + x * Math.cos(yaw) + z * Math.sin(yaw),
      y,
      -1 + z * Math.cos(yaw) - x * Math.sin(yaw),
      w,
      h,
      d,
      yaw,
      tilt,
    );
  }
  for (let i = 0; i < 14; i++)
    cabin(i % 2 ? 0x80472e : 0x643523, 0, 0.12 + i * 0.225, 0, 6, 0.22, 4.6);
  for (let i = 0; i < 9; i++) cabin(0x713823, 0, 3.2 + i * 0.2, 0, 6 - i * 0.65, 0.195, 4.6);
  for (const side of [-1, 1]) {
    cabin(0x22303a, side * 1.72, 3.93, 0, 4.2, 0.26, 5.7, -side * 0.54);
    cabin(0x59311b, side * 1.72, 3.89, 2.88, 4.26, 0.23, 0.18, -side * 0.54);
    for (const z of [-2.3, 2.3, 3.4]) cabin(0x452a20, side * 2.94, 1.55, z, 0.2, 3.1, 0.2);
  }
  cabin(0x41343a, 1.95, 4.2, -1, 0.74, 2.7, 0.74);
  cabin(0x262533, 1.95, 5.6, -1, 0.9, 0.22, 0.9);
  cabin(0x513220, 0, 0.21, 2.97, 6.6, 0.42, 1.58);
  cabin(0x664127, 0, 0.1, 4, 2.1, 0.21, 0.55);
  cabin(0x282731, 0, 2.96, 3, 6.85, 0.2, 1.9);
  cabin(0x311a12, 0, 1.5, 2.34, 1.25, 2.23, 0.12);
  for (let i = -2; i <= 2; i++) cabin(0x673a22, i * 0.21, 1.45, 2.43, 0.2, 2, 0.08);
  // Stacked stone chimney, standing seams and split porch rails.
  for (let i = 0; i < 6; i++) cabin(0x302a31, 1.95, 4.52 + i * 0.17, -1, 0.78, 0.025, 0.78);
  for (const s of [-1, 1]) {
    for (let i = -3; i <= 3; i++)
      cabin(0x364b54, s * 1.72, 4.1, i * 0.81, 4.2, 0.065, 0.055, -s * 0.54);
    for (let i = 0; i < 6; i++) cabin(0x452a20, s * (1.15 + i * 0.35), 0.81, 3.54, 0.08, 0.8, 0.08);
    cabin(0x805034, s * 2.04, 1.21, 3.54, 1.95, 0.11, 0.16);
    cabin(0x483027, s * 1.8, 1.08, 2.4, 1.42, 0.1, 0.24);
  }
  const glow = texture(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "#fff");
    g.addColorStop(0.28, "#ffffff55");
    g.addColorStop(1, "#ffffff00");
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
  const paneGeometry = new T.BoxGeometry();
  const gold = new T.MeshBasicMaterial({ color: 0xffd77e, fog: false });
  const haze = new T.SpriteMaterial({
    map: glow,
    color: 0xff7711,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
  });
  function windowLight(x: number, y: number, z: number, size: number) {
    const pane = new T.Mesh(paneGeometry, gold);
    pane.scale.set(size, size, 0.08);
    pane.rotation.y = yaw;
    pane.position.set(
      4.35 + x * Math.cos(yaw) + z * Math.sin(yaw),
      y,
      -1 + z * Math.cos(yaw) - x * Math.sin(yaw),
    );
    const sprite = new T.Sprite(haze);
    sprite.position.copy(pane.position);
    sprite.position.z += 0.34;
    sprite.scale.setScalar(size * 3.2);
    scene.add(pane, sprite);
    for (const offset of [-0.5, 0, 0.5]) {
      cabin(0x462419, x + offset * size, y, z + 0.065, 0.07, size + 0.1, 0.08);
      cabin(0x462419, x, y + offset * size, z + 0.065, size + 0.1, 0.07, 0.08);
    }
  }
  windowLight(-1.8, 1.7, 2.36, 1.15);
  windowLight(1.8, 1.7, 2.36, 1.15);
  windowLight(0, 3.82, 2.36, 0.74);
  windowLight(0, 2.49, 2.55, 0.32);
  const lamp = new T.PointLight(0xff822b, 42, 8, 1.7);
  lamp.position.set(3.35, 2.12, 2.35);
  scene.add(lamp);
  for (let i = 0; i < 610; i++) {
    const z = random() * 15 - 4;
    const x = random() * 23 - 10;
    const trail = Math.abs(x - (4.2 - 0.29 * z + Math.sin(z * 0.91) * 0.85));
    if (trail < 1.2 && z > 2) {
      shape(rock, 0x81624e, x, 0, z, 0.72, 0.034, 0.54, random() * 3);
    } else if (i % 5 === 0) {
      const r = random() * 0.68 + 0.1;
      shape(rock, 0x39464d, x, 0, z, r, r * 0.75, r * 0.8, random() * 4);
    } else {
      for (let j = 0; j < 3; j++)
        shape(
          pine,
          j === 0 ? 0x486541 : 0x294936,
          x + 0.1 * j,
          0.09,
          z,
          0.056,
          0.16 + random() * 0.4,
          0.06,
          0,
          0.48 - j * 0.48,
        );
    }
  }
  const terrain = bake();
  scene.add(terrain);
  const motes = new T.Points(
    new T.BufferGeometry().setAttribute(
      "position",
      new T.Float32BufferAttribute(
        Array.from(
          { length: 270 },
          (_, i) => random() * (i % 3 === 0 ? 22 : i % 3 === 1 ? 4 : 13) - (i % 3 === 0 ? 10 : 1),
        ),
        3,
      ),
    ),
    new T.PointsMaterial({
      map: glow,
      size: 0.12,
      transparent: true,
      color: 0xffbb55,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
  if (quality[mode].halos) scene.add(motes);
  const canvas = renderer.domElement;
  function resize() {
    const aspect = innerWidth / innerHeight;
    camera.aspect = aspect;
    camera.fov = T.MathUtils.radToDeg(2 * Math.atan(Math.max(0.43, 0.7 / aspect)));
    camera.updateProjectionMatrix();
    sky.repeat.set(Math.min(1, (aspect * 9) / 16), Math.min(1, 16 / 9 / aspect));
    sky.offset.set((1 - sky.repeat.x) / 2, (1 - sky.repeat.y) / 2);
    renderer.setPixelRatio(resolution(mode, devicePixelRatio));
    renderer.setSize(innerWidth, innerHeight);
    renderer.render(scene, camera);
  }
  function dispose() {
    window.removeEventListener("resize", resize);
    canvas.removeEventListener("webglcontextlost", lost);
    renderer.setAnimationLoop(null);
    for (const resource of [
      terrain.geometry,
      terrain.material,
      motes.geometry,
      motes.material,
      sky,
      glow,
      paneGeometry,
      gold,
      haze,
      moon.shadow,
      renderer,
    ])
      resource.dispose();
    renderer.forceContextLoss();
    canvas.remove();
  }
  function lost() {
    dispose();
    unavailable();
  }
  try {
    resize();
    container.append(canvas);
    canvas.addEventListener("webglcontextlost", lost);
    window.addEventListener("resize", resize);
    if (quality[mode].halos && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const pacer = new FramePacer();
      renderer.setAnimationLoop((time) => {
        if (!pacer.update(time, settings.fpsLimit)) return;
        motes.position.y = 0.35 * Math.sin(time * 0.0007);
        motes.position.x = 0.5 * Math.sin(time * 0.0004);
        renderer.render(scene, camera);
      });
    }
    return dispose;
  } catch (error) {
    dispose();
    throw error;
  }
}
