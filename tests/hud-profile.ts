import { createHash } from "node:crypto";
import type { Page } from "@playwright/test";
import { build } from "vite";
import type { Frame } from "../src/shared/protocol.ts";

// Insert counters only in a disposable production-mode build. Fail on source drift.
export async function profileBuild(outDir: string) {
  await build({
    logLevel: "error",
    build: { outDir },
    plugins: [
      {
        name: "hud-probe",
        enforce: "pre",
        transform(source, id) {
          function replace(anchor: string, value: string) {
            if (!source.includes(anchor)) throw Error(`Missing probe point: ${anchor}`);
            source = source.replace(anchor, value);
          }
          function time(call: string, name: string) {
            replace(
              call,
              `{const start = performance.now(); ${call} window.probe.${name} += performance.now() - start;}`,
            );
          }
          if (id.endsWith("/rendering/loot.ts")) {
            replace("import { trace }", "import { trace as originalTrace }");
            source += `
            function trace(...args) {
              const start = performance.now();
              const result = originalTrace(...args);
              window.probe.trace += performance.now() - start;
              window.probe.rays++;
              return result;
            }`;
            replace(
              "if (!frame.loot.length) return;",
              "window.probe.split = performance.now(); if (!frame.loot.length) return;",
            );
          } else if (id.endsWith("/rendering/combat.ts")) {
            time("loot.apply(frame, local, reset);", "apply");
            replace(
              "loot.draw(camera, dt);",
              `{
            const start = performance.now();
            loot.draw(camera, dt);
            window.probe.clocks += window.probe.split - start;
            window.probe.labels += performance.now() - window.probe.split;
          }`,
            );
          } else if (id.endsWith("/rendering/walkers.ts")) {
            time("ground.apply(frame, reset);", "ground");
          } else if (id.endsWith("/game/session.ts")) {
            replace(
              "const distance = follow(",
              "window.probe.step?.(root.position, aim, latest, local, apply); const distance = follow(",
            );
            replace(
              "combat.draw(camera, dt);\n    renderer.render(scene, camera);",
              `combat.draw(camera, dt);
            const startRender = performance.now();
            renderer.render(scene, camera);
            window.probe.render += performance.now() - startRender;`,
            );
          } else return;
          return source;
        },
      },
    ],
  });
}

const counters = {
  apply: 0,
  clocks: 0,
  labels: 0,
  trace: 0,
  rays: 0,
  render: 0,
  ground: 0,
  mutations: 0,
};

export async function profileHud(page: Page, high: boolean, load: number) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Performance.enable");
  const browserCosts = async () => {
    const { metrics } = await cdp.send("Performance.getMetrics");
    return Object.fromEntries(metrics.map((m) => [m.name, m.value * 1000]));
  };
  const warmup = 12,
    length = 16;
  for (const scene of high ? ["move"] : ["still", "move", "turn", "collect", "empty"]) {
    const confirmed: Frame = await page
      .locator("#game canvas")
      .evaluate((el) => Reflect.get(el, "snapshot").confirmed);
    if (
      confirmed.enemies.length !== load ||
      confirmed.loot.length !== 24 ||
      !confirmed.hazards.length ||
      !confirmed.fires.length ||
      !Object.values(confirmed.players).every(
        (p) => p.chain?.count === 15 && Object.keys(p.combat.effects ?? {}).length === 7,
      )
    )
      throw Error("Unexpected horde workload");
    const before = await browserCosts();
    const { rows, placement } = await page.evaluate(
      async ({ scene, counters, length, warmup }) => {
        const probe = Reflect.get(window, "probe");
        const observer = new MutationObserver((records) => {
          probe.mutations += records.length;
        });
        for (const node of document.querySelectorAll("#lootLabels,#powers,#chainBonus,#pickup"))
          observer.observe(node, {
            subtree: true,
            childList: true,
            attributes: true,
            characterData: true,
          });

        let i = 0;
        probe.step = (
          position: { x: number },
          aim: { yaw: number },
          frame: Frame,
          owner: string,
          apply: (next: Frame) => void,
        ) => {
          if (scene === "move") position.x += 2 * Math.sin((i * Math.PI) / 8);
          if (scene === "turn") aim.yaw += 1.4 * Math.sin((i * Math.PI) / 4);
          if (scene === "collect" || (scene === "empty" && i === 0)) {
            const next: Frame = {
              ...frame,
              shots: [],
              pickups: [],
              loot: frame.loot.slice(),
              players: { ...frame.players },
            };
            const player = frame.players[owner];
            if (!player) throw Error("Missing local player");
            const effects = { ...player.combat.effects };
            for (const key of Object.keys(effects) as (keyof typeof effects)[])
              effects[key] = (effects[key] ?? 0) - 1;
            next.players[owner] = {
              ...player,
              combat: { ...player.combat, effects: scene === "empty" ? undefined : effects },
              chain:
                scene !== "empty" && player.chain
                  ? { ...player.chain, remaining: player.chain.remaining - 1 }
                  : undefined,
            };
            if (scene === "empty") {
              next.loot = [];
            } else {
              const index = i % next.loot.length;
              const item = next.loot[index];
              if (!item) throw Error("No loot");
              next.pickups = [{ owner, type: item.type, amount: 1 }];
              next.loot[index] = {
                ...item,
                id: 10000 + i,
                type: next.loot[(index + 1) % next.loot.length]?.type ?? "ammo",
              };
            }
            apply(next);
          }
          i++;
        };
        const frame = () => new Promise<number>((resolve) => probe.raf(resolve));
        const samples = [];
        const placement: string[][] = [];
        let last = await frame();
        for (let n = -warmup; n < length * 3; n++) {
          Object.assign(probe, counters);
          probe.callbacks.length = 0;
          const now = await frame();
          const { apply, clocks, labels, trace, rays, render, ground, mutations } = probe;
          if (n >= 0) {
            if (!probe.callbacks.length || !Number.isFinite(labels))
              throw Error("Missing HUD sample");
            const visible = Array.from(
              document.querySelectorAll<HTMLElement>("#lootLabels > div:not([hidden])"),
              (el) => el.dataset.kind + el.style.transform,
            );
            placement.push(visible);
            samples.push({
              interval: now - last,
              callback: (probe.callbacks as number[]).reduce((a, b) => a + b, 0),
              render,
              hud: apply + clocks + labels,
              apply,
              clocks,
              projection: labels - trace,
              trace,
              rays,
              ground,
              mutations,
              visible: visible.length,
            });
          }
          last = now;
        }
        observer.disconnect();
        delete probe.step;
        return { rows: samples, placement };
      },
      { scene, counters, length, warmup },
    );
    const after = await browserCosts();
    const keys = Object.keys(rows[0] ?? {}) as (keyof (typeof rows)[number])[];
    const summary = Object.fromEntries(
      keys.map((key) => {
        const values = rows.map((row) => row[key]).sort((a, b) => a - b);
        return [
          key,
          [
            values.reduce((a, b) => a + b, 0) / values.length,
            values[Math.ceil(values.length * 0.95) - 1] ?? 0,
          ].map((n) => +n.toFixed(4)),
        ];
      }),
    );
    const windows = [0, length, length * 2].map((start) => {
      const sample = rows.slice(start, start + length);
      return (["callback", "hud"] as const).map(
        (key) => sample.reduce((a, b) => a + b[key], 0) / length,
      );
    });
    const costs = ["LayoutDuration", "RecalcStyleDuration"].map(
      (k) => ((after[k] ?? 0) - (before[k] ?? 0)) / (rows.length + warmup + 1),
    );
    console.log(
      JSON.stringify({
        scene,
        summary,
        placement: createHash("sha256").update(JSON.stringify(placement)).digest("hex"),
        windows,
        costs,
        metrics: await page.locator("#game canvas").evaluate((el) => Reflect.get(el, "metrics")),
      }),
    );
  }
  await cdp.detach();
}
