import * as T from "three";
import { trace } from "../../shared/aim.ts";
import type { Position } from "../../shared/world.ts";

// One local light. Clip its central ray against the same solids as aim, with
// a small margin so the range attenuation still lights the struck surface.
export function flashlight(scene: T.Scene) {
  const beam = new T.SpotLight(0xffefd7, 0, 30, 0.43, 0.63, 1.08);
  const axis = new T.Vector3();
  scene.add(beam, beam.target);
  return {
    enabled: () => beam.intensity > 0,
    set(on: boolean) {
      beam.intensity = on ? 98 : 0;
    },
    aim(camera: T.PerspectiveCamera, origin: Position, drop: number) {
      if (!beam.intensity) return;
      camera.getWorldDirection(axis);
      beam.position.set(origin.x - 0.24 * axis.z, 1.5 - drop, origin.z + 0.24 * axis.x);
      beam.target.position.copy(camera.position).addScaledVector(axis, 16);
      axis.subVectors(beam.target.position, beam.position).normalize();
      const { distance } = trace(beam.position, axis, 30, []);
      beam.distance = Math.min(30, distance + 1.35);
    },
    dispose() {
      scene.remove(beam, beam.target);
      beam.dispose();
    },
  };
}
