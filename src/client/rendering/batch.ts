import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export function batch() {
  const shapes: T.BufferGeometry[] = [];
  const cube = new T.BoxGeometry();
  const pine = new T.ConeGeometry(1, 1, 7);
  const rock = new T.DodecahedronGeometry();
  const color = new T.Color();
  // Bake static shapes into one vertex-coloured mesh.
  function shape(
    base: T.BufferGeometry,
    tint: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    angle = 0,
    tilt = 0,
  ) {
    const geo = base.index ? base.toNonIndexed() : base.clone();
    geo.deleteAttribute("uv");
    geo.scale(w, h, d).rotateZ(tilt).rotateY(angle).translate(x, y, z);
    color.setHex(tint);
    const colors = new Float32Array(geo.getAttribute("position").count * 3);
    for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i);
    geo.setAttribute("color", new T.BufferAttribute(colors, 3));
    shapes.push(geo);
  }
  function bake() {
    const terrain = new T.Mesh(
      mergeGeometries(shapes),
      new T.MeshStandardMaterial({ vertexColors: true, flatShading: true }),
    );
    terrain.castShadow = true;
    terrain.receiveShadow = true;

    for (const geometry of [...shapes, pine, rock, cube]) geometry.dispose();
    shapes.length = 0;
    return terrain;
  }
  return { shape, cube, pine, rock, bake };
}
