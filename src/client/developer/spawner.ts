import {
  composition,
  type Operation,
  ordinarySpecies,
  type Placement,
  type Species,
  testCapacity,
  testDefaults,
} from "../../shared/developer.ts";
import type { SessionView } from "../../shared/protocol.ts";
export const spawnerMarkup = `
<div id="testCount"></div>
<div class="devGrid">
<section><h3>Enemy Spawner</h3>
<label>Species<select id="species"><option value="mixed">Mixed Horde</option></select></label>
<label>Placement<select id="site"><option value="front">In front of player</option><option value="around">Around player</option><option value="normal">Normal spawn sites</option></select></label>
<label>Seed<input id="seed" type="number" min="1" max="2147483646" value="301" required></label>
<label>Requested<input id="devAmount" type="number" min="1" max="240" value="40" required></label>
<div id="amounts"></div>
<button id="spawn" class="primary">Spawn selected</button>
<div class="devPair"><button id="oneBoss">Spawn one Boss</button><button id="mixed">Spawn mixed horde</button></div></section>
<section><h3>World Controls</h3>
<div class="devPair"><button id="day">Set Day</button><button id="night">Set Night</button></div>
<button id="frozen">Freeze AI</button><button id="attacks">Disable attacks</button><button id="automatic">Enable automatic waves</button>
<div class="devPair"><button id="clear">Clear all</button><button id="kill">Kill all</button></div>
<button id="reset">Reset test scenario</button>
<button id="playerTesting">Player Testing · Admin Area</button>
</section></div>`;
export function spawner(panel: HTMLDialogElement, send: (op: Operation) => void) {
  const node = <T extends HTMLElement = HTMLElement>(id: string) =>
    panel.querySelector<T>(`#${id}`) as T;
  const amount = node<HTMLInputElement>("devAmount"),
    seed = node<HTMLInputElement>("seed"),
    species = node<HTMLSelectElement>("species");
  for (const name of [...ordinarySpecies, "boss"])
    species.add(new Option(name.charAt(0).toUpperCase() + name.slice(1), name));
  for (const n of [1, 10, 40, 80, 120, 160, 200, 240]) {
    const button = document.createElement("button");
    button.textContent = String(n);
    button.onclick = () => {
      amount.value = String(n);
    };
    node("amounts").append(button);
  }
  function spawn(kind: Species, count?: number) {
    if (seed.reportValidity() && (count || amount.reportValidity()))
      send({
        type: "spawn",
        species: kind,
        count: count ?? amount.valueAsNumber,
        seed: seed.valueAsNumber,
        placement: node<HTMLSelectElement>("site").value as Placement,
      });
  }
  node("spawn").onclick = () => spawn(species.value as Species);
  node("oneBoss").onclick = () => spawn("boss", 1);
  node("mixed").onclick = () => spawn("mixed");
  for (const type of ["clear", "kill", "reset"] as const) node(type).onclick = () => send({ type });
  return (view: SessionView) => {
    const state = view.development ?? testDefaults();
    const enemies = view.snapshot.enemies,
      counts = composition(enemies);
    node("testCount").textContent =
      `${enemies.length} active · ${testCapacity - enemies.length} free   /   ${Object.entries(
        counts,
      )
        .map(([k, v]) => `${k} ${v}`)
        .join(" · ")}   /   ${state.time ?? "Cycle"}`;
    for (const [key, on, off] of [
      ["frozen", "Resume AI", "Freeze AI"],
      ["attacks", "Disable attacks", "Enable attacks"],
      ["automatic", "Disable automatic waves", "Enable automatic waves"],
    ] as const) {
      const b = node(key);
      b.textContent = state[key] ? on : off;
      b.onclick = () => send({ type: key, value: !state[key] });
    }
  };
}
