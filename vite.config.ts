import { execFileSync } from "node:child_process";

function revision() {
  try {
    const head = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
    const dirty = execFileSync(
      "git",
      ["status", "--porcelain", "--", "src", "index.html", "vite.config.ts"],
      { encoding: "utf8" },
    ).trim();
    return head + (dirty ? "-modified" : "");
  } catch {
    return null;
  }
}

import { defineConfig } from "vite";
export default defineConfig({
  define: { "import.meta.env.VITE_REVISION": JSON.stringify(revision()) },
  build: { outDir: "dist/client", license: { fileName: "licenses.md" } },
});
