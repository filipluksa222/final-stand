import * as T from "three";

// Transform directly into one vertex stream. No cloned geometry per blade of grass.
export function batch() {
  const positions: number[] = [],
    colors: number[] = [];
  const cube = new T.BoxGeometry();
  const pine = new T.ConeGeometry(1, 1, 7);
  const rock = new T.DodecahedronGeometry();
  const color = new T.Color(),
    vertex = new T.Vector3(),
    transform = new T.Object3D();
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
    brightness = 1,
  ) {
    transform.position.set(x, y, z);
    transform.scale.set(w, h, d);
    transform.rotation.set(0, angle, tilt, "YXZ");
    transform.updateMatrix();
    color.setHex(tint).multiplyScalar(brightness);
    const points = base.getAttribute("position");
    const count = base.index?.count ?? points.count;
    for (let i = 0; i < count; i++) {
      vertex.fromBufferAttribute(points, base.index?.getX(i) ?? i).applyMatrix4(transform.matrix);
      positions.push(vertex.x, vertex.y, vertex.z);
      colors.push(color.r, color.g, color.b);
    }
  }
  function bake() {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    positions.length = colors.length = 0;
    for (const g of [cube, pine, rock]) g.dispose();
    const mesh = new T.Mesh(geometry, new T.MeshLambertMaterial({ vertexColors: true }));
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
  return { shape, cube, pine, rock, bake };
}
