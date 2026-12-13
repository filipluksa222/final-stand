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
    crouch: false,
    dodge: false,
  };
  let toggled = false;
  let pitch = -0.14;
  function refresh() {
    input.forward = Number(held.has("KeyW")) - Number(held.has("KeyS"));
    input.right = Number(held.has("KeyD")) - Number(held.has("KeyA"));
    input.crouch = toggled || held.has("ControlLeft") || held.has("ControlRight");
    input.sprint = held.has("ShiftLeft") || held.has("ShiftRight");
  }
  return {
    input,
    get pitch() {
      return pitch;
    },
    resetAim(yaw: number, basePitch: number) {
      input.yaw = yaw;
      pitch = basePitch;
    },
    look(dx: number, dy: number, sensitivity: number, offset = 0) {
      input.yaw += dx * 0.002 * sensitivity;
      pitch = Math.max(
        pitchLimits.min - offset,
        Math.min(pitchLimits.max - offset, pitch - dy * 0.002 * sensitivity),
      );
    },
    key(code: string, down: boolean) {
      if (code === "KeyC" && down && !held.has(code)) toggled = !toggled;
      if (code === "Space" && down && !held.has(code)) input.dodge = true;
      if (down) held.add(code);
      else held.delete(code);
      refresh();
    },
    reset() {
      held.clear();
      toggled = false;
      input.aim = input.dodge = false;
      refresh();
    },
  };
}
