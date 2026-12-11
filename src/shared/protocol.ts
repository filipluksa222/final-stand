import { config } from "./config.ts";

export function compatible(value: unknown): boolean {
  return (
    typeof value === "object" &&
    value !== null &&
    "protocol" in value &&
    value.protocol === config.protocol
  );
}
export interface ServerEvents {
  welcome: (hello: { protocol: number }) => void;
}
