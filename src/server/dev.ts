import { createServer } from "vite";
import { createApp, listen } from "./server.ts";

const app = createApp((req, res) => vite.middlewares(req, res));
const vite = await createServer({ server: { middlewareMode: true, hmr: { server: app.http } } });
listen(app, () => vite.close());
