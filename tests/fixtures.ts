import { once } from "node:events";
import { test as base } from "@playwright/test";
import sirv from "sirv";
import type { Rules } from "../src/server/waves.ts";
import { temporary } from "./profiles.ts";

// Typecheck runs before the production build exists.
const serverPath = "../dist/server/server.js";
const { createApp }: typeof import("../src/server/server.ts") = await import(serverPath);

const simulationPath = "../dist/server/simulation.js";
const { Simulation }: typeof import("../src/server/simulation.ts") = await import(simulationPath);
const storagePath = "../dist/server/storage.js";
const { JsonStorage }: typeof import("../src/server/storage.ts") = await import(storagePath);
const economyPath = "../dist/shared/economy.js";
const equipmentPath = "../dist/shared/equipment.js";
const { economy }: typeof import("../src/shared/economy.ts") = await import(economyPath);
const { drops }: typeof import("../src/shared/equipment.ts") = await import(equipmentPath);

export const test = base.extend<{
  server: {
    url: string;
    dropPlayer: (id: string, transport?: boolean) => void;
    diagnostics: () => object[];
    simulation: () => InstanceType<typeof Simulation>;
    restart: () => Promise<void>;
  };
  rules: Rules | undefined;

  funds: number;
  moneyDrops: boolean;
}>({
  funds: [economy.start, { option: true }],
  moneyDrops: [false, { option: true }],
  rules: [undefined, { option: true }],
  // Closing a page reserves its seat for reconnect. Own the server for the whole test instead.
  baseURL: async ({ server }, use) => use(server.url),
  server: async ({ rules, funds, moneyDrops }, use) => {
    const original = economy.start,
      chances = drops.chances,
      min = drops.money,
      max = drops.maxMoney;
    economy.start = funds;
    if (moneyDrops) {
      drops.chances = { ...chances, health: 0, ammo: 0, money: 1000 };
      drops.money = drops.maxMoney = 82;
    }
    const temp = temporary();
    const start = () =>
      createApp(
        sirv("dist/client", { etag: true }),
        new JsonStorage(temp.directory),
        undefined,
        rules && { ...rules, combatRandom: () => 0.5 },
      );
    let current: InstanceType<typeof Simulation> | undefined;
    const begin = Simulation.prototype.start;
    Simulation.prototype.start = function (...args) {
      begin.apply(this, args);
      current = this;
    };
    let app = start();
    try {
      app.http.listen(0, "127.0.0.1");
      await once(app.http, "listening");
      const address = app.http.address();
      if (!address || typeof address === "string") throw new Error("Missing port");
      await use({
        url: `http://127.0.0.1:${address.port}`,
        simulation: () => {
          if (!current) throw Error("No running simulation");
          return current;
        },
        diagnostics: () => app.diagnostics,
        dropPlayer: (id, transport) => {
          const socket = app.playerSocket(id);
          if (!socket) throw Error("No live socket");
          if (transport) socket.conn.close();
          else socket.disconnect();
        },
        restart: async () => {
          await app.close();
          app = start();
          app.http.listen(address.port, "127.0.0.1");
          await once(app.http, "listening");
        },
      });
    } finally {
      Simulation.prototype.start = begin;
      economy.start = original;
      drops.chances = chances;
      drops.money = min;
      drops.maxMoney = max;
      await app.close();
      temp.dispose();
    }
  },
});
