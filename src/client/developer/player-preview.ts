import * as T from "three";
import { movement, simulate, spawn, step } from "../../shared/movement.ts";
import { followCamera } from "../game/camera.ts";
import { FramePacer } from "../game/pacing.ts";
import { character } from "../rendering/character.ts";
import type { Preferences } from "../ui/settings.ts";

type Label = (en: string, hr: string) => string;
export function previewMarkup(t: Label) {
  const options = (choices: string[]) =>
    choices.map((name, i) => `<option value="${i}">${name}</option>`).join("");
  return `<div id="playerPreview" hidden>
    <div class="devGrid"><label>${t("Movement", "Kretanje")}<select id="previewMode">${options([
      t("Idle", "Mirovanje"),
      t("Walk forward", "Hod naprijed"),
      t("Walk backward", "Hod unatrag"),
      t("Walk left", "Hod ulijevo"),
      t("Walk right", "Hod udesno"),
      t("Diagonal", "Dijagonalno"),
      t("Sprint", "Sprint"),
      t("Crouch idle", "Čučanj"),
      t("Crouch walk", "Hod u čučnju"),
    ])}</select></label>
    <label>${t("Camera", "Kamera")}<select id="previewView">${options([t("Gameplay", "Igra"), t("Front", "Sprijeda"), t("Rear", "Straga"), t("Left side", "Lijeva strana"), t("Right side", "Desna strana")])}</select></label></div>
    <div id="previewStage"></div>
    <label id="orbitLabel" hidden>${t("Rotate", "Zakreni")}<input type="range" min="-180" max="180" value="0" id="previewOrbit"></label>
    <div class="devGrid"><label>${t("Playback", "Brzina")}<select id="previewSpeed"><option>0.25</option><option>0.5</option><option selected>1</option><option>2</option></select>×</label>
    <label><input id="previewMarkers" type="checkbox">${t("Joints · green on contact", "Zglobovi · zeleno pri dodiru")}</label></div>
    <div class="previewButtons"><button id="previewPlay"></button><button id="previewStep">${t("Step 1/60 s", "Korak 1/60 s")}</button><button id="previewReset">${t("Restart cycle", "Ponovi ciklus")}</button><button id="previewBack">${t("Back to Lab", "Natrag u laboratorij")}</button></div>
    </div>`;
}

export function playerPreview(panel: HTMLElement, settings: Preferences, t: Label) {
  const get = <E extends HTMLElement = HTMLButtonElement>(id: string) =>
    panel.querySelector(`#${id}`) as E;
  const mode = get<HTMLSelectElement>("previewMode"),
    view = get<HTMLSelectElement>("previewView"),
    speed = get<HTMLSelectElement>("previewSpeed"),
    markers = get<HTMLInputElement>("previewMarkers"),
    stage = get<HTMLDivElement>("previewStage");
  const orbit = get<HTMLInputElement>("previewOrbit");
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(settings.fov, 1, 0.04, 100),
    follow = followCamera(camera);
  const renderer = new T.WebGLRenderer({ antialias: true });
  stage.append(renderer.domElement);
  scene.background = new T.Color(0x243945);
  const sun = new T.DirectionalLight(0xfff0d7, 2);
  sun.position.set(3, 5, 2);
  const grid = new T.GridHelper(40, 80, 0x829497, 0x526c75);
  scene.add(grid, sun, new T.HemisphereLight(0xe4f6ff, 0xded3ba, 1.8));
  const dot = new T.SphereGeometry(0.026, 10, 8);
  const marker = (color: number) => new T.MeshBasicMaterial({ color, depthTest: false });
  const gold = marker(0xffc478),
    green = marker(0x50ffc1);
  const joints = Array.from({ length: 5 }, () => {
    const m = new T.Mesh(dot, gold);
    m.renderOrder = 10;
    scene.add(m);
    return m;
  });
  const state = spawn(),
    origin = spawn();
  let model: ReturnType<typeof character>,
    paused = false,
    vx = 0,
    vz = 0;
  mode.value = "1";
  const clock = new FramePacer();
  function restart() {
    model?.dispose();
    model = character(scene);
    const i = Number(mode.value);
    Object.assign(state, spawn());
    // Take velocity from one unobstructed shared tick. No live body, network or saves.
    simulate(
      state,
      {
        forward: i === 2 ? -1 : [1, 5, 6, 8].includes(i) ? 1 : 0,
        right: i === 3 ? -1 : i === 4 || i === 5 ? 1 : 0,
        crouch: i >= 7,
        sprint: i === 6,
        aim: false,
        yaw: 0,
        dodge: false,
      },
      [],
    );
    vx = (state.x - origin.x) / step;
    vz = (state.z - origin.z) / step;
    model.pose(state, 0, 0, 0);
    clock.reset(performance.now());
    draw(0);
  }
  function draw(seconds: number) {
    const root = model.root.position;
    while (seconds > 0) {
      const dt = Math.min(seconds, 1 / 120);
      root.x += vx * dt;
      root.z += vz * dt;
      model.pose(state, dt, -0.14, 0);
      seconds -= dt;
    }
    const w = stage.clientWidth,
      h = stage.clientHeight;
    if (!w || !h) return;
    if (renderer.domElement.width !== w || renderer.domElement.height !== h)
      renderer.setSize(w, h, false);
    camera.aspect = w / h;
    grid.position.set(Math.round(root.x), 0, Math.round(root.z));
    if (view.value === "0") {
      // Sample the real boom in the clear spawn lane, independent of arena obstacles.
      follow(origin, 0, -0.14, 0, settings.fov, 0, state.crouched ? movement.crouchDrop : 0);
      camera.position.add(root);
      camera.position.z -= origin.z;
    } else {
      const angle =
        ([0, Math.PI, 0, -Math.PI / 2, Math.PI / 2][Number(view.value)] ?? 0) +
        (Number(orbit.value) * Math.PI) / 180;
      camera.position.set(root.x + Math.sin(angle) * 3.1, 1.02, root.z + Math.cos(angle) * 3.1);
      camera.lookAt(root.x, 0.9, root.z);
      camera.fov = 39;
      camera.updateProjectionMatrix();
    }
    joints.forEach((m, i) => {
      m.visible = markers.checked;
      if (!m.visible) return;
      const leg = model.limbs[(i - 1) >> 1];
      const foot = i !== 0 && i % 2 === 0;
      (leg ? (foot ? leg.ankle : leg.knee) : model.hips).getWorldPosition(m.position);
      m.material = foot && leg?.lift === 0 ? green : gold;
    });
    renderer.render(scene, camera);
  }
  function toggle() {
    get("previewPlay").textContent = paused ? t("Resume", "Nastavi") : t("Pause", "Pauza");
    get("previewStep").disabled = !paused;
    clock.reset(performance.now());
  }
  const events = new AbortController(),
    options = { signal: events.signal };
  get("previewPlay").addEventListener(
    "click",
    () => {
      paused = !paused;
      toggle();
    },
    options,
  );
  get("previewReset").addEventListener("click", restart, options);
  get("previewStep").addEventListener(
    "click",
    () => {
      if (paused) draw(1 / 60);
    },
    options,
  );
  mode.addEventListener("change", restart, options);
  orbit.addEventListener("input", () => draw(0), options);
  const selectCamera = () => {
    orbit.value = "0";
    get("orbitLabel").hidden = view.value === "0";
  };
  selectCamera();
  view.addEventListener("change", selectCamera, options);
  for (const node of [markers, view]) node.addEventListener("change", () => draw(0), options);
  window.addEventListener("resize", () => draw(0), options);
  toggle();
  restart();
  renderer.setAnimationLoop((now) => {
    if (!paused && clock.update(now, settings.fpsLimit)) draw(clock.renderDt * Number(speed.value));
  });
  return () => {
    events.abort();
    renderer.setAnimationLoop(null);
    model.dispose();
    grid.dispose();
    dot.dispose();
    gold.dispose();
    green.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    renderer.domElement.remove();
  };
}
