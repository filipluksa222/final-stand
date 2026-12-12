import { resolve } from "node:path";
import sirv from "sirv";
import { createApp, listen } from "./server.ts";
import { JsonStorage } from "./storage.ts";

const store = new JsonStorage(process.env.DATA_DIR ?? resolve("data"));
const secure = process.env.NODE_ENV === "production" || process.env.HTTPS === "1";
listen(createApp(sirv("dist/client", { etag: true }), store, undefined, undefined, secure));
