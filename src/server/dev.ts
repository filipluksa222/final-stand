import { resolve } from "node:path";
import { createServer } from "vite";
import { createApp, listen } from "./server.ts";
import { JsonStorage } from "./storage.ts";

const directory = process.env.DATA_DIR ?? resolve("data");
const app = createApp((req, res) => vite.middlewares(req, res), new JsonStorage(directory));
const vite = await createServer({
  server: {
    middlewareMode: true,
    hmr: { server: app.http },
    fs: {
      deny: [
        ".env",
        ".env.*",
        "*.{crt,pem}",
        "**/.git/**",
        `${resolve(directory)}/**`,
        "**/data/**",
      ],
    },
  },
});
listen(app, () => vite.close());
