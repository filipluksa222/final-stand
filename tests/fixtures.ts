import { once } from "node:events";
import { test as base } from "@playwright/test";
import sirv from "sirv";

// Typecheck runs before the production build exists.
const serverPath = "../dist/server/server.js";
const { createApp }: typeof import("../src/server/server.ts") = await import(serverPath);

export const test = base.extend({
  // Closing a page reserves its seat for reconnect. Own the server for the whole test instead.
  baseURL: async ({ baseURL: _baseURL }, use) => {
    const app = createApp(sirv("dist/client", { etag: true }));
    try {
      app.http.listen(0, "127.0.0.1");
      await once(app.http, "listening");
      const address = app.http.address();
      if (!address || typeof address === "string") throw new Error("Missing port");
      await use(`http://127.0.0.1:${address.port}`);
    } finally {
      await app.close();
    }
  },
});
