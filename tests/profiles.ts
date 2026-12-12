import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export function temporary() {
  const directory = mkdtempSync(join(tmpdir(), "final-stand-"));
  return { directory, dispose: () => rmSync(directory, { recursive: true, force: true }) };
}
export async function cookie(url: string) {
  const response = await fetch(`${url}/profile`, {
    method: "POST",
    headers: { Origin: url, "X-Final-Stand": "profile" },
  });
  const header = response.headers.get("set-cookie")?.split(";")[0];
  if (!response.ok || !header) throw new Error("Missing test cookie");
  return header;
}
