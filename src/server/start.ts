import sirv from "sirv";
import { createApp, listen } from "./server.ts";

listen(createApp(sirv("dist/client", { etag: true })));
