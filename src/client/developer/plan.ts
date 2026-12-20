import {
  type Custom,
  type Plan,
  type Preset,
  qualities,
  scheduledMs,
  stages,
} from "../../shared/benchmark.ts";
import { ordinarySpecies } from "../../shared/developer.ts";

export const planMarkup = `<section id="plan" hidden>
<h3>Auto Benchmark</h3>
<label>Test<select id="preset"><option value="Quick">Quick Test</option><option value="Standard" selected>Standard Test</option><option value="Extended">Extended Stress Test</option><option>Custom</option></select></label>
<div id="custom" hidden>
<div class="devGrid"><div>
<div class="checks">${qualities.map((q) => `<label><input id="q-${q}" type="checkbox" checked>${q}</label>`).join("")}</div>
<label>Totals (1–7 stages)<input id="totals" value="40,80" maxlength="27"></label>
<label>Bosses per stage<input id="bosses" type="number" min="0" max="8" value="0"></label>
<label>Ordinary<select id="mix">${["mixed", ...ordinarySpecies].map((k) => `<option>${k}</option>`).join("")}</select></label>
<label>Placement<select id="placement"><option>front</option><option>around</option><option>normal</option></select></label>
</div><div>
<label>AI<select id="ai"><option>moving</option><option>frozen</option><option>attacking</option></select></label>
<label>Time<select id="time"><option>day</option><option>night</option></select></label>
<label>Seed<input id="fixedSeed" type="number" min="1" max="2147483646" value="301"></label>
<label>Warm-up (s)<input id="warm" type="number" min="1" max="15" value="5"></label>
<label>Measure (s)<input id="duration" type="number" min="1" max="60" value="10"></label>
</div></div></div>
<p id="schedule"></p><p>Benchmarks keep your FPS limit. Select Unlimited in Settings to measure throughput. Keep this tab visible. The test clears the arena and runs all players on God Mode. Stop returns to Pause.</p>
<details id="machine"><summary>Optional machine labels</summary></details>
<button id="startTest" class="primary">Start Benchmark</button>
</section>`;
export function planForm(panel: HTMLElement, start: (plan: Plan) => void) {
  const field = (id: string) => panel.querySelector<HTMLInputElement>(`#${id}`) as HTMLInputElement;
  function read(): Plan {
    const preset = field("preset").value as Preset;
    if (preset !== "Custom") return { preset };
    return {
      preset,
      custom: {
        graphics: qualities.filter((q) => field(`q-${q}`).checked),
        counts: field("totals")
          .value.split(",")
          .map((n) => (/^\d{1,3}$/.test(n.trim()) ? Number(n) : NaN)),
        bosses: field("bosses").valueAsNumber,
        species: field("mix").value as Custom["species"],
        placement: field("placement").value as Custom["placement"],
        ai: field("ai").value as Custom["ai"],
        seed: field("fixedSeed").valueAsNumber,
        time: field("time").value as Custom["time"],
        warmup: field("warm").valueAsNumber,
        measure: field("duration").valueAsNumber,
      },
    };
  }
  function preview() {
    const plan = read(),
      list = stages(plan),
      first = list[0];
    field("custom").hidden = plan.preset !== "Custom";
    field("startTest").disabled = !first;
    field("schedule").textContent = first
      ? `${list.length} stages · ${scheduledMs(list) / 1000} s + transitions · ${first.warmup} s warm-up + ${first.measure} s measured each · ${list
          .filter((s) => s.graphics === first.graphics)
          .map((s) => s.count)
          .join(" / ")} active`
      : "Select graphics and comma-separated totals of 0–240 including 0–8 Bosses. Warm-up 1–15 s, measure 1–60 s. Max 600 s.";
  }
  field("plan").oninput = preview;
  field("startTest").onclick = () => start(read());
  preview();
}
