import { once } from "node:events";
import { test as base } from "@playwright/test";
import sirv from "sirv";
import type { Rules } from "../src/server/waves.ts";
import { temporary } from "./profiles.ts";

// Typecheck runs before the production build exists.
const serverPath = "../dist/server/server.js";
const { createApp }: typeof import("../src/server/server.ts") = await import(serverPath);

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
    restart: () => Promise<void>;
  };
  rules: Rules | undefined;
  adminEnabled: boolean;
  funds: number;
  moneyDrops: boolean;
}>({
  adminEnabled: [false, { option: true }],
  funds: [economy.start, { option: true }],
  moneyDrops: [false, { option: true }],
  rules: [undefined, { option: true }],
  // Closing a page reserves its seat for reconnect. Own the server for the whole test instead.
  baseURL: async ({ server }, use) => use(server.url),
  server: async ({ rules, funds, moneyDrops, adminEnabled }, use) => {
    const original = economy.start,
      chances = drops.chances;
    economy.start = funds;
    if (moneyDrops) drops.chances = { health: 0, ammo: 0, money: 1 };
    const temp = temporary();
    const start = () =>
      createApp(
        sirv("dist/client", { etag: true }),
        new JsonStorage(temp.directory),
        undefined,
        rules && { ...rules, combatRandom: () => 0.5 },
      );
    function initial() {
      if (!adminEnabled) return start();
      const old = process.env;
      try {
        process.env = {
          ...old,
          FINAL_STAND_DEV_ADMIN: "1",
          FINAL_STAND_DEV_ADMIN_PASSWORD: crypto.randomUUID(),
        };
        return start();
      } finally {
        process.env = old;
      }
    }
    let app = initial();
    try {
      app.http.listen(0, "127.0.0.1");
      await once(app.http, "listening");
      const address = app.http.address();
      if (!address || typeof address === "string") throw new Error("Missing port");
      await use({
        url: `http://127.0.0.1:${address.port}`,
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
      economy.start = original;
      drops.chances = chances;
      await app.close();
      temp.dispose();
    }
  },
});
