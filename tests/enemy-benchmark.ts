// Adapt the atmosphere probe's loopback Vite fixture. Requires the base commit locally.
import { execFileSync } from "node:child_process";
import { chromium } from "@playwright/test";
import { createServer } from "vite";
import { Simulation } from "../src/server/simulation.ts";

const sim = new Simulation();
sim.start(["a", "b"], 0);
const base = sim.frame("probe");
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
});
try {
  for (const baseline of [true, false]) {
    const server = await createServer({
      plugins: [
        {
          name: "frozen-walkers",
          enforce: "pre",
          load(id) {
            if (!baseline || !/\/src\/client\/rendering\/(walkers|outline)\.ts$/.test(id)) return;
            return execFileSync(
              "git",
              [
                "show",
                `a7f22407eb5ae3650a3172cca7633aa580a560ab:src/client/rendering/${id.split("/").pop()}`,
              ],
              { encoding: "utf8" },
            );
          },
        },
      ],
      server: { host: "127.0.0.1", port: 0 },
      appType: "custom",
    });
    try {
      await server.listen();
      const page = await browser.newPage();
      page.on("pageerror", console.error);
      page.on("console", (m) => {
        if (m.type() === "error") console.error(m.text());
      });
      await page.route("**/probe.html", (route) =>
        route.fulfill({ contentType: "text/html", body: "<body></body>" }),
      );
      await page.goto(new URL("probe.html", server.resolvedUrls?.local[0]).href);
      for (const graphics of ["low", "medium", "high"] as const) {
        const result = await page.evaluate(
          async ({ path, base, graphics, baseline }) => {
            const fixture: typeof import("./enemy-fixture.ts") = await import(path);
            return fixture.measure(graphics, base, baseline);
          },
          { path: "/tests/enemy-fixture.ts", base, graphics, baseline },
        );
        console.log(JSON.stringify(result));
      }
      await page.close();
    } finally {
      await server.close();
    }
  }
} finally {
  await browser.close();
}
