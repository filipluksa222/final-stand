import { stages } from "../shared/benchmark.ts";
import {
  bounded,
  type DevelopmentRequest,
  ordinarySpecies,
  placements,
  testCapacity,
} from "../shared/developer.ts";
export function validRequest(request: DevelopmentRequest, session: string, round: number) {
  if (
    !request ||
    Object.keys(request).length !== 3 ||
    request.sessionId !== session ||
    request.round !== round
  )
    return false;
  const op = request.operation;
  if (!op) return false;
  const length = Object.keys(op).length;
  switch (op.type) {
    case "benchmark":
      return length === 2 && stages(op.plan).length > 0;
    case "clear":
    case "kill":
    case "reset":
      return length === 1;
    case "time":
      return length === 2 && (op.value === "day" || op.value === "night");
    case "frozen":
    case "attacks":
    case "automatic":
      return length === 2 && typeof op.value === "boolean";
    case "spawn":
      return (
        length === 5 &&
        [...ordinarySpecies, "mixed", "boss"].includes(op.species) &&
        placements.includes(op.placement) &&
        bounded(op.count, 1, testCapacity) &&
        bounded(op.seed, 1, 2147483646)
      );
    default:
      return false;
  }
}
