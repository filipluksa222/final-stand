import { defineConfig } from "vite";
export default defineConfig({
  build: { outDir: "dist/client", license: { fileName: "licenses.md" } },
});
