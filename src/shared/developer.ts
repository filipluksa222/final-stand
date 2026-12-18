export type WorldTime = "day" | "night";
export interface TestState {
  time?: WorldTime;
}
export type Operation = { type: "time"; value: WorldTime };
export interface DevelopmentRequest {
  sessionId: string;
  round: number;
  operation: Operation;
}
export interface DevelopmentResult {
  ok: boolean;
  message: string;
}

export function validRequest(request: DevelopmentRequest, session: string, round: number) {
  if (
    !request ||
    Object.keys(request).length !== 3 ||
    request.sessionId !== session ||
    request.round !== round
  )
    return false;
  const op = request.operation;
  return (
    !!op &&
    op.type === "time" &&
    Object.keys(op).length === 2 &&
    (op.value === "day" || op.value === "night")
  );
}
