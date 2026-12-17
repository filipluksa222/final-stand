import { Matrix4, type PerspectiveCamera, Vector3 } from "three";
import { trace } from "../../shared/aim.ts";
import { type ChainView, chainCall, chainCalls } from "../../shared/chains.ts";
import { config } from "../../shared/config.ts";
import { drops, durations, isPower, type Loot, powers } from "../../shared/equipment.ts";
import type { Frame } from "../../shared/protocol.ts";
import { type Solid, world } from "../../shared/world.ts";
import { element } from "../ui/element.ts";
import { money } from "../ui/language.ts";

export const identity = {
  ammo: ["AMMO", "III", 0x79ceff],
  health: ["HEALTH", "✚", 0xff6474],
  money: ["MONEY", "€", 0x66edaa],
  armor: ["ARMOR PACK", "⬟", 0x9eaaff],
  grenade: ["GRENADE PACK", "●", 0xccef82],
  largeAmmo: ["LARGE AMMO CRATE", "▥", 0xffc971],
  medical: ["MEDICAL CRATE", "✚", 0xffaebf],
  adrenaline: ["ADRENALINE", "ϟ", 0xffdd52],
  doubleCash: ["DOUBLE CASH", "€²", 0x62ffc8],
  rapidFire: ["RAPID FIRE", "»", 0xff9856],
  unlimitedAmmo: ["UNLIMITED AMMO", "∞", 0x76ecff],
  instantReload: ["INSTANT RELOAD", "↻", 0xb9f470],
  damageBoost: ["DAMAGE BOOST", "▲", 0xff82dd],
  instantKill: ["INSTANT KILL", "☠", 0xe5b7ff],
} as const satisfies Record<Loot["type"], [string, string, number]>;

function show(el: HTMLElement, visible: boolean) {
  if (el.hidden === visible) el.hidden = !visible;
}
function text(el: HTMLElement, value: string) {
  if (el.textContent !== value) el.textContent = value;
}
function row(parent: HTMLElement) {
  const el = document.createElement("div");
  el.hidden = true;
  parent.append(el);
  return el;
}
function color(n: number) {
  return `#${n.toString(16).padStart(6, "0")}`;
}
// Keep progress at render precision, but format text only at visible boundaries.
function timer(row: HTMLElement, label = row) {
  let progress = -1,
    tenths = -1,
    prefix = "";
  return (ticks: number, full: number, title = "") => {
    const fraction = Math.max(0, ticks / full);
    if (progress !== fraction) {
      progress = fraction;
      row.style.setProperty("--time", String(progress));
    }
    const value = Math.ceil((Math.max(0, ticks) * 10) / config.targetHz);
    if (value !== tenths || prefix !== title) {
      tenths = value;
      prefix = title;
      label.textContent = `${prefix}${(tenths / 10).toFixed(1)}s`;
    }
  };
}

export function lootHud() {
  const root = element("lootLabels"),
    list = element("powers"),
    toast = element("pickup"),
    chain = element("chainBonus");
  const labels = Array.from({ length: drops.limit }, () => row(root));
  const bars = powers.map((key) => {
    const [name, icon, tint] = identity[key];
    const el = row(list);
    el.style.color = color(tint);
    const time = document.createElement("span");
    time.className = "powerClock";
    el.append(`${icon}  ${name}`, time);
    return { el, key, update: timer(el, time) };
  });
  const updateChain = timer(chain);
  let reward: ChainView | undefined,
    title = "";
  const point = new Vector3();
  const candidates: Solid[] = [];
  function covered(origin: Vector3, item: Loot) {
    // Only solids touching the segment's XZ bounds can block it. Keep the
    // exact 3D test for walls, rocks, trunks and raised cover.
    const minX = Math.min(origin.x, item.x),
      maxX = Math.max(origin.x, item.x);
    const minZ = Math.min(origin.z, item.z),
      maxZ = Math.max(origin.z, item.z);
    candidates.length = 0;
    for (const s of world) {
      if (
        s.x + s.width / 2 < minX ||
        s.x - s.width / 2 > maxX ||
        s.z + s.depth / 2 < minZ ||
        s.z - s.depth / 2 > maxZ
      )
        continue;
      candidates.push(s);
    }
    return (
      candidates.length > 0 &&
      trace(
        origin,
        { x: item.x - origin.x, y: 0.6 - origin.y, z: item.z - origin.z },
        1,
        [],
        candidates,
      ).distance < 1
    );
  }

  const view = new Matrix4(),
    projection = new Matrix4();
  let width = 0,
    height = 0,
    dirty = true;
  // Reuse screen-space slots. Give nearby loot priority where labels overlap.
  const sorted = labels.map((el, index) => ({ el, index, distance: 0, x: 0, y: 0, half: 0 }));
  const placed: typeof sorted = [];
  const grants = new Map<string, number>();
  const acquired = new Set<string>();
  let frame: Frame | undefined,
    id = "",
    elapsed = 0,
    lifetime = 0;
  function clear() {
    frame = undefined;
    grants.clear();
    acquired.clear();
    lifetime = 0;
    for (const el of labels) show(el, false);
    for (const { el } of bars) show(el, false);
    show(toast, false);
    show(chain, false);
  }
  function apply(next: Frame, local: string, reset: boolean) {
    if (reset) clear();
    // Recheck positions and label widths even if a restored view reuses IDs.
    dirty ||=
      frame?.loot.length !== next.loot.length ||
      next.loot.some((item, i) => {
        const old = frame?.loot[i];
        return (
          item.id !== old?.id || item.x !== old.x || item.z !== old.z || item.type !== old.type
        );
      });
    frame = next;
    id = local;
    elapsed = 0;
    for (const [i, el] of labels.entries()) {
      const item = next.loot[i];
      if (!item) {
        show(el, false);
        continue;
      }
      if (el.dataset.kind !== item.type) {
        const [name, icon, tint] = identity[item.type];
        el.dataset.kind = item.type;
        el.className = isPower(item.type) ? "rare" : "";
        el.style.color = color(tint);
        text(el, `${icon} ${name}`);
      }
    }
    if (reset) return;
    let changed = false;
    for (const p of next.pickups ?? []) {
      if (p.owner !== id) continue;
      changed = true;
      if (isPower(p.type)) {
        acquired.add(identity[p.type][0]);
        continue;
      }
      const unit = p.grenade
        ? `${p.grenade.toUpperCase()} GRENADE`
        : p.type === "money"
          ? "€"
          : p.type === "armor"
            ? "ARMOR"
            : p.type === "medical" || p.type === "health"
              ? "HP"
              : "AMMO";
      grants.set(unit, (grants.get(unit) ?? 0) + p.amount);
    }
    if (changed) {
      const lines = Array.from(
        grants,
        ([unit, n]) => `+${unit === "€" ? money("en", n) : `${n} ${unit}`}`,
      );
      if (acquired.size) lines.unshift(`POWER-UP ACQUIRED · ${[...acquired].join(" · ")}`);
      text(toast, lines.join("\n"));
      show(toast, true);
      lifetime = 2;
    }
  }
  function draw(camera: PerspectiveCamera, dt: number) {
    if (!frame) return;
    if (lifetime > 0) lifetime -= dt;
    if (!toast.hidden && lifetime <= 0) {
      grants.clear();
      acquired.clear();
      show(toast, false);
    }
    // Extrapolate at most two snapshot intervals, never expire a grant locally.
    elapsed = frame.run.phase === "active" ? Math.min(elapsed + dt, 2 / config.snapshotHz) : 0;
    const ticks = elapsed * config.targetHz;
    const own = frame.players[id];
    const observed = own?.life === "dead" ? Object.values(frame.players).find((p) => p.alive) : own;
    for (const { key, el, update } of bars) {
      const left = observed?.combat.effects?.[key];
      show(el, !!left);
      if (left) update(left - ticks, durations[key]);
    }
    const c = observed?.chain;
    show(chain, !!c);
    if (c) {
      if (reward?.count !== c.count || reward.total !== c.total || reward.paid !== c.paid) {
        const call = chainCall(c.count);
        title = call
          ? `${chainCalls[call]} x${c.count}\n${money("en", c.total)} TOTAL   ·   +${money("en", c.paid)} LAST   ·   `
          : "";
        reward = c;
      }
      updateChain(c.remaining - ticks, c.window, title);
    }
    if (!frame.loot.length) return;
    camera.updateMatrixWorld();
    if (
      !dirty &&
      width === innerWidth &&
      height === innerHeight &&
      view.equals(camera.matrixWorld) &&
      projection.equals(camera.projectionMatrix)
    )
      return;
    view.copy(camera.matrixWorld);
    projection.copy(camera.projectionMatrix);
    width = innerWidth;
    height = innerHeight;
    dirty = false;
    const origin = camera.position;
    for (const slot of sorted) {
      const item = frame.loot[slot.index];
      slot.distance = item ? Math.hypot(item.x - origin.x, item.z - origin.z) : Infinity;
    }
    sorted.sort((a, b) => a.distance - b.distance || a.index - b.index);
    placed.length = 0;
    const size = Math.min(16, Math.max(12, height * 0.0165));
    const line = Math.ceil(size * 1.3) + 9;
    for (const slot of sorted) {
      const { index, el, distance } = slot;
      const item = frame.loot[index];
      if (!item) continue;
      point.set(item.x, 0.98, item.z).project(camera);
      if (
        distance > 18 ||
        Math.abs(point.z) > 1 ||
        Math.abs(point.x) > 1 ||
        Math.abs(point.y) > 1
      ) {
        show(el, false);
        continue;
      }
      slot.half = 20 + identity[item.type][0].length * size * 0.34;
      slot.x = Math.round(((1 + point.x) * width) / 2);
      slot.y = Math.round(((1 - point.y) * height) / 2);
      let visible = false;
      for (let attempt = 0; attempt < 3; attempt++, slot.y -= line) {
        if (
          Math.abs(slot.x - width / 2) < slot.half + 20 &&
          Math.abs(slot.y - line / 2 - height / 2) < line + 10
        )
          slot.y = Math.floor(height / 2 - line);
        if (slot.y < line || slot.x < slot.half || slot.x > width - slot.half) break;
        if (
          !placed.some(
            (p) => Math.abs(p.x - slot.x) < p.half + slot.half && Math.abs(p.y - slot.y) < line,
          )
        ) {
          // A covered item never reserves a slot. Trace only after finding a fit.
          visible = !covered(origin, item);
          break;
        }
      }
      show(el, visible);
      if (visible) {
        placed.push(slot);
        el.style.transform = `translate(${slot.x}px,${slot.y}px) translate(-50%,-100%)`;
      }
    }
  }
  return {
    apply,
    draw,
    clear,
    dispose() {
      clear();
      root.replaceChildren();
      list.replaceChildren();
    },
  };
}
