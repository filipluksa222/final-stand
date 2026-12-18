import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import "@fontsource/barlow-condensed/600.css";
import "@fontsource/barlow-condensed/800.css";

import { glow } from "../elite-tools/glow.js";

const video = location.search === "?reel";
const renderer = new T.WebGLRenderer({ antialias: !video });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
const canvas = document.createElement("canvas");
const ctx = canvas.getContext("2d");
const scene = new T.Scene();
scene.background = new T.Color(0x151e26);
scene.fog = new T.Fog(0x151e26, 6.7, 11);
const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 30);
scene.add(new T.HemisphereLight(0xfff2e6, 0xb3bfd3, 2.55));
function light(color, power, x, y, z, shadow = false) {
  const l = new T.DirectionalLight(color, power);
  l.position.set(x, y, z);
  l.castShadow = shadow;
  l.shadow.mapSize.set(video ? 1024 : 2048, video ? 1024 : 2048);
  Object.assign(l.shadow.camera, { left: -6.6, right: 6.6, top: 6.6, bottom: -6.6 });
  l.shadow.normalBias = 0.004;
  l.shadow.bias = -0.0002;
  scene.add(l);
}
light(0xffdfc5, 4.4, -3, 4, 4, true);
light(0xaddfff, 7, 3, 3, -4);
light(0xb3d9ff, 1.3, 4, 1, 2);
light(0xff9f73, 2, -3, 1, -4);
const floor = new T.Mesh(
  new T.PlaneGeometry(60, 60),
  new T.MeshStandardMaterial({ color: 0x303944, roughness: 1 }),
);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);
async function actor(url) {
  const asset = await new GLTFLoader().loadAsync(url);
  asset.scene.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.frustumCulled = false;
    }
  });
  const wrapper = new T.Group();
  wrapper.add(asset.scene);
  scene.add(wrapper);
  const mixer = new T.AnimationMixer(asset.scene);
  const actions = Object.fromEntries(
    asset.animations.map((clip) => [clip.name, mixer.clipAction(clip)]),
  );
  return (clip, frame, x, angle, z = 0) => {
    wrapper.visible = !!clip;
    if (!clip) return;
    mixer.stopAllAction();
    const a = actions[clip];
    a.reset().setLoop(T.LoopOnce, 1).play();
    a.clampWhenFinished = true;
    const duration = a.getClip().duration;
    const loop = ["Idle", "Walk", "Run", "Stunned"].includes(clip);
    mixer.setTime(loop ? (frame / 24) % duration : Math.min(frame / 24, duration));
    wrapper.rotation.y = angle;
    wrapper.position.set(x, 0, z);
    wrapper.updateMatrixWorld(true);
    return asset.scene.getObjectByName("Head").getWorldPosition(new T.Vector3());
  };
}
const species = ["Walker", "Runner", "Brute", "Toxic"];
const models = [];
for (const [i, name] of species.entries()) {
  const key = name.toLowerCase();
  for (const elite of [false, true]) {
    if (video && !elite) continue;
    const path =
      i === 0
        ? `walker-motion/${elite ? "elite" : "ordinary"}`
        : elite
          ? `elite-${key}/elite`
          : `${key}/${key}`;
    models.push({ elite, name, pose: await actor(`../${path}.glb`) });
  }
}
await Promise.all([600, 800].map((w) => document.fonts.load(`${w} 24px "Barlow Condensed"`)));
const lights = scene.children.filter((o) => o.isLight).map((lamp) => [lamp, lamp.intensity]);
// Side-by-side inspection at the same light levels as the night lineup.
function portraits() {
  const size = 560;
  renderer.setSize(size, size);
  canvas.width = 4 * size;
  canvas.height = size;
  lights.forEach(([l, p], i) => {
    l.intensity = p * (i === 2 ? 0.51 : 0.19);
  });
  const elites = models.filter((m) => m.elite);
  elites.forEach((m, i) => {
    for (const model of models) model.pose(null);
    const head = m.pose("Idle", 0, 0, 0.22);
    const r = [0.195, 0.19, 0.246, 0.21][i];
    Object.assign(camera, { left: -r, right: r, top: r, bottom: -r });
    camera.updateProjectionMatrix();
    camera.position.set(head.x + 0.02, head.y + 0.105, 6);
    camera.lookAt(head.x + 0.02, head.y + 0.061, 0);
    renderer.render(scene, camera);
    ctx.drawImage(renderer.domElement, i * size, 0);
  });
  glow(ctx, 6);
  elites.forEach((m, i) => {
    ctx.fillStyle = "#ff996d";
    ctx.font = '600 25px "Barlow Condensed"';
    ctx.fillText(`ELITE  /  ${m.name.toUpperCase()}`, size * i + 24, size - 25);
  });
  return canvas.toDataURL("image/webp", 0.96).split(",")[1];
}
window.lineup = (view, clip = "Idle", frame = 0) => {
  if (view === "eyes") return portraits();
  const all = view === "all",
    pair = view === "walker",
    night = view === "night";
  const show = models.filter((m) => (pair ? m.name === "Walker" : all || m.elite));
  const [w, h, span] = all
    ? [4000, 1000, 2.78]
    : pair
      ? [1800, 1200, 2.77]
      : video
        ? [1152, 480, 3.04]
        : [2400, 1000, 2.78];
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
    renderer.setSize(w, h);
  }
  const half = (span * w) / h / 2;
  Object.assign(camera, { left: -half, right: half, top: span / 2, bottom: -span / 2 });
  camera.updateProjectionMatrix();
  camera.position.set(0, 1.73, 6);
  camera.lookAt(0, 1.06, 0);
  const xs = all
    ? [-4.87, -3.69, -2.42, -1.24, 0.25, 2.03, 3.61, 4.76]
    : pair
      ? [-1, 1]
      : [-2.57, -1.12, 0.73, 2.61];
  for (const m of models) m.pose(null);
  show.forEach((m, i) => {
    const turn = clip === "Run" ? -0.56 : clip === "Death" ? -0.36 : 0.26;
    m.pose(clip, frame, xs[i] - (clip === "Death" ? 0.25 : 0), turn);
  });
  lights.forEach(([l, p], i) => {
    l.intensity = p * (night ? (i === 2 ? 0.51 : 0.19) : 1);
  });
  renderer.render(scene, camera);
  ctx.drawImage(renderer.domElement, 0, 0);
  glow(ctx, video ? 1 : night ? 2.1 : 1.75);
  const k = h / 1000;
  ctx.save();
  ctx.scale(k, k);
  const width = w / k;
  const grad = ctx.createLinearGradient(0, 0, 0, 1000);
  for (const [stop, alpha] of [
    [0, 0.78],
    [0.27, 0],
    [0.73, 0],
    [1, 0.93],
  ])
    grad.addColorStop(stop, `rgba(5,11,16,${alpha})`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, 1000);
  function text(label, x, y, size, align = "left", color = "#f4efdf", weight = 600) {
    ctx.font = `${weight} ${size}px "Barlow Condensed"`;
    ctx.textAlign = align;
    ctx.fillStyle = color;
    ctx.fillText(label, x, y);
  }
  const orange = "#ff996d";
  ctx.fillStyle = "#ec7142";
  ctx.fillRect(52, 41, 7, 36);
  text("FINAL STAND", 74, 77, 49, "left", undefined, 800);
  text(
    video
      ? `ELITE    /    ${clip.toUpperCase()}`
      : all
        ? "ENEMY EVOLUTION    /    MATCHED SCALE"
        : pair
          ? "WALKER    /    COMPARISON"
          : night
            ? "ELITE    /    LOW LIGHT"
            : "ELITE    /    COLLECTION",
    width - 52,
    75,
    37,
    "right",
    orange,
  );
  show.forEach(({ name, elite }, i) => {
    const center = (0.5 + xs[i] / (2 * half)) * width;
    text(
      (elite ? "ELITE  " : "ORDINARY  ") + name.toUpperCase(),
      center,
      950,
      video ? 36 : 31,
      "center",
      elite ? orange : "#d6e0e5",
    );
  });
  ctx.restore();
  return canvas.toDataURL(video ? "image/jpeg" : "image/webp", 0.94).split(",")[1];
};
