import { effective, weapons } from "../../shared/combat.ts";
import { config } from "../../shared/config.ts";
import {
  type Item,
  inShop,
  type Order,
  quote,
  type Receipt,
  roster,
} from "../../shared/economy.ts";
import {
  bonus,
  categories,
  grenades,
  levelLimit,
  selfRevive,
  throwing,
  types,
  upgrades,
} from "../../shared/equipment.ts";
import { accuracy, type Frame, type Member } from "../../shared/protocol.ts";
import { element } from "./element.ts";
import { translate } from "./language.ts";
import type { Preferences } from "./settings.ts";

export function store(
  settings: Preferences,
  send: (order: Order) => void,
  close: () => void,
  ready: () => void,
) {
  const panel = element("shop"),
    hint = element("shopHint"),
    stats = element("statistics");
  const amount = element<HTMLInputElement>("amountSent"),
    transfer = element<HTMLFormElement>("transfer");
  let other: Member | undefined;
  let signature = "",
    scores = "";
  let available = false;
  function hide() {
    panel.hidden = true;
    element("receipt").textContent = "";
    amount.value = "";
    signature = "";
  }
  function reset() {
    hide();
    scores = "";
    stats.hidden = hint.hidden = true;
  }
  reset();
  element("closeStore").onclick = close;
  element("storeReady").onclick = ready;
  transfer.onsubmit = (event) => {
    event.preventDefault();
    if (other && !panel.hidden)
      send({ type: "send", recipient: other.id, amount: amount.valueAsNumber });
  };
  function update(frame: Frame, id: string, members: Member[]) {
    const me = frame.players[id];
    if (!me) return;
    const t = translate(settings.language);
    const state = me.combat,
      balance = me.balance;
    available = me.alive && inShop(me.state);
    if (!available && !panel.hidden) hide();
    hint.hidden = !available || !panel.hidden || me.canRevive;
    if (!hint.hidden && hint.textContent !== `B · ${t.shop}`) hint.textContent = `B · ${t.shop}`;
    const values = !stats.hidden
      ? JSON.stringify(members.map((m) => frame.players[m.id]?.score))
      : "";
    if (values && values !== scores) {
      scores = values;
      const heading = document.createElement("h2");
      heading.textContent = t.stats;
      const table = document.createElement("table");
      const row = table.insertRow();
      for (const key of [
        "player",
        "kills",
        "damage",
        "assists",
        "revives",
        "earnings",
        "accuracy",
        "deaths",
        "selfRevive",
      ] as const)
        row.insertCell().textContent = t[key];
      for (const member of members) {
        const score = frame.players[member.id]?.score;
        if (!score) continue;
        const row = table.insertRow();
        for (const value of [
          member.name,
          score.kills,
          score.damage,
          score.assists,
          score.revives,
          score.earnings,
          `${accuracy(score)}%`,
          score.deaths,
          score.selfRevives,
        ])
          row.insertCell().textContent = String(value);
      }
      stats.replaceChildren(heading, table);
    }
    if (panel.hidden) return;
    other = members.find((m) => m.id !== id);
    const mate = other && frame.players[other.id];
    const waiting = frame.run.ready.includes(id);
    const next = JSON.stringify([
      state.levels,
      state.grenades,
      state.selfRevive,
      state.weapon,
      state.reserve,
      state.stowed,
      state.health,
      state.armor,
      me.balance,
      mate?.alive,
      frame.run.phase,
      waiting,
    ]);
    if (next === signature) return;
    signature = next;
    element("shopTitle").textContent = `${t.shop} · ${t.live}`;
    element("cash").textContent = `${t.funds}  ${me.balance}`;
    element("closeStore").textContent = `${t.close} [B]`;
    element("primary").textContent = `01 / ${t.primary}`;
    element("supplies").textContent = `02 / ${t.supplies}`;
    element("upgradeTitle").textContent = `03 / ${t.upgrades}`;
    element("ordnance").textContent = `04 / ${t.grenades}`;
    element("soloTitle").hidden = !!other;
    element("soloTitle").textContent = `05 / ${t.selfRevive}`;
    const guns = element("guns"),
      stock = element("stock");
    guns.replaceChildren();
    stock.replaceChildren();
    const primary = state.weapon === "pistol" ? state.stowed?.weapon : state.weapon;
    function offer(list: HTMLElement, item: Item, name: string, detail = "", owned = "") {
      const deal = quote(state, item, !other);
      const button = document.createElement("button"),
        label = document.createElement("span"),
        price = document.createElement("b");
      button.type = "button";
      button.dataset.item = item;
      label.textContent =
        name +
        (deal && (deal.kind === "vital" || deal.kind === "ammo") && deal.quantity
          ? ` +${deal.quantity}`
          : "");
      if (detail) {
        const note = document.createElement("small");
        note.textContent = detail;
        label.append(note);
      }
      price.textContent = deal?.quantity ? String(deal.cost) : owned || "—";
      button.disabled = !deal?.quantity || deal.cost > balance;
      button.onclick = () => send({ type: "buy", item });
      button.append(label, price);
      list.append(button);
    }
    for (const id of roster) {
      if (id === "pistol") continue;
      const w = effective(id, state.levels);
      const replace =
        primary && primary !== id ? ` · ${t.replace} ${t[primary]} · ${t.noSale}` : "";
      offer(
        guns,
        id,
        t[id],
        `${t[w.trigger]} · ${w.pellets > 1 ? `${w.pellets}×` : ""}${w.damage} ${t.damage} · ${w.capacity} ${t.mag} · ${w.rpm} ${t.rpm} · ${Number(w.reloadSeconds.toFixed(2))}s · ${w.range}m${replace}`,
        state.weapon === id ? t.equipped : t.owned,
      );
    }
    for (const slot of [state, state.stowed]) {
      if (slot)
        offer(
          stock,
          `ammo-${slot.weapon}`,
          `${t.ammo} · ${t[slot.weapon]}`,
          `${slot === state ? t.equipped : t.owned} · ${slot.reserve > weapons[slot.weapon].reserve ? slot.reserve : `${slot.reserve} / ${weapons[slot.weapon].reserve}`}`,
        );
    }
    offer(stock, "health", t.health);
    offer(stock, "armor", t.armor);
    const levels = element("upgrades"),
      belt = element("grenades"),
      solo = element("soloStock");
    for (const node of [levels, belt, solo]) node.replaceChildren();
    for (const key of categories) {
      const def = upgrades[key],
        level = state.levels[key],
        current = bonus(state.levels, key),
        suffix = def.percent ? "%" : "";
      const next = level < levelLimit ? ` → +${current + def.step}${suffix}` : "";
      offer(
        levels,
        `upgrade-${key}`,
        `${t[key]} · ${level}/${levelLimit}`,
        `+${current}${suffix}${next}`,
        t.max,
      );
    }
    for (const type of types) {
      const def = grenades[type];
      const effect =
        type === "incendiary"
          ? `/s × ${grenades.incendiary.duration / config.targetHz}s`
          : type === "shock"
            ? ` · ${grenades.shock.stun / config.targetHz}s`
            : "";
      offer(
        belt,
        type,
        `${t[type]} · ${state.grenades[type]}/${throwing.carry}`,
        `${t[`${type}Info`]} · ${def.damage}${effect} · ${def.radius}m`,
        t.max,
      );
    }
    if (!other)
      offer(
        solo,
        "selfRevive",
        t.selfRevive,
        `${t.selfInfo} · ${100 * selfRevive.health}% ${t.hp} · ${selfRevive.protection / config.targetHz}s`,
        t.owned,
      );
    transfer.hidden = !other;
    element("recipient").textContent = `${t.team} · ${other?.name ?? ""}`;
    amount.placeholder = t.amount;
    amount.max = String(me.balance);
    const submit = element<HTMLButtonElement>("send");
    submit.textContent = t.send;
    submit.disabled = !mate?.alive || !me.balance;
    const vote = element<HTMLButtonElement>("storeReady");
    vote.hidden = frame.run.phase !== "intermission";
    vote.disabled = waiting;
    vote.textContent = waiting ? t.waitingReady : t.ready;
  }
  function dispose() {
    reset();
    element("closeStore").onclick = element("storeReady").onclick = null;
    transfer.onsubmit = null;
    element("guns").replaceChildren();
    for (const key of ["stock", "upgrades", "grenades", "soloStock"])
      element(key).replaceChildren();
  }
  return {
    dispose,
    get available() {
      return available;
    },
    get open() {
      return !panel.hidden;
    },
    show() {
      panel.hidden = false;
      panel.scrollTop = 0;
    },
    hide,
    reset,
    update,
    stats(show: boolean) {
      stats.hidden = !show;
      if (!show) scores = "";
    },
    receipt(result: Receipt) {
      if (!panel.hidden) element("receipt").textContent = translate(settings.language)[result];
    },
  };
}
