import { config, type Language } from "../../shared/config.ts";
import { accuracy, difficulties, type ProfileView } from "../../shared/protocol.ts";
import { element } from "./element.ts";
import { money, translate } from "./language.ts";

export function date(time: number, language: Language) {
  return new Date(time).toLocaleString(language, { dateStyle: "medium", timeStyle: "short" });
}
function duration(ticks: number) {
  const seconds = Math.floor(ticks / config.targetHz);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export function records(language: Language, profile: ProfileView) {
  const t = translate(language);
  const mode = element<HTMLSelectElement>("recordMode"),
    level = element<HTMLSelectElement>("recordLevel");
  const content = element("personal");
  const priorMode = mode.value || "singleplayer",
    priorLevel = level.value || "normal";
  element("recordsHeading").textContent = t.options[3] ?? "";
  element("levelLabel").textContent = t.difficulty;
  element("modeLabel").textContent = t.mode;
  element("recordsBack").textContent = t.back;
  mode.replaceChildren(
    new Option(t.options[0], "singleplayer"),
    new Option(t.options[1], "cooperative"),
  );
  level.replaceChildren(...difficulties.map((d) => new Option(t[d], d)));
  mode.value = priorMode;
  level.value = priorLevel;
  function show() {
    content.replaceChildren();
    function line(...values: (number | string)[]) {
      const row = document.createElement("div");
      for (const value of values) {
        const cell = document.createElement("span");
        cell.textContent = String(value);
        row.append(cell);
      }
      content.append(row);
    }
    const selected = (r: { mode: string; difficulty: string }) =>
      r.mode === mode.value && r.difficulty === level.value;
    const r = profile.records.find(selected);
    if (!r) {
      content.textContent = t.none;
      return;
    }
    line(t.runs, r.runs);
    line(t.completed, r.completed);
    line(t.reached, r.attempted);
    line("", t.allRuns, t.best);
    for (const [key, title] of [
      ["kills", t.kills],
      ["headshots", t.heads],
      ["damage", t.damage],
      ["earnings", t.earnings],
      ["assists", t.assists],
      ["revives", t.revives],
      ["selfRevives", t.selfRevive],
      ["deaths", t.deaths],
    ] as const)
      line(
        title,
        ...[r.score[key], r.best[key]].map((value) =>
          key === "earnings" ? money(language, value) : value,
        ),
      );
    line(t.accuracy, `${accuracy(r.score)}%`, `${r.bestAccuracy}%`);
    line(t.time, duration(r.ticks), duration(r.longest));
    line(t.recent, t.reached, t.kills);
    for (const item of profile.recent.filter(selected))
      line(date(item.finishedAt, language), item.attempted, item.score.kills);
  }
  mode.onchange = level.onchange = show;
  show();
}
