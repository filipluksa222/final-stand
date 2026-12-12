import { MathUtils, type PerspectiveCamera } from "three";
import { boom } from "../../shared/aim.ts";
import type { Position } from "../../shared/world.ts";

export { clearance } from "../../shared/aim.ts";
export function followCamera(camera: PerspectiveCamera) {
  let zoom = 0,
    fraction = 1;
  return (origin: Position, yaw: number, pitch: number, aim: boolean, fov: number, dt: number) => {
    zoom = MathUtils.damp(zoom, aim ? 1 : 0, 14, dt);
    const { x, y, z, distance, safe, pivot } = boom(origin, yaw, pitch, zoom);
    fraction = Math.min(safe, MathUtils.damp(fraction, 1, 9, dt));
    camera.position.set(origin.x + x * fraction, pivot + y * fraction, origin.z + z * fraction);
    camera.rotation.set(pitch, -yaw, 0, "YXZ");
    camera.fov = fov * (1 - 0.24 * zoom);
    camera.updateProjectionMatrix();
    return distance * fraction;
  };
}
