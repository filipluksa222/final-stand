import { config } from "../../shared/config.ts";
import type { Frame, Member } from "../../shared/protocol.ts";
import { element } from "./element.ts";
import { translate } from "./language.ts";
import type { Preferences } from "./settings.ts";

function text(id: string, value: string) {
  const node = element(id);
  if (node.textContent !== value) node.textContent = value;
}

export function showRun(frame: Frame, id: string, members: Member[], settings: Preferences) {
  const { run, players } = frame;
  const me = players[id];
  if (!me) return;
  const t = translate(settings.language);
  const other = Object.entries(players).find(([key]) => key !== id)?.[1];
  element("team").hidden = !other;
  if (other) text("team", `${t.team} · ${other.combat.health} ${t.hp}`);
  text("wave", `${t.wave} ${run.wave}`);
  text("remaining", `${t.remaining} ${run.total - run.killed}`);
  text("kills", `${t.kills} ${me.score.kills}`);
  element("transition").hidden = run.phase !== "intermission";
  if (run.phase === "intermission") {
    text("next", `${t.next} ${run.wave + 1} · ${Math.ceil(run.intermission / config.targetHz)} s`);
    const ready = run.ready.includes(id);
    element<HTMLButtonElement>("skip").disabled = ready;
    text("skip", ready ? t.waitingReady : t.skip);
  }
  text("dead", t.dead);
  element("dead").hidden = me.alive || run.phase === "over";
  element("crosshair").hidden = element("weapon").hidden = !me.alive;
  if (run.phase !== "over") return;
  text("outcome", t.over);
  text("dismiss", t.returnMenu);
  const summary = element("summary");
  summary.replaceChildren();
  function row(title: string, value: number | string) {
    const line = document.createElement("div"),
      name = document.createElement("span"),
      score = document.createElement("b");
    name.textContent = title;
    score.textContent = String(value);
    line.className = "stat";
    line.append(name, score);
    summary.append(line);
  }
  row(t.completed, run.completed);
  row(t.reached, run.wave);
  for (const member of members)
    row(`${t.kills} · ${member.name}`, players[member.id]?.score.kills ?? 0);
  for (const [label, key] of [
    [t.total, "kills"],
    [t.heads, "headshots"],
    [t.damage, "damage"],
  ] as const)
    row(
      label,
      Object.values(players).reduce((sum, p) => sum + p.score[key], 0),
    );
  const seconds = Math.floor(run.ticks / config.targetHz);
  row(t.time, `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`);
  const results = element<HTMLDialogElement>("results");
  if (!results.open) results.showModal();
}
