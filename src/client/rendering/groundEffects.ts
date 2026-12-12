import * as T from "three";
import { enemies, toxicZone } from "../../shared/enemies.ts";
import type { Frame } from "../../shared/protocol.ts";

// Two draw calls for every pool and the boss warning. The solid rim is the damage radius.
export function groundEffects(scene: T.Scene) {
  function layer(geometry: T.BufferGeometry, opacity: number) {
    const mesh = new T.InstancedMesh(
      geometry,
      new T.MeshBasicMaterial({
        transparent: true,
        opacity,
        depthWrite: false,
        side: T.DoubleSide,
      }),
      toxicZone.limit + 1,
    );
    mesh.frustumCulled = false;
    mesh.count = 0;
    scene.add(mesh);
    return mesh;
  }
  const layers = [
    layer(new T.CircleGeometry(1, 40), 0.34),
    layer(new T.RingGeometry(0.956, 1, 40), 0.93),
  ];
  const matrix = new T.Matrix4(),
    tint = new T.Color();
  function mark(x: number, z: number, radius: number, color: number) {
    matrix
      .makeRotationX(-Math.PI / 2)
      .scale(scale.setScalar(radius))
      .setPosition(x, 0.045, z);
    for (const layer of layers) {
      layer.setMatrixAt(layer.count, matrix);
      layer.setColorAt(layer.count++, tint.setHex(color));
    }
  }
  const scale = new T.Vector3();
  function apply(frame: Frame) {
    for (const layer of layers) layer.count = 0;
    for (const h of frame.hazards) mark(h.x, h.z, toxicZone.radius, 0x93f72c);
    const boss = frame.enemies.find((e) => e[1] === "boss");
    if (boss && frame.bossWindup) {
      const area = boss[6] === "area";
      mark(
        boss[2] / 100,
        boss[3] / 100,
        area ? enemies.boss.area.reach : enemies.boss.attack.reach,
        area ? 0xff3229 : 0xffad25,
      );
    }
    for (const layer of layers) {
      layer.instanceMatrix.needsUpdate = true;
      if (layer.instanceColor) layer.instanceColor.needsUpdate = true;
    }
  }
  function dispose() {
    for (const layer of layers) {
      layer.removeFromParent();
      layer.geometry.dispose();
      layer.material.dispose();
      layer.dispose();
    }
  }
  return { apply, dispose };
}
