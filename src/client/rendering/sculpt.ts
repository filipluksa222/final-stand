import * as T from "three";

export type Point = [number, number, number];
export type Ring = [
  height: number,
  width: number,
  depth: number,
  offsetX?: number,
  offsetZ?: number,
];
export const ink = 0x141423,
  ivory = 0xffe2ac,
  rust = 0xba3827;
export function shift([x, y, z]: Point, a = 0, b = 0, c = 0): Point {
  return [x + a, y + b, z + c];
}
export function between(a: Point, b: Point, t: number): Point {
  return a.map((v, i) => v + ((b[i] ?? v) - v) * t) as Point;
}

// Elliptical sections, in local joint coordinates. Widths are radii.
// Disconnected shells share a single indexed vertex stream.
export class Sculpt {
  joint = 0;
  private positions: number[] = [];
  private colors: number[] = [];
  private faces: number[] = [];
  private joints: number[] = [];
  private weights: number[] = [];
  private vertex(p: Point, c: T.Color) {
    this.positions.push(...p);
    this.colors.push(c.r, c.g, c.b);
    this.joints.push(this.joint, 0, 0, 0);
    this.weights.push(1, 0, 0, 0);
  }
  form(color: number, origin: Point, rings: Ring[], n = 10, rag = 0) {
    const start = this.positions.length / 3,
      tint = new T.Color(color);
    rings.forEach(([y, w, d, x = 0, z = 0], r) => {
      for (let i = 0; i < n; i++) {
        const a = (i * Math.PI * 2) / n;
        const hem = r === 0 ? (rag * ((i * 7) % 5)) / 5 : 0;
        const shade = (i === n - 2 || i === 2 ? 0.71 : 1) * (r === 0 ? 0.73 : 1);
        this.vertex(
          shift(origin, x + w * Math.sin(a), y + hem, z + d * Math.cos(a)),
          tint.clone().multiplyScalar(shade),
        );
      }
    });
    this.close(start, n, rings.length);
  }
  private close(start: number, n: number, rows: number) {
    const last = start + n * (rows - 1);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      for (let k = start; k < last; k += n)
        this.faces.push(k + i, k + j, k + i + n, k + j, k + j + n, k + i + n);
      if (i > 0 && i < n - 1)
        this.faces.push(start, start + j, start + i, last, last + i, last + j);
    }
  }
  oval(c: number, o: Point, w: number, h: number, d: number, n = 9) {
    this.form(
      c,
      o,
      [
        [-h, 0.24 * w, 0.24 * d],
        [-0.54 * h, 0.85 * w, 0.85 * d],
        [0.13 * h, w, d],
        [0.72 * h, 0.73 * w, 0.73 * d],
        [h, 0.18 * w, 0.18 * d],
      ],
      n,
    );
  }
  stroke(c: number, a: Point, b: Point, r: number, end = r, n = 6) {
    const axis = new T.Vector3().fromArray(b).sub(new T.Vector3().fromArray(a)).normalize();
    const u = new T.Vector3(Math.abs(axis.x) < 0.9 ? 1 : 0, Math.abs(axis.x) < 0.9 ? 0 : 1, 0)
      .cross(axis)
      .normalize();
    const v = u.clone().cross(axis),
      start = this.positions.length / 3,
      tint = new T.Color(c);
    for (const p of [a, b])
      for (let i = 0; i < n; i++) {
        const angle = (i * 2 * Math.PI) / n;
        const delta = u
          .clone()
          .multiplyScalar(Math.sin(angle))
          .addScaledVector(v, Math.cos(angle))
          .multiplyScalar(p === a ? r : end);
        this.vertex(shift(p, delta.x, delta.y, delta.z), tint);
      }
    this.close(start, n, 2);
  }
  geometry(skinned = false) {
    const g = new T.BufferGeometry();
    g.setIndex(this.faces);
    g.setAttribute("position", new T.Float32BufferAttribute(this.positions, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(this.colors, 3));
    if (skinned) {
      g.setAttribute("skinIndex", new T.Uint16BufferAttribute(this.joints, 4));
      g.setAttribute("skinWeight", new T.Float32BufferAttribute(this.weights, 4));
    }
    g.computeVertexNormals();
    return g;
  }
}

// Print in bind space to keep marks attached through all animation frames.
export function printSurface(shader: { vertexShader: string; fragmentShader: string }) {
  shader.vertexShader =
    "varying vec3 paper;\n" +
    shader.vertexShader.replace("#include <uv_vertex>", "#include <uv_vertex>\n paper=position;");
  shader.fragmentShader =
    "varying vec3 paper;\n" +
    shader.fragmentShader
      .replace(
        "#include <color_fragment>",
        `
 #include <color_fragment>
 // Sample a fixed grid on each model so cloth stays put during movement.
 vec3 cell=floor(paper*64.);
 float fleck=fract(52.982*fract(dot(cell,vec3(.06711,.005837,.0327))));
 float closeUp=1.-smoothstep(.012,.036,length(fwidth(paper)));
 vec3 dye=diffuseColor.rgb;
 if(dye.r>.24 && dye.g<.06 && dye.b<.06){
   vec2 weave=mod(cell.xy+vec2(cell.z,0.),6.);
   float plaid=step(2.,weave.x)+step(2.,weave.y);
   dye*=mix(.67,.16+.42*plaid,closeUp);
 }
 float wear=step(.87,fleck)*.49-step(fleck,.16)*.18;
 diffuseColor.rgb=dye*(1.-closeUp*wear);
 `,
      )
      .replace(
        "#include <opaque_fragment>",
        `
 float facingInk=abs(dot(normal,normalize(vViewPosition)));
 outgoingLight+=diffuseColor.rgb*.21;
 outgoingLight*=.22+.78*smoothstep(.12,.34,facingInk);
 #include <opaque_fragment>`,
      );
}
