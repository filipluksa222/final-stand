import { PerspectiveCamera } from "three";
import { afterEach, expect, test, vi } from "vitest";
import { lootHud } from "../src/client/rendering/loot.ts";
import { Simulation } from "../src/server/simulation.ts";
import { trace } from "../src/shared/aim.ts";
import { durations, powers } from "../src/shared/equipment.ts";

afterEach(() => vi.unstubAllGlobals());

function fixture() {
  class Stub {
    hidden = true;
    textContent = "";
    dataset = {};
    style = { setProperty: vi.fn(), transform: "" };
    children: Stub[] = [];
    append(...items: Stub[]) {
      this.children.push(...items);
    }
    replaceChildren() {
      this.children.length = 0;
    }
  }
  const node = () => new Stub();
  const labels = node(),
    bars = node(),
    chain = node(),
    receipt = node();
  const roots = { lootLabels: labels, powers: bars, chainBonus: chain, pickup: receipt };
  vi.stubGlobal("document", {
    getElementById: (id: keyof typeof roots) => roots[id],
    createElement: node,
  });
  vi.stubGlobal("innerWidth", 720);
  vi.stubGlobal("innerHeight", 480);
  const sim = new Simulation();
  sim.start(["a", "b"], 0);
  const frame = sim.frame("hud");
  frame.run.phase = "active";
  const camera = new PerspectiveCamera(65, 1.5, 0.04, 100);
  const hud = lootHud();
  return { hud, camera, frame, labels, bars, chain, receipt };
}

test("single label follows the full cover trace through the door, camera turns and the 18 m edge", () => {
  const { hud, camera, frame, labels } = fixture();
  const item = { id: 1, remaining: 90, type: "money" as const, x: 0, z: 3 };
  hud.apply({ ...frame, loot: [item] }, "a", true);
  const label = labels.children[0];
  if (!label) throw Error();
  const origin = camera.position;
  for (const x of [0, 1, 4, 6, 4, 1, 0]) {
    origin.set(x, 1.6, 10);
    camera.lookAt(item.x, 0.98, item.z);
    hud.draw(camera, 0);
    const expected = trace(origin, { x: -x, y: 0.6 - origin.y, z: -7 }, 1, []).distance < 1;
    expect(label.hidden).toBe(expected);
    if (x === 6) expect(label.hidden).toBe(true);
  }
  expect(label.hidden).toBe(false);
  camera.rotateY(Math.PI);
  hud.draw(camera, 0);
  expect(label.hidden).toBe(true);
  origin.set(0, 1.6, 21);
  camera.lookAt(0, 0.98, 3);
  hud.draw(camera, 0);
  expect(label.hidden).toBe(false);
  origin.z += 0.01;
  hud.draw(camera, 0);
  expect(label.hidden).toBe(true);
  const moved = { ...item, z: 8 };
  hud.apply({ ...frame, loot: [moved] }, "a", false);
  hud.draw(camera, 0);
  expect(label.hidden).toBe(false);
  hud.apply(frame, "a", false);
  expect(label.hidden).toBe(true);
});

test("HUD clocks respect snapshots, refresh, intermission, dead-player follow and reset", () => {
  const { hud, camera, frame, bars, chain, receipt } = fixture();
  const { a, b } = frame.players;
  if (!a || !b) throw Error();
  a.combat.effects = { ...durations };
  a.chain = { count: 15, total: 70, paid: 2, remaining: 120, window: 120 };
  frame.pickups = [{ owner: "a", type: "money", amount: 75 }];
  hud.apply(frame, "a", false);
  hud.draw(camera, 0);
  expect(receipt.textContent).toBe("+€75");
  expect(bars.children.filter((row) => !row.hidden)).toHaveLength(7);
  const boost = bars.children[powers.indexOf("damageBoost")];
  const clock = boost?.children[1];
  expect(clock?.textContent).toBe("15.0s");
  hud.draw(camera, 1);
  hud.draw(camera, 1);
  expect(clock?.textContent).toBe("14.9s");
  expect(boost?.style.setProperty).toHaveBeenCalledTimes(2);
  expect(chain.textContent).toBe("FINAL STAND x15\n€70 TOTAL   ·   +€2 LAST   ·   3.9s");
  expect(receipt.hidden).toBe(true);
  a.combat.effects = { damageBoost: 1 };
  frame.pickups = [];
  hud.apply(frame, "a", false);
  hud.draw(camera, 1);
  expect(clock?.textContent).toBe("0.0s");
  expect(boost?.hidden).toBe(false);
  a.combat.effects = { damageBoost: 300 };
  frame.run.phase = "intermission";
  delete a.chain;
  hud.apply(frame, "a", false);
  hud.draw(camera, 1);
  expect(clock?.textContent).toBe("10.0s");
  expect(chain.hidden).toBe(true);
  a.life = "dead";
  a.alive = false;
  b.combat.effects = { damageBoost: 120 };
  b.chain = { count: 2, total: 5, paid: 5, remaining: 117, window: 120 };
  frame.run.phase = "active";
  hud.apply(frame, "a", false);
  hud.draw(camera, 0);
  expect(clock?.textContent).toBe("4.0s");
  expect(chain.textContent).toBe("DOUBLE KILL x2\n€5 TOTAL   ·   +€5 LAST   ·   3.9s");
  hud.clear();
  expect(chain.hidden).toBe(true);
  expect(boost?.hidden).toBe(true);
  hud.apply(frame, "a", true);
  hud.draw(camera, 0);
  expect(chain.hidden).toBe(false);
  expect(boost?.hidden).toBe(false);
  delete b.combat.effects;
  delete b.chain;
  hud.apply(frame, "a", false);
  hud.draw(camera, 0);
  expect(chain.hidden).toBe(true);
  expect(bars.children.every((row) => row.hidden)).toBe(true);
  hud.dispose();
  expect(bars.children).toHaveLength(0);
});
