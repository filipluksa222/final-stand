import { once } from "node:events";
import { readFileSync } from "node:fs";
import { io } from "socket.io-client";
import { expect, test } from "vitest";
import { translate } from "../src/client/ui/language.ts";
import { createApp } from "../src/server/server.ts";
import { config } from "../src/shared/config.ts";
import { compatible } from "../src/shared/protocol.ts";

test("public defaults match the release", () => {
  expect(config.version).toBe(JSON.parse(readFileSync("package.json", "utf8")).version);
  expect(config.targetHz).toBe(30);
  expect(config.languages).toEqual(["en", "hr"]);
  expect(config.protocol).toBe(1);
});
test("V1 limits active and participating users", () => {
  expect(config.capacity).toEqual({ singleplayer: 1, cooperative: 2, participants: 2 });
});
test("only the current numeric protocol is compatible", () => {
  expect(compatible({ protocol: config.protocol })).toBe(true);
  for (const value of [null, undefined, 1, {}, { protocol: "1" }, { protocol: 2 }])
    expect(compatible(value)).toBe(false);
});
test("unsupported languages fall back to English", () => {
  expect(translate("hr").online).toBe("Poslužitelj je dostupan");
  expect(translate("unknown").options).toEqual(translate("en").options);
});

async function setup() {
  const app = createApp((_, res) => res.writeHead(404).end());
  app.http.listen(0, "127.0.0.1");
  await once(app.http, "listening");
  const address = app.http.address();
  if (!address || typeof address === "string") throw new Error("Missing port");
  return { ...app, url: `http://127.0.0.1:${address.port}` };
}

test("HTTP health reports the running release", async ({ onTestFinished }) => {
  const app = await setup();
  onTestFinished(app.close);
  const response = await fetch(`${app.url}/health`);
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    status: "ok",
    version: config.version,
    protocol: config.protocol,
  });
});
test("compatible socket receives welcome and disconnects on shutdown", async ({
  onTestFinished,
}) => {
  const app = await setup();
  const socket = io(app.url, { auth: { protocol: config.protocol }, reconnection: false });
  onTestFinished(async () => {
    socket.close();
    if (app.http.listening) await app.close();
  });
  const hello = await new Promise((resolve, reject) =>
    socket.on("welcome", resolve).on("connect_error", reject),
  );
  expect(socket.connected).toBe(true);
  expect(hello).toEqual({ protocol: config.protocol });
  const disconnected = new Promise((resolve) => socket.once("disconnect", resolve));
  await app.close();
  await disconnected;
  expect(socket.connected).toBe(false);
  expect(app.http.listening).toBe(false);
});
test("incompatible client is rejected before welcome", async ({ onTestFinished }) => {
  const app = await setup();
  const socket = io(app.url, { auth: { protocol: config.protocol + 1 }, reconnection: false });
  onTestFinished(async () => {
    socket.close();
    await app.close();
  });
  const error = await new Promise<Error>((resolve, reject) =>
    socket.once("connect_error", resolve).once("welcome", reject),
  );
  expect(error.message).toBe("Incompatible protocol");
  expect(socket.connected).toBe(false);
});

test("foreign origins cannot open a polling transport", async ({ onTestFinished }) => {
  const app = await setup();
  onTestFinished(app.close);
  const response = await fetch(`${app.url}/socket.io/?EIO=4&transport=polling`, {
    headers: { Origin: "https://other.invalid" },
  });
  expect(response.status).toBe(403);
});
