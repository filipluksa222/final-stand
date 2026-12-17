import { readFileSync, writeFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { createServer } from "vite";

const dir = fileURLToPath(new URL(".", import.meta.url));
process.chdir(dir);
const root = resolve(dir, "../..");
// Compile the production geometry and pose functions in an isolated Vite
// module. Omit labels, contact discs, hit tests and network interpolation.
function baselineModule() {
  const source = readFileSync(resolve(root, "src/client/rendering/walkers.ts"), "utf8");
  const shapes = source.slice(source.indexOf("const skin ="), source.indexOf("const corpseLimit"));
  const pose = source
    .slice(source.indexOf("  function pose("), source.indexOf("  const frustum"))
    .replace(/ {4}const radius =[\s\S]*?root.position.set/, "    root.position.set");
  if (!pose.includes("function pose") || pose.includes("shadows."))
    throw Error("Review baseline extraction");
  return `import * as T from 'three';
    import {batch} from '/src/client/rendering/batch.ts';
    import {enemies} from '/src/shared/enemies.ts';
    ${shapes}
    export function baseline(scene,actors){
      function group(mesh,n){
        const g=new T.InstancedMesh(mesh.geometry,mesh.material,n*actors.length);
        g.frustumCulled=false;
        scene.add(g);
        return g;
      }
      const root=new T.Object3D(),joint=new T.Object3D();
      root.add(joint);
      const bodies={walker:group(torso("walker"),1)},arms=group(limb(true),2),legs=group(limb(false),2);
      const parts=[bodies.walker,arms,legs];
      ${pose}
      return {update(t){
        for(const m of parts)m.count=0;
        for(let i=0;i<actors.length;i++)pose(actors[i],t*7+i,0,0);
        for(const m of parts)m.instanceMatrix.needsUpdate=true;
      },dispose(){}};
    }`;
}

const server = await createServer({
  root,
  configFile: false,
  server: { host: "127.0.0.1", port: 5192, hmr: false },
  plugins: [
    {
      name: "walker-baseline",
      resolveId(id) {
        if (id === "virtual:walker") return "\0walker.ts";
      },
      load(id) {
        if (id === "\0walker.ts") return stripTypeScriptTypes(baselineModule());
      },
    },
  ],
});
await server.listen();
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.error(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") console.error(m.text());
  });
  await page.goto(server.resolvedUrls.local[0] + "prototypes/walker-motion/");
  await page.waitForFunction(() => window.measure !== undefined, null, { timeout: 10000 });
  if (process.argv[2] === "preview") {
    const { preview } = await import("./preview.mjs");
    await preview(page);
  } else {
    const quick = process.argv[2] === "smoke";
    const results = [];
    for (const preset of quick ? ["high"] : ["low", "high"])
      for (const count of quick ? [1] : [1, 80, 120])
        for (const variant of ["baseline", "ordinary", "elite"]) {
          const { image, ...r } = await page.evaluate(
            (args) => window.measure(...args),
            [preset, variant, count, quick ? 2 : 40],
          );
          if (image && process.env.SCRATCH)
            writeFileSync(
              process.env.SCRATCH + "/" + variant + ".png",
              Buffer.from(image.split(",")[1], "base64"),
            );
          console.log(
            preset,
            count,
            variant,
            r.calls,
            r.triangles,
            r.active,
            r.end,
            Math.round(r.sync.reduce((x, y) => x + y) / r.sync.length),
          );
          results.push(r);
        }
    if (!quick)
      writeFileSync(
        "measurements.json",
        JSON.stringify({ browser: browser.version(), results }, null, 2) + "\n",
      );
  }
} finally {
  await browser.close();
  await server.close();
}
