import type { Socket } from "socket.io-client";
import type { DevelopmentRequest } from "../../shared/developer.ts";
import type { ClientEvents, ServerEvents, SessionView } from "../../shared/protocol.ts";
import type { Preferences } from "../ui/settings.ts";
import { diagnostics, diagnosticsMarkup } from "./diagnostics.ts";
import type { movementLab } from "./lab.ts";
import { planForm, planMarkup } from "./plan.ts";
import { reports, reportsMarkup } from "./reports.ts";
import { type Game, runBenchmark } from "./runner.ts";
import { spawner, spawnerMarkup } from "./spawner.ts";

export function developerPanel(
  socket: Socket<ServerEvents, ClientEvents>,
  settings: Preferences,
  game: () => Game | undefined,
) {
  const panel = document.createElement("dialog");
  panel.id = "developer";
  panel.innerHTML = `<h2>Developer Tools</h2>
  <p id="devStatus" role="status"></p>
  <nav class="devTabs"><button data-page="manual">Enemy Spawner</button><button data-page="diagnostics">Live Diagnostics</button><button data-page="movement"></button><button data-page="plan">Auto Benchmark</button><button data-page="reports">Reports &amp; Export</button></nav>
  <fieldset><div id="manual">${spawnerMarkup}</div><section id="movement" hidden></section>${planMarkup}${diagnosticsMarkup}${reportsMarkup}</fieldset>
  <div class="devPair"><button id="returnAdmin">Admin Area</button><button id="returnPause">Back to Pause</button></div>`;
  const button = document.createElement("button");
  button.textContent = "Developer Tools";
  button.id = "developerEntry";
  const get = <T extends HTMLElement = HTMLElement>(id: string) =>
    panel.querySelector<T>(`#${id}`) as T;
  const field = panel.querySelector("fieldset") as HTMLFieldSetElement;
  const status = get("devStatus");
  const indicator = document.createElement("div");
  indicator.id = "devIndicator";
  indicator.textContent = "Development session";
  let view: SessionView | undefined;
  const warning =
    "Development Session — progress, saves, statistics and leaderboard results from this test session will not be recorded.";
  const output = reports(panel),
    live = diagnostics(panel, game);
  let lab: ReturnType<typeof movementLab> | undefined;
  let authorized = false;
  async function loadLab() {
    if (!lab) {
      const { movementLab } = await import("./lab.ts");
      if (!authorized || !panel.open || view?.phase !== "paused" || get("movement").hidden) return;
      lab ??= movementLab(panel, settings, game);
    }
    lab.refresh();
  }
  let pendingReport = false;
  get("returnAdmin").onclick = () => {
    panel.close();
    document.querySelector<HTMLDialogElement>("#adminPanel")?.showModal();
  };
  get("returnPause").onclick = () => {
    panel.close();
    document.querySelector<HTMLDialogElement>("#adminPanel")?.close();
  };
  let runner: ReturnType<typeof runBenchmark> | undefined;
  const tabs = panel.querySelectorAll<HTMLButtonElement>("[data-page]");
  function select(name: string) {
    if (name === "movement")
      void loadLab().catch(() => {
        status.textContent =
          settings.language === "hr" ? "Laboratorij nije dostupan" : "Movement Lab unavailable";
      });
    else lab?.closePreview();
    if (name === "diagnostics") live.refresh();
    tabs.forEach((tab) => {
      const active = tab.dataset.page === name;
      tab.setAttribute("aria-pressed", String(active));
      get(tab.dataset.page ?? "").hidden = !active;
    });
  }
  tabs.forEach((tab) => {
    tab.onclick = () => select(tab.dataset.page ?? "");
  });
  select("manual");
  planForm(panel, (plan) => send({ type: "benchmark", plan }));
  function send(operation: DevelopmentRequest["operation"]) {
    if (runner || !socket.connected || field.disabled || view?.phase !== "paused") return;
    if (!view.development && !confirm(warning)) return;
    if (operation.type === "benchmark") {
      const active = game();
      if (!active) return;
      runner = runBenchmark(
        socket,
        active,
        settings,
        operation.plan,
        view,
        output.labels(),
        (report) => {
          runner = undefined;
          status.textContent = report.error ?? "Benchmark completed.";
          live.resume();
          output.show(report);
          select("reports");
          pendingReport = true;
          if (view?.phase === "paused" && view.development?.stage === undefined) {
            pendingReport = false;
            button.click();
          }
        },
      );
    }
    field.disabled = true;
    status.textContent = "Waiting for server…";
    const { sessionId, round } = view.snapshot;
    socket.emit("develop", { sessionId, round, operation });
  }
  const refresh = spawner(panel, send);
  socket.on("developmentResult", (result) => {
    field.disabled = false;
    status.textContent = result.message;
    if (!result.ok) runner?.finish(result.message);
  });
  socket.on("session", (next) => {
    if (
      view &&
      (view.snapshot.sessionId !== next.snapshot.sessionId ||
        view.host !== next.host ||
        next.phase === "ended" ||
        next.phase === "reconnecting")
    ) {
      lab?.reset();
      authorized = false;
    }
    view = next;
    if (next.phase === "running" && authorized && !runner && next.development?.stage === undefined)
      lab?.resume();
    else lab?.suspend();
    if (panel.open) refresh(next);
    if (next.cheated && next.phase !== "ended") document.body.append(indicator);
    else indicator.remove();
    if (next.phase !== "paused" || next.development?.stage !== undefined) panel.close();
    if (next.phase !== "running" || runner) live.hide();

    if (runner) queueMicrotask(() => void runner?.sync(next));
  });
  socket.on("adminAccess", (access) => {
    if (access === "authorized" && view?.phase === "paused") authorized = true;
    if (access === "authorized" && pendingReport && view?.phase === "paused" && !runner) {
      pendingReport = false;
      queueMicrotask(() => button.click());
    }
  });
  button.onclick = () => {
    if (view?.phase !== "paused" || view.development?.stage !== undefined) return;
    if (!authorized) return;
    const tab = panel.querySelector('[data-page="movement"]') as HTMLButtonElement;
    tab.textContent = settings.language === "hr" ? "Laboratorij kretanja" : "Player Movement Lab";
    refresh(view);
    document.body.append(panel);
    if (!status.textContent)
      status.textContent = view?.development
        ? "Development session"
        : "Read-only until first change · Test changes disable saves and records.";
    panel.showModal();
    if (!get("movement").hidden) select("movement");
    if (!get("diagnostics").hidden) live.refresh();
  };
  get("playerTesting").onclick = () => get("returnAdmin").click();
  if (import.meta.env.DEV) {
    const link = document.createElement("a");
    link.href = "/tests/enemies.html";
    link.target = "_blank";
    link.rel = "noopener";
    link.textContent = "Elite studio · isolated rendering only";
    get("manual").append(link);
  }
  for (const value of ["day", "night"] as const)
    get(value).onclick = () => send({ type: "time", value });
  function reset() {
    panel.close();
    authorized = false;
    lab?.reset();
    panel.remove();
    indicator.remove();
    field.disabled = false;
    status.textContent = "";
    view = undefined;
    runner?.finish("Disconnected or session ended");
    live.reset();
  }
  return { button, reset };
}
