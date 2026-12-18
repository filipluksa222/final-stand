import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import "@fontsource/barlow-condensed/600.css";
import "@fontsource/barlow-condensed/800.css";

import { glow } from "./glow.js";

const detail = location.search === "?bite";
const renderer = new T.WebGLRenderer({ antialias: !detail && location.search !== "?reel" });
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
  l.shadow.mapSize.set(1024, 1024);
  Object.assign(l.shadow.camera, { left: -3.2, right: 3.2, top: 3.2, bottom: -3.2 });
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
  return (clip, frame, x, angle, z = 0) => {
    wrapper.visible = !!clip;
    if (!clip) return;
    mixer.stopAllAction();
    const a = actions[clip];
    a.reset().setLoop(T.LoopOnce, 1).play();
    a.clampWhenFinished = true;
    mixer.setTime(Math.min(frame / 24, a.getClip().duration));
    wrapper.rotation.y = angle;
    wrapper.position.set(x, 0, z);
    wrapper.updateMatrixWorld(true);
    return asset.scene.getObjectByName("Head").getWorldPosition(new T.Vector3());
  };
}
const walker = location.search === "?portrait";
const kind = walker ? "walker" : location.pathname.split("/").at(-2).slice(6);
const label = `ELITE ${kind.toUpperCase()}`;
const { clips } = walker
  ? { clips: { Idle: {} } }
  : await (await fetch("./validation.json")).json();
const main = await actor(walker ? "../walker-motion/elite.glb" : "./elite.glb");
const other = await actor(walker ? "../walker-motion/elite.glb" : "./elite.glb");
const ordinary = location.search ? () => {} : await actor(`../${kind}/${kind}.glb`);
const tall = kind === "brute";
await Promise.all([600, 800].map((w) => document.fonts.load(`${w} 24px "Barlow Condensed"`)));
if (!detail)
  window.shot = (view, clip = "Idle", frame = 0) => {
    const video = view === "motion",
      night = view === "night",
      compare = view === "comparison",
      mouth = view.startsWith("mouth"),
      face = view === "face" || mouth;
    const [w, h, span] = night
      ? [1600, 900, 5]
      : detail
        ? [448, 448, 0.32]
        : video
          ? [864, 504, tall ? 3.12 : 2.55]
          : compare
            ? [1800, 1200, 2.77]
            : face
              ? [840, 840, mouth ? (tall ? 0.48 : 0.4) : tall ? 0.68 : 0.55]
              : [896, 1120, tall ? 2.73 : 2.22];
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      renderer.setSize(w, h);
    }
    const half = (span * w) / h / 2;
    Object.assign(camera, { left: -half, right: half, top: span / 2, bottom: -span / 2 });
    camera.updateProjectionMatrix();
    const angle =
      {
        front: 0,
        side: -Math.PI / 2,
        rear: Math.PI,
        face: 0.32,
        full: -0.24,
        "three-quarter": 0.74,
        mouthSide: 1.571,
        comparison: 0.26,
        mouth: 0,
        mouthTurn: 0.68,
      }[view] ?? 0;
    const speed = clips[clip].speed ?? 0;
    const turn = speed ? -Math.PI / 2 : -1.08;
    const fall = clip === "Death";
    const focus = main(
      clip,
      frame,
      video ? (tall ? -1.35 : -1.08) : compare ? 1 : face ? 0 : -Math.sin(angle) * 0.14,
      video ? 0.24 : angle,
    );
    other(video ? clip : null, frame, fall ? 0.52 : tall ? 1.46 : 1.26, fall ? -0.81 : turn);
    ordinary(compare ? "Idle" : null, 0, -1, angle);
    const aim = face ? focus.y + (tall ? 0.075 : 0.068) : compare ? 1.06 : tall ? 1.08 : 0.89;
    const center = face ? focus.x + Math.sin(angle) * (tall ? 0.1 : 0.093) : 0;
    camera.position.set(center, aim + (face ? 0.26 : 0.64), 6);
    camera.lookAt(center, aim, 0);
    nearGrid.visible = grid.visible = video && !!speed;
    const spacing = (clips[clip].stride ?? 2) / 4;
    grid.scale.setScalar(2 * spacing);
    nearGrid.scale.copy(grid.scale);
    grid.position.set(((frame / 24) * speed) % spacing, 0.002, 0);
    nearGrid.position.set(
      -1.08 - Math.sin(0.24) * grid.position.x,
      0.002,
      -Math.cos(0.24) * grid.position.x,
    );
    if (night) {
      // Diagnostic low light at fixed camera distances. Eye scatter is applied after rendering.
      main("Idle", 0, -1.25, 0.28);
      other("Walk", 6, 2.4, -0.52, -5);
      const lens = new T.PerspectiveCamera(65, w / h, 0.04, 40);
      lens.position.set(0, 1.77, 5);
      lens.lookAt(0, 0.9, 0);
      const fog = scene.fog;
      const lamps = scene.children.filter((o) => o.isLight);
      const power = lamps.map((o) => o.intensity);
      lamps.forEach((lamp, i) => {
        lamp.intensity *= i === 2 ? 0.55 : 0.23;
      });
      scene.fog = new T.Fog(0x151e26, 6, 20);
      renderer.render(scene, lens);
      scene.fog = fog;
      lamps.forEach((lamp, i) => {
        lamp.intensity = power[i];
      });
    } else renderer.render(scene, camera);
    ctx.drawImage(renderer.domElement, 0, 0);
    if (!video) glow(ctx, night ? 1.35 : face ? (mouth ? 11 : 7) : 2);
    {
      const k = w / (compare ? 1080 : video ? 960 : 850);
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
        (compare ? width : height) * 0.8,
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
            ? `${label}    /    ${clip.toUpperCase()}`
            : label +
              "    /    " +
              ({
                night: "LOW LIGHT    /    5 M + 10 M",
                full: "FULL BODY",
                mouthSide: `${clip.toUpperCase()}    /    PROFILE`,
                face: "PORTRAIT",
                mouth: `${clip.toUpperCase()}    /    FRONT`,
                mouthTurn: `${clip.toUpperCase()}    /    THREE-QUARTER`,
              }[view] ?? view.toUpperCase()),
        width - 27,
        45,
        22,
        "right",
        "#ff9c6e",
      );
      if (compare) {
        type(`ORDINARY ${kind.toUpperCase()}`, width * 0.26, height - 26, 22, "center");
        type(label, width * 0.74, height - 26, 22, "center");
      }
      if (video) {
        type(speed ? `${speed.toFixed(2)} M/S` : "IN PLACE", 27, height - 22, 17);
        type("24 FPS", width - 27, height - 22, 17, "right");
      }
      ctx.restore();
    }
    return canvas.toDataURL(video || detail ? "image/jpeg" : "image/webp", 0.94).split(",")[1];
  };

// Synchronized facial motion and scale reference at five metres, 65° vertical field.
if (detail) {
  const actors = [main, other, await actor(walker ? "../walker-motion/elite.glb" : "./elite.glb")];
  const lens = new T.PerspectiveCamera(65, 3, 0.04, 40);
  renderer.shadowMap.enabled = false;
  renderer.setSize(960, 320);
  canvas.width = 960;
  canvas.height = 640;
  window.shot = (_, clip, f) => {
    const span = tall ? 0.54 : 0.45;
    const offsets = [-1, 0, 1];
    const angles = [0, 0.72, Math.PI / 2];
    Object.assign(camera, {
      left: -span * 1.5,
      right: span * 1.5,
      top: span / 2,
      bottom: -span / 2,
    });
    camera.updateProjectionMatrix();
    for (const i of [0, 1, 2]) {
      actors.forEach((act, j) => {
        if (j !== i) act(null);
      });
      const pos = actors[i](clip, f, 0, angles[i]);
      pos.y += tall ? 0.082 : 0.068;
      pos.x += Math.sin(angles[i]) * (tall ? 0.1 : 0.093);
      camera.position.set(pos.x, pos.y, 5);
      camera.lookAt(pos.x, pos.y, 0);
      renderer.render(scene, camera);
      ctx.drawImage(renderer.domElement, 320, 0, 320, 320, i * 320, 0, 320, 320);
    }
    lens.position.set(0, 1.63, 5);
    lens.lookAt(0, 1, 0);
    actors.forEach((act, i) => {
      act(clip, f, offsets[i] * 2.4, angles[i] - Math.atan(offsets[i] * 0.48));
    });
    lens.aspect = 3;
    lens.updateProjectionMatrix();
    renderer.render(scene, lens);
    ctx.drawImage(renderer.domElement, 240, 0, 480, 320, 240, 320, 480, 320);
    ctx.fillStyle = "#10161e";
    ctx.fillRect(0, 320, 240, 320);
    ctx.fillRect(720, 320, 240, 320);
    ctx.fillStyle = "#ff9c6e";
    ctx.font = '600 23px "Barlow Condensed"';
    ctx.fillText(label, 24, 485);
    ctx.fillText(`${clip.toUpperCase()}    /    5 M`, 756, 485);
    return canvas.toDataURL("image/jpeg", 0.94).split(",")[1];
  };
}
