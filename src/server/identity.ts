import { createHash, randomBytes } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { type Storage, storageDiagnostic } from "./storage.ts";

function profileId(secret: string) {
  return createHash("sha256").update(secret).digest("hex");
}
function cookieName(secure: boolean) {
  return secure ? "__Host-fs-profile" : "fs-profile";
}
export function identify(req: IncomingMessage, secure: boolean) {
  const name = `${cookieName(secure)}=`;
  const matches =
    req.headers.cookie
      ?.split(";")
      .map((s) => s.trim())
      .filter((s) => s.startsWith(name)) ?? [];
  if (!matches.length) return;
  const secret = matches[0]?.slice(name.length);
  if (matches.length !== 1 || !secret || !/^[0-9a-f]{64}$/.test(secret)) return null;
  return profileId(secret);
}
export function sameOrigin(req: IncomingMessage, secure: boolean) {
  return (
    !!req.headers.host &&
    req.headers.origin === `${secure ? "https" : "http"}://${req.headers.host}`
  );
}
export async function bootstrap(
  req: IncomingMessage,
  res: ServerResponse,
  store: Storage,
  secure: boolean,
) {
  res.setHeader("Cache-Control", "no-store");
  if (
    req.method !== "POST" ||
    !sameOrigin(req, secure) ||
    req.headers["x-final-stand"] !== "profile"
  ) {
    res.writeHead(403).end();
    return;
  }
  const id = identify(req, secure);
  if (id === null) {
    res.writeHead(400).end();
    return;
  }
  if (!id) {
    const secret = randomBytes(32).toString("hex");
    try {
      await store.create(profileId(secret));
      res.setHeader(
        "Set-Cookie",
        `${cookieName(secure)}=${secret}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Strict${secure ? "; Secure" : ""}`,
      );
    } catch (error) {
      console.error("Profile creation failed", storageDiagnostic(error));
      res.writeHead(503).end();
      return;
    }
  }
  res.writeHead(204).end();
}
