import { pitchLimits } from "../../shared/aim.ts";
import type { PlayerInput } from "../../shared/movement.ts";

export function controls() {
  const held = new Set<string>();
  const input: PlayerInput = {
    forward: 0,
    right: 0,
    yaw: 0,
    aim: false,
    sprint: false,
    dodge: false,
  };
  let pitch = -0.14;
  function refresh() {
    input.forward = Number(held.has("KeyW")) - Number(held.has("KeyS"));
    input.right = Number(held.has("KeyD")) - Number(held.has("KeyA"));
    input.sprint = held.has("ShiftLeft") || held.has("ShiftRight");
  }
  return {
    input,
    get pitch() {
      return pitch;
    },
    look(dx: number, dy: number, sensitivity: number) {
      input.yaw += dx * 0.002 * sensitivity;
      pitch = Math.max(
        pitchLimits.min,
        Math.min(pitchLimits.max, pitch - dy * 0.002 * sensitivity),
      );
    },
    key(code: string, down: boolean) {
      if (code === "Space" && down && !held.has(code)) input.dodge = true;
      if (down) held.add(code);
      else held.delete(code);
      refresh();
    },
    reset() {
      held.clear();
      input.aim = input.dodge = false;
      refresh();
    },
  };
}
