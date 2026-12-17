import { config } from "../../shared/config.ts";
import { inShop, purchaseLimit, purchases } from "../../shared/economy.ts";
import { enemyHealth, toxicZone } from "../../shared/enemies.ts";
import { accuracy, type Frame, type Member, rescue } from "../../shared/protocol.ts";
import { element } from "./element.ts";
import { money, translate } from "./language.ts";
import type { Preferences } from "./settings.ts";

function text(id: string, value: string) {
  const node = element(id);
  if (node.textContent !== value) node.textContent = value;
}

export function showRun(
  frame: Frame,
  id: string,
  members: Member[],
  settings: Preferences,
  deferResults = false,
) {
  const { run, players } = frame;
  const me = players[id];
  if (!me) return;
  const t = translate(settings.language);
  const other = Object.entries(players).find(([key]) => key !== id)?.[1];
  element("team").hidden = !other;
  const secondsLeft = (ticks: number) => Math.ceil(ticks / config.targetHz);
  if (other) {
    const status = other.alive
      ? `${t.alive} · ${other.combat.health} ${t.hp}`
      : other.life === "downed"
        ? `${t.downed} · ${secondsLeft(other.bleed)} s`
        : t.fallen;
    text("team", `${t.team} · ${status}`);
  }
  text("wave", `${run.bossWave ? t.bossWave : t.wave} ${run.wave}`);
  const boss = frame.enemies.find(
    (e) => e[1] === "boss" && (frame.warningBoss === undefined || frame.warningBoss === e[0]),
  );
  element("bossBar").hidden = !boss;
  if (boss) {
    element("bossBar").dataset.warning = String(!!frame.bossWindup);
    const bar = element<HTMLMeterElement>("bossHealth");
    bar.max = enemyHealth("boss", run.wave, run.difficulty);
    bar.value = boss[5];
    const warning = frame.bossWindup
      ? ` · ${boss[6] === "area" ? t.slam : t.strike} ${(frame.bossWindup / config.targetHz).toFixed(1)} s`
      : "";
    text("bossTitle", `${t.boss} · ${boss[5]}${warning}`);
  }
  const danger = frame.hazards.some(
    (h) => Math.hypot(me.state.x - h.x, me.state.z - h.z) <= toxicZone.radius,
  );
  element("danger").hidden = !me.alive || (!danger && !me.protection && !me.stun);
  text(
    "danger",
    me.stun ? `${t.stunned} · ${secondsLeft(me.stun)} s` : me.protection ? t.protected : t.poison,
  );
  text("remaining", `${t.remaining} ${run.total - run.killed}`);
  text("kills", `${t.kills} ${me.score.kills}`);
  element("transition").hidden = run.phase !== "intermission";
  const shopping = run.shopping?.includes(id);
  const partner = run.shopping?.some((p) => p !== id);
  const breakLeft = secondsLeft(run.intermission);
  const status =
    run.phase !== "intermission"
      ? ""
      : !breakLeft && partner
        ? "Waiting for your teammate to finish shopping..."
        : !breakLeft && shopping
          ? "Finish shopping to start the next wave."
          : run.restarting
            ? `Starting in ${breakLeft} s`
            : [
                shopping ? "Shopping" : "",
                partner
                  ? "Teammate shopping"
                  : other && run.ready.some((p) => p !== id)
                    ? "Teammate ready"
                    : "",
              ]
                .filter(Boolean)
                .join(" · ");
  text("shopWaiting", status);
  text(
    "shopStatus",
    ["Q / E · Change tab", run.phase === "intermission" ? `${breakLeft} s` : "", status]
      .filter(Boolean)
      .join("  |  "),
  );
  if (run.phase === "intermission") {
    text("next", `${t.next} ${run.wave + 1} · ${Math.ceil(run.intermission / config.targetHz)} s`);
    const summary = me.summary;
    text(
      "waveSummary",
      summary
        ? `${t.wave} ${run.completed} · ${t.earnings} ${money(settings.language, summary.earnings)} · ${t.kills} ${summary.kills} · ${t.damage} ${summary.damage} · ${t.assists} ${summary.assists}`
        : "",
    );
    const ready = run.ready.includes(id);
    element<HTMLButtonElement>("skip").disabled = ready;
    text("skip", ready ? t.waitingReady : inShop(me.state) ? t.ready : t.skip);
  }
  element("dead").hidden = (me.alive && !me.canRevive) || run.phase === "over";
  const progress = element<HTMLMeterElement>("revival");
  progress.max = rescue.hold;
  progress.value = me.canRevive ? (other?.revive ?? 0) : me.revive;
  progress.hidden = !me.canRevive && !me.revive;
  const timer = `${!other ? t.selfRevive : me.revive ? t.reviving : t.downed} · ${secondsLeft(me.bleed)} s`;
  text("lifeMessage", me.canRevive ? t.revive : me.life === "downed" ? timer : t.dead);
  element("crosshair").hidden = element("weapon").hidden = !me.alive;
  if (run.phase !== "over" || deferResults) return;
  text("outcome", t.over);
  text("dismiss", t.returnMenu);
  const summary = element("summary");
  summary.replaceChildren();
  function row(title: string, value: number | string) {
    const line = document.createElement("div"),
      name = document.createElement("span"),
      score = document.createElement("b");
    name.textContent = title;
    score.textContent =
      title === t.earnings ? money(settings.language, Number(value)) : String(value);
    line.className = "stat";
    line.append(name, score);
    summary.append(line);
  }
  row(t.completed, run.completed);
  row(t.reached, run.wave);
  for (const member of members)
    row(`${t.kills} · ${member.name}`, players[member.id]?.score.kills ?? 0);
  for (const member of members) {
    const score = players[member.id]?.score;
    if (score) row(`${t.accuracy} · ${member.name}`, `${accuracy(score)}%`);
  }
  if (!other) row(t.selfRevive, me.score.selfRevives);
  row(t.upgrades, `${purchases(me.combat)}/${purchaseLimit}`);
  for (const [label, key] of [
    [t.total, "kills"],
    [t.heads, "headshots"],
    [t.damage, "damage"],
    [t.revives, "revives"],
    [t.deaths, "deaths"],
    [t.assists, "assists"],
    [t.earnings, "earnings"],
  ] as const)
    row(
      label,
      Number(
        Object.values(players)
          .reduce((sum, p) => sum + p.score[key], 0)
          .toFixed(2),
      ),
    );
  const seconds = Math.floor(run.ticks / config.targetHz);
  row(t.time, `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`);
  const results = element<HTMLDialogElement>("results");
  if (!results.open) results.showModal();
}
