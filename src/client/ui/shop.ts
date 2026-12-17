import { effective, maximum, slots } from "../../shared/combat.ts";
import { config } from "../../shared/config.ts";
import {
  bulkLimit,
  type Item,
  inShop,
  type Order,
  price,
  purchaseLimit,
  purchases,
  quote,
  type Receipt,
  roster,
  unlock,
} from "../../shared/economy.ts";
import {
  carryLimit,
  categories,
  grenades,
  levelLimit,
  prerequisite,
  reserveTrack,
  selfRevive,
  types,
  upgrades,
} from "../../shared/equipment.ts";
import { accuracy, type Frame, type Member } from "../../shared/protocol.ts";
import { element } from "./element.ts";
import { money, translate } from "./language.ts";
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
  let latest: { frame: Frame; id: string; members: Member[] } | undefined;
  const tabOrder = ["primary", "ammo", "tier1", "tier2", "equipment", "vitals"] as const;
  let tab: (typeof tabOrder)[number] = "primary";
  function select(key: typeof tab) {
    tab = key;
    if (latest) update(latest.frame, latest.id, latest.members);
  }
  function cycle(step: number) {
    const next = tabOrder[(tabOrder.indexOf(tab) + step + tabOrder.length) % tabOrder.length];
    if (next) select(next);
  }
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
    latest = { frame, id, members };
    const me = frame.players[id];
    if (!me) return;
    const t = translate(settings.language);
    const state = me.combat,
      balance = me.balance;
    available = me.alive && !me.stun && inShop(me.state);
    if (!available && !panel.hidden) hide();
    hint.hidden = !available || !panel.hidden || me.canRevive;
    if (!hint.hidden && hint.textContent !== `B · ${t.shop}`) hint.textContent = `B · ${t.shop}`;
    const values = !stats.hidden
      ? JSON.stringify(
          members.map((m) => {
            const p = frame.players[m.id];
            return p && [p.score, purchases(p.combat)];
          }),
        )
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
        "upgrades",
      ] as const)
        row.insertCell().textContent = t[key];
      for (const member of members) {
        const player = frame.players[member.id];
        if (!player) continue;
        const score = player.score;
        const row = table.insertRow();
        for (const value of [
          member.name,
          score.kills,
          score.damage,
          score.assists,
          score.revives,
          money(settings.language, score.earnings),
          `${accuracy(score)}%`,
          score.deaths,
          score.selfRevives,
          `${purchases(player.combat)}/${purchaseLimit}`,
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
      settings.language,
      state.levels,
      state.reserveLevels,
      state.grenades,
      state.selfRevive,
      state.weapon,
      state.magazine,
      state.reserve,
      state.stowed,
      state.locker,
      !!state.switching,
      state.health,
      state.armor,
      me.balance,
      mate?.alive,
      frame.run.phase,
      frame.run.wave,
      frame.run.difficulty,
      waiting,
      tab,
    ]);
    if (next === signature) return;
    signature = next;
    const market = frame.run,
      active = market.phase === "active";
    const eur = (value: number) => money(settings.language, value);
    element("shopTitle").textContent = active ? `${t.shop} · ${t.live} +25%` : t.shop;
    element("cash").textContent = `${t.funds}  ${eur(balance)}`;
    element("closeStore").textContent = `${t.close} [B]`;
    const tabs = element("shopTabs"),
      catalog = element("catalog");
    if (tabs.lang !== settings.language) {
      tabs.lang = settings.language;
      tabs.replaceChildren();
      for (const key of tabOrder) {
        const button = document.createElement("button");
        button.dataset.tab = key;
        button.textContent = t[key];
        button.onclick = () => select(key);
        tabs.append(button);
      }
    }
    for (const button of tabs.querySelectorAll("button"))
      button.setAttribute("aria-pressed", String(button.dataset.tab === tab));
    const progress = `${t.upgrades} · ${purchases(state)}/${purchaseLimit}`;
    element("shopInfo").textContent =
      tab === "tier2" ? `${progress} · ${t.breakOnly}` : tab === "tier1" ? progress : "";
    catalog.replaceChildren();
    function offer(item: Item, name: string, detail = "", fallback = "—", bulk = 0) {
      const row = document.createElement("div"),
        button = document.createElement("button"),
        label = document.createElement("span"),
        note = document.createElement("small"),
        amount = document.createElement("b");
      row.className = "offer";
      button.type = "button";
      button.dataset.item = item;

      const deal = (n: number) => quote(state, item, !other, market, n);
      let count = 1;
      function display() {
        const q = deal(count);
        const quantity =
          q && (q.kind === "vital" || q.kind === "ammo" || q.kind === "grenade") && q.quantity
            ? ` +${q.quantity}`
            : "";
        label.textContent = name + quantity;
        note.textContent = detail;
        if (detail) label.append(note);
        amount.textContent = q?.quantity
          ? q.kind === "primary" && q.slot
            ? t.equipAction
            : eur(q.cost)
          : fallback;
        button.disabled = !q?.quantity || q.cost > balance;
      }
      if (bulk > 1) {
        const select = document.createElement("select");
        select.setAttribute("aria-label", `${t.countLabel} · ${name}`);
        for (let i = 1; i <= Math.min(bulk, bulkLimit); i++) {
          const q = deal(i);
          if (!q || q.cost > balance) break;
          select.add(new Option(`× ${i}`, String(i)));
        }
        if (select.length > 1) {
          select.onchange = () => {
            count = Number(select.value);
            display();
          };
          row.append(select);
        }
      }
      display();
      button.onclick = () => send({ type: "buy", item, ...(count > 1 ? { count } : {}) });
      button.append(label, amount);
      row.append(button);
      catalog.append(row);
    }
    const owned = slots(state);
    if (tab === "primary")
      for (const weapon of roster) {
        const w = effective(weapon, state.levels, state.reserveLevels?.[weapon]),
          slot = owned.find((s) => s.weapon === weapon);
        const wave = unlock(weapon, market.difficulty);
        const locked = !slot && market.wave + Number(!active) < wave;
        const status = slot === state ? t.equipped : slot ? t.owned : locked ? t.locked : "";
        const stats = `${t[w.trigger]} · ${w.pellets > 1 ? `${w.pellets}×` : ""}${Number(w.damage.toFixed(2))} ${t.damage} · ${w.capacity} ${t.mag} · ${w.rpm} ${t.rpm} · ${Number(w.reloadSeconds.toFixed(2))}s · ${w.range}m`;
        offer(
          weapon,
          `${t[weapon]}${status ? ` · ${status}` : ""}`,
          `${t.wave} ${wave} · ${stats}${slot ? ` · ${slot.magazine}/${slot.reserve}` : ""}`,
          slot ? status : eur(price(w.price, market)),
        );
      }
    if (tab === "ammo")
      for (const slot of owned) {
        const weapon = slot.weapon,
          w = effective(weapon, state.levels, state.reserveLevels?.[weapon]);
        offer(
          `ammo-${weapon}`,
          t[weapon],
          `${slot === state ? t.equipped : t.owned} · ${slot.reserve}/${Math.max(w.reserve, slot.reserve)} · ×1 = ${w.capacity}`,
          t.max,
          Math.ceil((w.reserve - slot.reserve) / w.capacity),
        );
      }
    if (tab === "vitals")
      for (const item of ["health", "armor"] as const)
        offer(item, t[item], `${state[item]}/${maximum(state.levels)[item]}`, t.max);
    if (tab === "tier1" || tab === "tier2") {
      for (const key of categories) {
        const required = prerequisite(key);
        if (!!required !== (tab === "tier2")) continue;
        const level = state.levels[key] ?? 0,
          def = upgrades[key];
        const value = (n: number) =>
          `${def.step > 0 ? "+" : ""}${def.step * n}${def.percent ? "%" : ""}`;
        const details = `${value(level)}${level < levelLimit ? ` → ${value(level + 1)}` : ""}${required ? ` · ${t.requires} ${t[required]} V` : ""}`;
        offer(
          `upgrade-${key}`,
          `${t[key]} · ${level}/5`,
          details,
          level === levelLimit
            ? t.max
            : `${t.locked} · ${eur(price(def.price * 1.5 ** level, market))}`,
        );
      }
      if (tab === "tier1")
        for (const { weapon } of owned) {
          const level = state.reserveLevels?.[weapon] ?? 0;
          offer(
            `reserve-${weapon}`,
            `${t.reserveAmmo} · ${t[weapon]} · ${level}/5`,
            `+${reserveTrack.step * level}%${level < levelLimit ? ` → +${reserveTrack.step * (level + 1)}%` : ""}`,
            t.max,
          );
        }
    }
    if (tab === "equipment") {
      const limit = carryLimit(state.levels);
      for (const type of types) {
        const def = grenades[type],
          current = state.grenades[type];
        const effect =
          type === "incendiary"
            ? `/s × ${grenades.incendiary.duration / config.targetHz}s`
            : type === "shock"
              ? ` · ${grenades.shock.stun / config.targetHz}s`
              : "";
        offer(
          type,
          `${t[type]} · ${current}/${limit}`,
          `${t[`${type}Info`]} · ${def.damage}${effect} · ${def.radius}m`,
          t.max,
          limit - current,
        );
      }
      if (!other)
        offer(
          "selfRevive",
          t.selfRevive,
          `${t.selfInfo} · ${selfRevive.delay / config.targetHz}s → ${100 * selfRevive.health}% ${t.hp} · ${t.protected} ${selfRevive.protection / config.targetHz}s`,
          t.owned,
        );
    }
    transfer.hidden = !other;
    element("recipient").textContent = `${t.team} · ${other?.name ?? ""}`;
    amount.placeholder = `${t.amount} (€)`;
    amount.max = String(me.balance);
    const submit = element<HTMLButtonElement>("send");
    submit.textContent = `${t.send} €`;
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
    element("catalog").replaceChildren();
    element("shopTabs").replaceChildren();
    element("shopTabs").lang = "";
    latest = undefined;
  }
  return {
    cycle,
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
