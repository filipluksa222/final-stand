import * as T from "three";
import { pitchLimits } from "../../shared/aim.ts";
import { effective, weapons } from "../../shared/combat.ts";
import { config } from "../../shared/config.ts";
import { composition } from "../../shared/developer.ts";
import type { Receipt, Transaction } from "../../shared/economy.ts";
import { displaced, kick, preview, spread, steady } from "../../shared/handling.ts";
import { advance, angleDelta, movement, spawn, staminaLimit } from "../../shared/movement.ts";
import type { Command, Frame, Intent, Member, Run, SessionView } from "../../shared/protocol.ts";
import { soundtrack } from "../audio/events.ts";
import type { Mixer } from "../audio/mixer.ts";
import { gpuTimer, hardware } from "../developer/hardware.ts";
import type { MovementObserver } from "../developer/movement.ts";
import { landscape } from "../rendering/arena.ts";
import { combatView } from "../rendering/combat.ts";
import { comicEnabled, comicView } from "../rendering/comic.ts";
import { flashlight } from "../rendering/flashlight.ts";
import { participants } from "../rendering/participants.ts";
import { quality, resolution } from "../rendering/quality.ts";
import { element } from "../ui/element.ts";
import { translate } from "../ui/language.ts";
import { showRun } from "../ui/run.ts";
import type { Preferences } from "../ui/settings.ts";
import { store } from "../ui/shop.ts";
import { followCamera } from "./camera.ts";
import { controls } from "./input.ts";
import { FramePacer } from "./pacing.ts";
import { monitor } from "./performance.ts";
import { Prediction } from "./sync.ts";

export function startGame(
  container: HTMLElement,
  settings: Preferences,
  solo: boolean,
  ui: {
    mixer: Mixer;
    ping: () => number | undefined;
    watching: boolean;
    joining: boolean;
    transact: (order: Transaction) => void;
    combat: (intent: Intent) => void;
    send: (command: Command) => void;
    pause: () => void;
    revive: (sessionId: string, round: number, wave: number, held: boolean) => void;
    shop: (sessionId: string, round: number, wave: number, open: boolean) => void;
    ready: (sessionId: string, round: number, wave: number) => void;
    dragHint: (show: boolean) => void;
    stamina: (value: number, max: number) => void;
    lost: () => void;
  },
) {
  const sound = soundtrack(ui.mixer);
  const renderer = new T.WebGLRenderer({ stencil: true, antialias: settings.graphics === "high" });
  renderer.shadowMap.enabled = !!quality[settings.graphics].shadow;
  const canvas = renderer.domElement;
  let priorAim: { yaw: number; pitch: number } | undefined;
  let benchmarking = false;
  let callbackMs = 0,
    actorMs = 0,
    submitMs = 0;
  let timer: ReturnType<typeof gpuTimer> | undefined;
  const disposal: Record<"before" | "sceneReleased" | "after", typeof renderer.info.memory | null> =
    { before: null, sceneReleased: null, after: null };
  const inspection: {
    live: boolean;
    movement?: MovementObserver;
    endMovement?: () => void;
    frame?: (now: number) => void;
    lost?: () => void;
  } = { live: false };
  const diagnostic = new URLSearchParams(location.search).get("perf") === "1";
  const perf = monitor();
  const readout = element("performanceReadout"),
    ping = element("ping"),
    crosshair = element("crosshair");
  let nextDisplay = 0,
    gap = -1;
  let recoil = steady(),
    recoilAt = 0,
    pendingFire = 0,
    pendingPitch = 0,
    pendingTick = 0;
  function hideMetrics() {
    perf.reset();
    timer?.reset();
    nextDisplay = 0;
    if (readout.textContent) readout.textContent = "";
    ping.hidden = settings.performance;
  }
  function measure(time: number) {
    if (document.hidden || (!diagnostic && !inspection.live && !settings.performance)) return;
    perf.record(time);
    if (!settings.performance || time < nextDisplay) return;
    const mean = perf.mean();
    if (!mean) return;
    nextDisplay = time + 500;
    const t = translate(settings.language),
      ms = ui.ping();
    const latency = ms === undefined ? "—" : `${ms} ms`;
    const text = `${Math.round(1000 / mean)} FPS · ${t.pingLabel} ${latency} · ${t.frameTime} ${mean.toFixed(1)} ms`;
    if (readout.textContent !== text) readout.textContent = text;
  }
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(settings.fov, 1, 0.04, 100);
  const comic = comicEnabled() ? comicView(renderer, camera) : null;
  function drawScene() {
    if (comic) comic.draw(scene);
    else renderer.render(scene, camera);
  }
  const follow = followCamera(camera);
  let world = landscape(scene, settings.graphics);
  let skyTime: number | undefined;
  function configure() {
    world.dispose();
    renderer.shadowMap.enabled = !!quality[settings.graphics].shadow;
    world = landscape(scene, settings.graphics);
    world.update(skyTime ?? run?.ticks ?? 0);
    resize();
  }
  const combat = combatView(scene, container, settings, renderer);
  const actors = participants(scene, container, settings, ui.watching);
  let player: ReturnType<typeof actors.sync>;
  const prediction = new Prediction();
  let confirmed = spawn();
  let reviveHeld = false;
  let sentHold = false,
    nextHold = 0;
  let alive = true,
    run: Run | undefined,
    members: Member[] = [];
  let latest: Frame | undefined;
  let deathFrame: number | undefined;
  let defeat = false;
  function showDefeat(frame: Frame) {
    if (defeat || !player) return;
    defeat = true;
    const animate = player.fall();
    const start = performance.now();
    pacer.reset(start);
    const renderFall = (now: number) => {
      if (disposed) return;
      const elapsed = Math.max(0, now - start);
      if (pacer.update(now, settings.fpsLimit) || elapsed >= 1750) {
        animate(elapsed / 1000);
        drawScene();
      }
      if (elapsed < 1750) deathFrame = requestAnimationFrame(renderFall);
      else {
        deathFrame = undefined;
        showRun(frame, local, members, settings);
      }
    };
    renderFall(start);
  }
  function apply(
    frame: Frame,
    reset = false,
    joining = false,
    development?: SessionView["development"],
  ) {
    const sample = frame.players[local];
    if (!sample) return;
    if (sample.alive !== alive) rebase();
    latest = frame;
    prediction.difficulty = frame.run.difficulty;
    prediction.activeCombat = frame.run.phase === "active";
    if (
      reset ||
      sample.alive !== alive ||
      serverTick - pendingTick > (config.targetHz * config.staleMs) / 1000 ||
      (sample.combatAck ?? 0) >= pendingFire
    )
      pendingFire = 0;
    // Replace the speculative kick on acknowledgement, never add it to confirmed offsets.
    recoilAt = performance.now();
    recoil = sample.recoil ? { ...sample.recoil } : steady();
    if (pendingFire)
      kick(recoil, sample.combat.weapon, prediction.state, pendingPitch, 0, sample.combat.levels);
    if (shop.open && frame.run.wave !== run?.wave) shop.hide();
    run = frame.run;
    world.update(skyTime ?? run.ticks);
    if (sample.alive !== alive) {
      alive = sample.alive;
      resetInput();
      prediction.reset(sample);
    }
    if (!sample.canRevive) reviveHeld = sentHold = false;
    if (sample.stun) resetInput();
    combat.apply(frame, local, reset, development);
    if (!ui.watching) shop.update(frame, local, members);
    if (run.phase === "over" && !paused) {
      paused = true;
      release(true);
    }
    if (reset) sound.reset(frame, joining);
    else sound.apply(frame, local);
    const falling = solo && run.phase === "over" && sample.life === "dead" && !!player;
    showRun(frame, local, members, settings, falling);
    if (falling) showDefeat(frame);
  }
  function ready() {
    if (
      !ui.watching &&
      !paused &&
      alive &&
      run?.phase === "intermission" &&
      !run.ready.includes(local)
    ) {
      if (shop.open) closeStore();
      ui.ready(sessionId, round, run.wave);
    }
  }
  let local = "",
    sessionId = "",
    round = 0,
    serverTick = 0,
    combatSeq = 0;
  let orderSeq = 0;
  const shop = store(
    settings,
    (order) => {
      if (!paused && alive && shop.open)
        ui.transact({ ...order, sessionId, round, seq: ++orderSeq });
    },
    closeStore,
    ready,
  );
  function closeStore() {
    if (shop.open && run) ui.shop(sessionId, round, run.wave, false);
    shop.hide();
    lock();
  }
  function openStore() {
    if (!shop.available || !latest) return;
    resetInput();
    ui.shop(sessionId, round, latest.run.wave, true);
    shop.show();
    locked = awaitingLock = false;
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    ui.dragHint(false);
    shop.update(latest, local, members);
  }
  function press(type: Intent["type"]) {
    if (alive && !paused && !disposed && !latest?.players[local]?.stun)
      ui.combat({
        type,
        sessionId,
        round,
        seq: ++combatSeq,
        tick: serverTick,
        yaw: angleDelta(0, input.yaw),
        pitch: type === "release" ? 0 : Math.max(pitchLimits.min - recoil.pitch, keys.pitch),
      });
  }
  const light = flashlight(scene);
  const keys = controls();
  const { input } = keys;
  let awaitingLock = false;
  const pacer = new FramePacer();
  let remainder = 0,
    paused = true,
    disposed = false,
    locked = false;
  let stamina = -1,
    maxStamina = -1;
  const events = new AbortController();
  const options = { signal: events.signal };

  // Read-only diagnostics for inspecting a local run without exposing simulation commands.
  Object.defineProperty(canvas, "metrics", {
    get: () => ({
      ...(diagnostic ? perf.report(latest, settings.graphics, canvas) : {}),
      fpsLimit: settings.fpsLimit,
      workload: combat.workload(),
      enemies: combat.diagnostics(),
      effects: combat.metrics(),
      audio: { ...ui.mixer.counts(), ...ui.mixer.resources() },
      flashlight: light.enabled(),
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      ...renderer.info.memory,
      disposal,
      disposed,
    }),
  });
  Object.defineProperty(canvas, "snapshot", {
    get: () => ({
      tick: prediction.state.tick,
      confirmed: {
        x: confirmed.x,
        z: confirmed.z,
        run,
        enemies: latest?.enemies,
        combat: latest?.players[local]?.combat,
        players: latest?.players,
        hazards: latest?.hazards,
        projectiles: latest?.projectiles,
        fires: latest?.fires,
        loot: latest?.loot,
      },
      renderedEnemies: combat.rendered(),
      x: prediction.state.x,
      z: prediction.state.z,
      mode: prediction.state.mode,
      crouched: prediction.state.crouched,
      cameraY: camera.position.y,
      cameraZ: camera.position.z,
      phase: player?.phase,
      correction: prediction.offset,
      aimPitch: camera.rotation.x,
      spreadPixels: gap,
      playerId: local,
      characters: actors.positions(),
      yaw: input.yaw,
      distance: player ? camera.position.distanceTo(player.root.position) : 0,
      fov: camera.fov,
    }),
  });
  function tick() {
    if (!alive || ui.watching || latest?.players[local]?.stun) return;
    if (reviveHeld && !sentHold) rescue(true);
    const command = prediction.predict(input, round);
    if ((diagnostic || inspection.live) && !document.hidden)
      perf.input(command.seq, performance.now());
    ui.send(command);
    input.dodge = false;
  }
  function draw(dt: number, render = true, elapsed = dt) {
    if (!player || defeat) return;
    const actorsStart = inspection.live ? performance.now() : 0;
    const root = player.root;
    if (render) actors.animate(performance.now(), elapsed);
    const state = actors.pose(local) ?? prediction.state;
    const life = latest?.players[local]?.life;
    const shown = preview(recoil, ((performance.now() - recoilAt) * config.targetHz) / 1000);
    const aim = ui.watching
      ? { yaw: input.yaw, pitch: keys.pitch }
      : displaced(input.yaw, keys.pitch, shown);
    if (!ui.watching) {
      const visual = prediction.visual(remainder, dt);
      root.position.set(visual.x, 0, visual.z);
      root.rotation.y = -visual.yaw;
      if (render) player.pose(state, elapsed, aim.pitch, remainder, life === "downed");
    }
    const target =
      life === "dead" && latest
        ? Object.keys(latest.players).find((id) => latest?.players[id]?.alive)
        : undefined;
    const observer = target ? actors.pose(target) : undefined;
    const distance = follow(
      observer ?? root.position,
      observer?.yaw ?? aim.yaw,
      aim.pitch,
      observer?.zoom ?? state.zoom,
      settings.fov,
      dt,
      (observer ?? state).crouched ? movement.crouchDrop : 0,
    );
    ui.mixer.listen(camera.position, -camera.rotation.y);
    if (!render) return;
    const weapon = latest?.players[local]?.combat.weapon;
    if (weapon && !ui.watching) {
      const cone = spread(weapon, state, shown, latest?.players[local]?.combat.levels);
      const pixels = Math.round(
        (Math.tan(cone) * innerHeight) / (2 * Math.tan((camera.fov * Math.PI) / 360)),
      );
      if (pixels !== gap) {
        gap = pixels;
        crosshair.style.setProperty("--cone", `${gap}px`);
      }
    }

    root.visible = life !== "dead" && distance > 0.63;
    light.aim(camera, root.position, state.crouched ? movement.crouchDrop : 0);
    const value = Math.ceil(state.stamina);
    const max = staminaLimit(latest?.players[local]?.combat.levels);
    if (value !== stamina || max !== maxStamina) {
      maxStamina = max;
      stamina = value;
      ui.stamina(value, max);
    }
    actors.draw(camera, paused);
    combat.draw(camera, elapsed);
    if (!inspection.live || paused) {
      drawScene();
      return;
    }
    actorMs = performance.now() - actorsStart;
    timer ??= gpuTimer(renderer.getContext() as WebGL2RenderingContext);
    timer.begin();
    const submit = performance.now();
    try {
      drawScene();
    } finally {
      timer.end();
    }
    submitMs = performance.now() - submit;
  }
  function frameLoop(time: number) {
    if (paused || disposed) return;
    const start = inspection.live ? performance.now() : 0;
    const render = pacer.update(time, settings.fpsLimit);
    remainder = advance(remainder, pacer.dt, tick);
    // Keep interpolation, camera collision and spatial audio on the input clock.
    draw(pacer.dt, render, pacer.renderDt);
    if (!render) return;
    if (inspection.movement && player && latest && !benchmarking && !ui.watching && !defeat)
      inspection.movement(time, pacer.renderDt, player, camera, prediction, input, latest, local);
    measure(time);
    if (inspection.live) callbackMs = performance.now() - start;
    inspection.frame?.(start);
  }
  function resize() {
    hideMetrics();
    camera.aspect = innerWidth / innerHeight;
    renderer.setPixelRatio(resolution(settings.graphics, devicePixelRatio));
    renderer.setSize(innerWidth, innerHeight);
    draw(0);
  }
  let pendingClick = false;
  let trigger: number | undefined;
  function releaseTrigger() {
    if (trigger === undefined) return;
    clearInterval(trigger);
    trigger = undefined;
    press("release");
  }
  function pull() {
    if (trigger !== undefined) return;
    const state = latest?.players[local]?.combat;
    if (state && !state.effects?.unlimitedAmmo && !state.magazine && !state.reserve)
      ui.mixer.play("empty", "weapons");
    press("fire");
    if (
      state &&
      !pendingFire &&
      (state.magazine || state.effects?.unlimitedAmmo) &&
      !state.reload &&
      !state.switching &&
      !state.cooldown &&
      prediction.state.mode !== "dodge"
    ) {
      pendingFire = combatSeq;
      if (!latest?.players[local]?.stun)
        sound.predict(
          combatSeq,
          state.weapon,
          local,
          !state.effects?.unlimitedAmmo &&
            state.magazine - 1 <= effective(state.weapon, state.levels).capacity * 0.15,
        );
      pendingPitch = keys.pitch;
      pendingTick = serverTick;
      kick(recoil, state.weapon, prediction.state, pendingPitch, 0, state.levels);
    }
    const weapon = latest?.players[local]?.combat.weapon;
    if (weapon && weapons[weapon].trigger === "auto") {
      trigger = window.setInterval(() => press("hold"), 75);
    }
  }
  function rescue(held: boolean) {
    reviveHeld = held;
    if (paused || disposed || !alive || run?.phase !== "active" || held === sentHold) return;
    // Release immediately. Collapse switch bounce into one new press if still held.
    if (held && performance.now() < nextHold) return;
    sentHold = held;
    if (held) nextHold = performance.now() + 100;
    ui.revive(sessionId, round, run.wave, held);
  }
  function resetInput() {
    releaseTrigger();
    shop.stats(false);
    pendingClick = false;
    if (reviveHeld) rescue(false);
    keys.reset();
    if (!alive) light.set(false);
  }
  function rebase() {
    if (!ui.watching) {
      const aim = displaced(input.yaw, keys.pitch, recoil);
      keys.resetAim(aim.yaw, aim.pitch);
    }
    pendingFire = 0;
    recoil = steady();
  }
  function release(ending = false) {
    inspection.endMovement?.();
    hideMetrics();
    rebase();
    if (!ending) ui.mixer.stop();
    actors.hideLabels();
    renderer.setAnimationLoop(null);
    const held = reviveHeld;
    resetInput();
    // Keyup remains active while suspended. Require fresh samples in the new round.
    reviveHeld = held && !!latest?.players[local]?.canRevive;
    shop.reset();
    combat.clear();
    locked = false;
    awaitingLock = false;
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
    awaitingLock = false;
    if (!paused && !disposed && !locked) ui.dragHint(true);
  }
  // Only called synchronously from a user gesture.
  function lock() {
    if (disposed || locked || awaitingLock) return;
    awaitingLock = true;
    try {
      canvas.requestPointerLock()?.catch(rejected);
    } catch {
      rejected();
    }
  }
  function suspend() {
    paused = true;
    release();
  }
  function sync(view: SessionView, id: string) {
    benchmarking = view.development?.stage !== undefined;
    if (benchmarking) priorAim ??= { yaw: input.yaw, pitch: keys.pitch };
    else if (priorAim) {
      keys.resetAim(priorAim.yaw, priorAim.pitch);
      priorAim = undefined;
    }
    const time = view.development?.time;
    skyTime =
      time === "day" ? 150 * config.targetHz : time === "night" ? 600 * config.targetHz : undefined;
    const frame = view.snapshot;
    local = id;
    sessionId = frame.sessionId;
    serverTick = frame.tick;
    if (!round && frame.round) input.yaw = frame.players[id]?.state.yaw ?? 0;
    if (round !== frame.round) {
      rebase();
      sentHold = false;
      nextHold = 0;
      orderSeq = combatSeq = 0;
    }
    if (benchmarking) {
      resetInput();
      keys.resetAim(Math.PI / 2, -0.14);
    }
    round = frame.round;
    members = view.members;
    apply(frame, true, ui.joining && !ui.watching && view.phase === "running", view.development);
    if (defeat) return;
    player = actors.sync(view.members, id, frame);
    const sample = frame.players[id] ?? { state: spawn(), ack: 0 };
    confirmed = sample.state;
    prediction.reset(sample);
    remainder = 0;
    if (view.phase === "running" && frame.run.phase !== "over") {
      hideMetrics();
      paused = false;
      sound.music(frame);
      if (reviveHeld) rescue(true);
      pacer.reset(performance.now());
      ui.dragHint(!benchmarking && !locked && !awaitingLock);
      renderer.setAnimationLoop(frameLoop);
    } else if (round) suspend();
    draw(0);
  }
  function snapshot(frame: Frame) {
    const sample = frame.players[local];
    if (
      paused ||
      !sample ||
      sessionId !== frame.sessionId ||
      round !== frame.round ||
      frame.tick <= serverTick
    )
      return;
    serverTick = frame.tick;
    apply(frame);
    confirmed = sample.state;
    const now = performance.now();
    if ((diagnostic || inspection.live) && !document.hidden)
      perf.snapshot(now, frame.tickIntervalMs, inspection.live ? frame : undefined);
    if (ui.watching || sample.stun) prediction.reset(sample);
    else if (alive) {
      const old = prediction.state;
      prediction.reconcile(sample);
      if ((diagnostic || inspection.live) && !document.hidden)
        perf.reconcile(
          sample.ack,
          Math.hypot(old.x - prediction.state.x, old.z - prediction.state.z),
          prediction.offset,
          now,
        );
    }
    actors.push(frame, now);
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    if (deathFrame !== undefined) cancelAnimationFrame(deathFrame);
    events.abort();
    release();
    disposal.before = { ...renderer.info.memory };
    shop.dispose();
    light.dispose();
    world.dispose();
    combat.dispose();
    actors.dispose();
    comic?.dispose();
    disposal.sceneReleased = { ...renderer.info.memory };
    renderer.dispose();
    disposal.after = { ...renderer.info.memory };
    renderer.forceContextLoss();
    canvas.remove();
  }
  document.addEventListener("pointerlockerror", rejected, options);
  document.addEventListener(
    "pointerlockchange",
    () => {
      if (document.pointerLockElement === canvas) {
        if (shop.open || (paused && !awaitingLock)) document.exitPointerLock();
        else {
          awaitingLock = false;
          locked = true;
          ui.dragHint(false);
        }
      } else if (locked) pause();
    },
    options,
  );
  window.addEventListener("blur", solo ? pause : resetInput, options);
  document.addEventListener(
    "visibilitychange",
    () => {
      hideMetrics();
      pacer.reset(performance.now());
      if (document.hidden) {
        if (solo) pause();
        else resetInput();
      }
    },
    options,
  );
  window.addEventListener(
    "keydown",
    (event) => {
      if (benchmarking) return;
      if (ui.watching) {
        if (event.code === "Escape" && !event.repeat && !paused) ui.pause();
        return;
      }
      if (paused) {
        if (
          !(event.target instanceof HTMLInputElement) &&
          event.code === "KeyE" &&
          !event.repeat &&
          latest?.players[local]?.canRevive
        )
          reviveHeld = true;
        return;
      }
      if (event.code === "Tab") {
        event.preventDefault();
        if (!event.repeat && latest) {
          shop.stats(true);
          shop.update(latest, local, members);
        }
        return;
      }
      if (shop.open) {
        if (event.code === "KeyQ" || event.code === "KeyE") {
          event.preventDefault();
          if (!event.repeat) shop.cycle(event.code === "KeyQ" ? -1 : 1);
          return;
        }
        if (!event.repeat && (event.code === "Escape" || event.code === "KeyB")) closeStore();
        return;
      }
      if (event.code === "Escape") return pause();
      if (event.code === "Space" || event.ctrlKey) event.preventDefault();
      if (event.repeat) return;
      if (!alive) return;
      if (event.code === "KeyE") {
        // Ready is a fresh press only. A held rescue never votes across a wave boundary.
        if (latest?.players[local]?.canRevive) rescue(true);
        else if (shop.available) return openStore();
        else ready();
      }
      if (event.code === "KeyB") return openStore();
      if (["KeyV", "Digit1", "Digit2"].includes(event.code)) {
        releaseTrigger();
        press(event.code === "KeyV" ? "melee" : event.code === "Digit1" ? "primary" : "pistol");
      }
      if (event.code === "KeyG") press("throw");
      if (event.code === "KeyH") press("cycle");
      if (event.code === "KeyR") press("reload");
      if (event.code === "KeyF") light.set(!light.enabled());
      keys.key(event.code, true);
    },
    options,
  );
  window.addEventListener(
    "keyup",
    (event) => {
      if (event.code === "KeyE" && reviveHeld) rescue(false);
      if (event.code === "Tab") shop.stats(false);
      keys.key(event.code, false);
    },
    options,
  );
  canvas.addEventListener("contextmenu", (event) => event.preventDefault(), options);
  canvas.addEventListener(
    "click",
    () => {
      if (ui.watching || benchmarking) return;
      if (!paused && !shop.open && !pendingClick && !locked && latest) {
        const weapon = latest.players[local]?.combat.weapon;
        if (weapon && weapons[weapon].trigger === "auto") lock();
      }
      if (pendingClick && !paused && !locked) {
        pendingClick = false;
        pull();
        lock();
      }
    },
    options,
  );
  canvas.addEventListener(
    "mousedown",
    (event) => {
      if (benchmarking || ui.watching || !alive || paused || shop.open) return;
      if (event.button === 0) {
        const weapon = latest?.players[local]?.combat.weapon;
        pendingClick = !locked && (!weapon || weapons[weapon].trigger === "semi");
        if (!pendingClick) pull();
      }
      if (!paused && event.button === 2) input.aim = true;
    },
    options,
  );
  window.addEventListener(
    "mouseup",
    (event) => {
      if (event.button === 0) releaseTrigger();
      if (event.button === 2) input.aim = false;
    },
    options,
  );
  window.addEventListener(
    "mousemove",
    (event) => {
      if (event.buttons & 1) pendingClick = false;
      if (!benchmarking && !paused && !shop.open && (locked || event.buttons & 1))
        keys.look(
          event.movementX,
          event.movementY,
          settings.sensitivity,
          ui.watching ? 0 : recoil.pitch,
        );
    },
    options,
  );
  window.addEventListener("resize", resize, options);
  canvas.addEventListener(
    "webglcontextlost",
    () => {
      inspection.lost?.();
      ui.lost();
    },
    options,
  );
  try {
    container.append(canvas);
    resize();
    return {
      loaded: combat.loaded,
      configure,
      inspection,
      disposal,
      hardware: () => hardware(renderer),
      resources: combat.resources,
      resetMetrics: () => {
        hideMetrics();
        perf.baseline(latest?.timing);
      },
      inspect: () => ({
        ...perf.report(latest, settings.graphics, canvas),
        fpsLimit: settings.fpsLimit,
        ...combat.workload(),
        ...renderer.info.memory,
        calls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        pingMs: ui.ping() ?? null,
        species: composition(latest?.enemies ?? []),
        sky: skyTime === undefined ? "cycle" : skyTime === 150 * config.targetHz ? "day" : "night",
        callbackMs: callbackMs || null,
        actorMs: actorMs || null,
        submitMs: submitMs || null,
        gpuMs: timer?.read() ?? null,
        fov: camera.fov,
        yaw: input.yaw,
        pitch: keys.pitch,
        viewport: [innerWidth, innerHeight],
        pixelRatio: devicePixelRatio,
        renderScale: renderer.getPixelRatio(),
      }),
      lock,
      sync,
      snapshot,
      suspend,
      dispose,
      ready,
      receipt(result: Receipt) {
        shop.receipt(result);
        if (!paused)
          ui.mixer.play(
            result === "sent" || result === "bought" ? "bought" : "rejected",
            "interface",
            undefined,
            4,
          );
      },
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
