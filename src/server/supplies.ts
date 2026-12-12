import { type CombatState, equip, reload } from "../shared/combat.ts";
import { config } from "../shared/config.ts";

// Prototype only. Replacement point for the economy milestone.
export const supplies = { reserve: 12, delay: 3 * config.targetHz };
export class Supplies {
  private dry = 0;
  refill(state: CombatState) {
    Object.assign(state, equip());
    this.dry = 0;
  }
  step(state: CombatState) {
    if (!state.health || state.magazine || state.reserve || state.reload) {
      this.dry = 0;
      return;
    }
    if (++this.dry >= supplies.delay) {
      state.reserve = supplies.reserve;
      reload(state);
      this.dry = 0;
    }
  }
}
