import * as T from "three";
import { advance, angleDelta, simulate, spawn } from "../../shared/movement.ts";
import { landscape } from "../rendering/arena.ts";
import { character } from "../rendering/character.ts";
import type { Preferences } from "../ui/settings.ts";
import { followCamera } from "./camera.ts";
import { controls } from "./input.ts";

export function startGame(
  container: HTMLElement,
  settings: Preferences,
  ui: {
    pause: () => void;
    dragHint: (show: boolean) => void;
    stamina: (value: number) => void;
    lost: () => void;
  },
) {
  const renderer = new T.WebGLRenderer({ antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  const canvas = renderer.domElement;
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(settings.fov, 1, 0.04, 100);
  const follow = followCamera(camera);
  const disposeWorld = landscape(scene);
  const player = character(scene);
  const light = new T.SpotLight(0xffedc4, 0, 20, 0.34, 0.6, 1.3);
  scene.add(light, light.target);
  const keys = controls();
  const { input } = keys;
  const state = spawn(),
    previous = spawn();
  let remainder = 0,
    last = 0,
    paused = true,
    disposed = false,
    locked = false;
  let stamina = -1;
  const events = new AbortController();
  const options = { signal: events.signal };

  // Read-only diagnostics for inspecting a local run without exposing simulation commands.
  Object.defineProperty(canvas, "snapshot", {
    get: () => ({
      tick: state.tick,
      x: state.x,
      z: state.z,
      mode: state.mode,
      yaw: input.yaw,
      distance: camera.position.distanceTo(player.root.position),
      fov: camera.fov,
    }),
  });
  function tick() {
    Object.assign(previous, state);
    simulate(state, input);
    input.dodge = false;
  }
  function draw(dt: number) {
    const root = player.root;
    root.position.set(
      T.MathUtils.lerp(previous.x, state.x, remainder),
      0,
      T.MathUtils.lerp(previous.z, state.z, remainder),
    );
    root.rotation.y = -(previous.yaw + angleDelta(previous.yaw, state.yaw) * remainder);
    player.pose(state, dt, keys.pitch, remainder);
    const distance = follow(root.position, input.yaw, keys.pitch, state.aiming, settings.fov, dt);
    root.visible = distance > 0.63;
    light.position.copy(root.position);
    light.position.y = 1.48;
    camera.getWorldDirection(light.target.position).multiplyScalar(8).add(camera.position);
    const value = Math.ceil(state.stamina);
    if (value !== stamina) {
      stamina = value;
      ui.stamina(value);
    }
    renderer.render(scene, camera);
  }
  function frame(time: number) {
    if (paused || disposed) return;
    const dt = Math.max(0, Math.min(0.25, (time - last) / 1000));
    last = time;
    remainder = advance(remainder, dt, tick);
    draw(dt);
  }
  function resize() {
    camera.aspect = innerWidth / innerHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    renderer.setSize(innerWidth, innerHeight);
    draw(0);
  }
  function release() {
    renderer.setAnimationLoop(null);
    keys.reset();
    locked = false;
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    ui.dragHint(false);
  }
  function pause() {
    if (paused || disposed) return;
    paused = true;
    release();
    ui.pause();
  }
  function rejected() {
    if (!paused && !disposed && !locked) ui.dragHint(true);
  }
  // Called directly by the Singleplayer and Resume buttons only.
  function resume() {
    if (!paused || disposed) return;
    paused = false;
    last = performance.now();
    renderer.setAnimationLoop(frame);
    try {
      canvas.requestPointerLock()?.catch(rejected);
    } catch {
      rejected();
    }
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    events.abort();
    release();
    disposeWorld();
    player.dispose();
    renderer.dispose();
    canvas.remove();
  }
  document.addEventListener("pointerlockerror", rejected, options);
  document.addEventListener(
    "pointerlockchange",
    () => {
      if (document.pointerLockElement === canvas) {
        if (paused) document.exitPointerLock();
        else {
          locked = true;
          ui.dragHint(false);
        }
      } else if (locked) pause();
    },
    options,
  );
  window.addEventListener("blur", pause, options);
  document.addEventListener(
    "visibilitychange",
    () => {
      if (document.hidden) pause();
    },
    options,
  );
  window.addEventListener(
    "keydown",
    (event) => {
      if (paused) return;
      if (event.code === "Escape") return pause();
      if (event.code === "Space" || event.code === "Tab") event.preventDefault();
      if (event.repeat) return;
      if (event.code === "KeyF") light.intensity = light.intensity ? 0 : 80;
      keys.key(event.code, true);
    },
    options,
  );
  window.addEventListener("keyup", (event) => keys.key(event.code, false), options);
  canvas.addEventListener("contextmenu", (event) => event.preventDefault(), options);
  canvas.addEventListener(
    "mousedown",
    (event) => {
      if (!paused && event.button === 2) input.aim = true;
    },
    options,
  );
  window.addEventListener(
    "mouseup",
    (event) => {
      if (event.button === 2) input.aim = false;
    },
    options,
  );
  window.addEventListener(
    "mousemove",
    (event) => {
      if (!paused && (locked || event.buttons & 1))
        keys.look(event.movementX, event.movementY, settings.sensitivity);
    },
    options,
  );
  window.addEventListener("resize", resize, options);
  canvas.addEventListener("webglcontextlost", ui.lost, options);
  try {
    container.append(canvas);
    resize();
    resume();
    return { resume, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}
