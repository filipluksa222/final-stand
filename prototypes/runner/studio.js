import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import "@fontsource/barlow-condensed/600.css";
import "@fontsource/barlow-condensed/800.css";

const renderer = new T.WebGLRenderer({ antialias: true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
const canvas = document.createElement("canvas");
const ctx = canvas.getContext("2d");
const scene = new T.Scene();
scene.background = new T.Color(0x151e26);
scene.fog = new T.Fog(0x151e26, 6.7, 11);
const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 30);
scene.add(new T.HemisphereLight(0xfff2e6, 0xb3bfd3, 2.1));
function light(color, power, x, y, z, shadow = false) {
  const l = new T.DirectionalLight(color, power);
  l.position.set(x, y, z);
  l.castShadow = shadow;
  l.shadow.mapSize.set(1024, 1024);
  Object.assign(l.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2 });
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
const grid = new T.GridHelper(16, 32, 0xadbac8, 0xadbac8);
grid.material.transparent = true;
grid.material.opacity = 0.2;
renderer.localClippingEnabled = true;
grid.material.clippingPlanes = [new T.Plane(new T.Vector3(1, 0, 0), 0)];
const nearGrid = grid.clone();
nearGrid.material = grid.material.clone();
nearGrid.material.clippingPlanes = [new T.Plane(new T.Vector3(-1, 0, 0), 0)];
nearGrid.rotation.y = 0.24;
scene.add(grid, nearGrid);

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
  return (clip, frame, x, angle) => {
    wrapper.visible = !!clip;
    if (!clip) return;
    mixer.stopAllAction();
    const a = actions[clip];
    a.reset().setLoop(T.LoopOnce, 1).play();
    a.clampWhenFinished = true;
    mixer.setTime(Math.min(frame / 24, a.getClip().duration));
    wrapper.rotation.y = angle;
    wrapper.position.x = x;
  };
}
const runner = await actor("./runner.glb");
const other = await actor("./runner.glb");
const walker = await actor("../walker-motion/ordinary.glb");
await Promise.all([600, 800].map((w) => document.fonts.load(`${w} 24px "Barlow Condensed"`)));
window.shot = (view, clip = "Idle", frame = 0) => {
  const video = view === "motion",
    compare = view === "comparison",
    face = view === "face";
  const [w, h, span] = video
    ? [960, 600, 2.14]
    : compare
      ? [1560, 1080, 2.24]
      : face
        ? [1080, 1080, 0.425]
        : [1000, 1280, 2.08];
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
    renderer.setSize(w, h);
  }
  const half = (span * w) / h / 2;
  Object.assign(camera, { left: -half, right: half, top: span / 2, bottom: -span / 2 });
  camera.updateProjectionMatrix();
  const aim = face ? 1.526 : compare ? 0.925 : 0.866;
  camera.position.set(0, aim + (face ? 0.1 : 0.64), 6);
  camera.lookAt(0, aim, 0);
  const angle =
    { front: 0, side: -Math.PI / 2, rear: Math.PI, face: -0.32, full: -0.63, comparison: -0.48 }[
      view
    ] ?? -1.42;
  const speed = clip === "Run" ? 4.5 : clip === "Walk" ? 1.65 : 0;
  const turn = speed ? -Math.PI / 2 : -0.86;
  const fall = clip === "Death";
  runner(
    clip,
    frame,
    video ? -0.83 : compare ? 0.78 : face ? 0.065 : -Math.sin(angle) * 0.21,
    video ? 0.24 : angle,
  );
  other(video ? clip : null, frame, fall ? 0.45 : 0.92, turn);
  walker(compare ? "Idle" : null, 0, -0.7, angle);
  nearGrid.visible = grid.visible = video && !!speed;
  const spacing = clip === "Run" ? 2.625 / 5 : 1.5125 / 3;
  grid.scale.setScalar(2 * spacing);
  nearGrid.scale.copy(grid.scale);
  grid.position.set(((frame / 24) * speed) % spacing, 0.002, 0);
  nearGrid.position.set(
    -0.83 - Math.sin(0.24) * grid.position.x,
    0.002,
    -Math.cos(0.24) * grid.position.x,
  );
  renderer.render(scene, camera);
  ctx.drawImage(renderer.domElement, 0, 0);
  {
    const k = w / (compare ? 1200 : video ? 960 : 850);
    ctx.save();
    ctx.scale(k, k);
    const width = w / k,
      height = h / k;
    const grad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.46,
      height * 0.2,
      width * 0.5,
      height * 0.46,
      height * 0.8,
    );
    grad.addColorStop(0, "rgba(4,9,13,0)");
    grad.addColorStop(1, "rgba(4,9,13,.75)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    const type = (label, x, y, size, align = "left", color = "#f5ecdf", weight = 600) => {
      ctx.font = `${weight} ${size}px "Barlow Condensed"`;
      ctx.fillStyle = color;
      ctx.textAlign = align;
      ctx.fillText(label, x, y);
    };
    ctx.fillStyle = "#ec7142";
    ctx.fillRect(27, 25, 5, 21);
    type("FINAL STAND", 41, 46, 29, "left", "#f5ecdf", 800);
    type(
      compare
        ? "ENEMY EVOLUTION"
        : video
          ? `RUNNER    /    ${clip.toUpperCase()}`
          : "RUNNER    /    " +
            ({ full: "THREE-QUARTER", face: "PORTRAIT" }[view] ?? view.toUpperCase()),
      width - 27,
      45,
      22,
      "right",
      "#ff9c6e",
    );
    if (compare) {
      type("ORDINARY WALKER", width * 0.28, height - 29, 23, "center");
      type("ORDINARY RUNNER", width * 0.76, height - 29, 23, "center");
    }
    if (video) {
      type(speed ? `${speed.toFixed(2)} M/S` : "IN PLACE", 27, height - 22, 17);
      type("24 FPS", width - 27, height - 22, 17, "right");
    }
    ctx.restore();
  }
  return canvas.toDataURL(video ? "image/jpeg" : "image/png", 0.94).split(",")[1];
};
