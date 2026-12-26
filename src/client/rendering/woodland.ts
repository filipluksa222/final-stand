import * as T from "three";
import { arena, cabin, world } from "../../shared/world.ts";
import { batch } from "./batch.ts";
import { comicEnabled } from "./comic.ts";
import { type Graphics, quality } from "./quality.ts";

function randomSource(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}
const trail = (z: number) => Math.sin(z * 0.43) * 0.46;

// A flat triangulated floor with patches of bare earth, moss and fallen needles.
function floor() {
  const random = randomSource(934);
  const plane = new T.PlaneGeometry(110, 110, 88, 88).rotateX(-Math.PI / 2);
  const p = plane.getAttribute("position");
  const colors = [];
  const tint = new T.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + random() * 0.5,
      z = p.getZ(i) + random() * 0.5;
    p.setXYZ(i, x, -0.016, z);
    const moss = Math.sin(x * 0.57 + z * 0.74) + Math.sin(z * 1.35 - x * 0.43);
    tint.setHex(
      Math.abs(x - trail(z)) < 1.6
        ? 0x946546
        : moss > 0.4
          ? 0x647043
          : moss < -0.5
            ? 0x354c3c
            : 0x4c603c,
    );
    tint.multiplyScalar(0.65 + 0.52 * random());
    colors.push(tint.r, tint.g, tint.b);
  }
  plane.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  const mesh = new T.Mesh(plane, new T.MeshLambertMaterial({ vertexColors: true }));
  if (comicEnabled())
    mesh.material.onBeforeCompile = (shader) => {
      shader.vertexShader =
        "varying vec2 soil;\n" +
        shader.vertexShader.replace(
          "#include <uv_vertex>",
          "#include <uv_vertex>\n soil=position.xz;",
        );
      shader.fragmentShader =
        "varying vec2 soil;\n" +
        shader.fragmentShader.replace(
          "#include <color_fragment>",
          `
      #include <color_fragment>
      vec2 tile=floor(soil*18.);
      float grit=fract(52.982*fract(dot(tile,vec2(.06711,.005837))));
      float clump=fract(52.982*fract(dot(floor(tile*.24),vec2(.06711,.005837))));
      float path=1.-smoothstep(1.,2.,abs(soil.x-.46*sin(soil.y*.43)));
      float broken=sin(tile.x*.13+tile.y*.07)+cos(tile.y*.24)+clump*.73;
      float wet=path*smoothstep(.72,1.18,broken+.34*grit);
      vec3 puddle=mix(vec3(.026,.068,.084),vec3(.17,.28,.31),step(.74,grit));
      diffuseColor.rgb=mix(diffuseColor.rgb*vec3(.59,.68,.78)*(.35+grit*.89+clump*.6),puddle,wet);
    `,
        );
    };
  mesh.receiveShadow = true;
  return mesh;
}

export function woodland(mode: Graphics) {
  let random = randomSource(92);
  const { shape, cube, pine, rock, bake } = batch();
  // Irregular skirts keep a broken silhouette against the sky.
  const skirt = new T.ConeGeometry(1, 1, 12, 1, true);
  const p = skirt.getAttribute("position");
  for (let i = 0; i < p.count; i++)
    if (p.getY(i) < 0) {
      const r = i % 2 ? 1 : 0.71;
      p.setXYZ(i, p.getX(i) * r, i % 2 ? -0.5 : -0.34, p.getZ(i) * r);
    }
  const trunk = new T.CylinderGeometry(0.72, 1, 1, 8);
  function tree(x: number, z: number, h: number, w: number, near: boolean) {
    const silver = near && random() < 0.18;
    const bark = silver ? 0xb7b59d : 0x543b32;
    shape(trunk, bark, x, h * 0.43, z, w * 0.56, h * 0.86, w * 0.56);
    if (near && mode !== "low" && Math.max(Math.abs(x), Math.abs(z)) < 30) {
      for (let j = 0; j < 7; j++) {
        const a = j * 2.4 + x;
        const y = 2.86 + j * 0.43;
        shape(
          cube,
          bark,
          x + Math.cos(a) * 0.4,
          y,
          z - Math.sin(a) * 0.4,
          1.15,
          0.09,
          0.1,
          a,
          0.55,
        );
        if (silver) shape(cube, 0x443938, x, 0.32 + j * 0.4, z, w * 0.99, 0.055, w * 0.98, a, 0.1);
      }
    }
    const start = near ? 3 : 1.6;
    const spread = 0.16 + random() * 0.073;
    for (let i = 0; i < 4; i++) {
      const radius = h * (spread - i * 0.032);
      const y = start + (h - start) * (0.2 + i * 0.2);
      if (silver)
        shape(
          rock,
          i < 2 ? 0x667339 : 0x96a849,
          x + Math.sin(i * 4) * 0.5,
          y,
          z,
          radius * 0.74,
          (h - start) * 0.2,
          radius * 0.81,
        );
      else
        shape(
          near && mode !== "low" ? skirt : pine,
          [0x123634, 0x17493f, 0x265d48, 0x39725a][i] ?? 0,
          x,
          y,
          z,
          radius,
          (h - start) * 0.4,
          radius,
          random() * 5,
        );
    }
  }
  const limit = arena.halfSize;
  for (const side of [-1, 1]) {
    for (let i = 0; i < (mode === "low" ? 24 : 48); i++) {
      tree(side * (limit + 4 + random() * 10), random() * 84 - 42, 7 + random() * 16, 0.6, false);
      tree(random() * 84 - 42, side * (limit + 4 + random() * 10), 7 + random() * 16, 0.6, false);
    }
    for (let i = -limit; i <= limit; i += 3) {
      shape(cube, 0x614738, i, 0.6, side * limit, 0.2, 1.2, 0.2);
      shape(cube, 0x614738, side * limit, 0.6, i, 0.2, 1.2, 0.2);
    }
    for (const y of [0.35, 0.9]) {
      shape(cube, 0x806044, 0, y, side * limit, limit * 2, 0.14, 0.1);
      shape(cube, 0x806044, side * limit, y, 0, 0.1, 0.14, limit * 2);
    }
  }
  random = randomSource(238);
  for (const { kind, x, z, top, width, depth } of world) {
    if (kind === "tree") tree(x, z, top, width, true);
    if (kind === "rock") {
      shape(rock, 0x637075, x, top * 0.38, z, width * 0.53, top * 0.65, depth * 0.53);
      shape(rock, 0x53613e, x - width * 0.11, top * 0.79, z, width * 0.38, top * 0.2, depth * 0.35);
      shape(
        rock,
        0x47535b,
        x + width * 0.21,
        top * 0.27,
        z + depth * 0.18,
        width * 0.29,
        top * 0.45,
        depth * 0.31,
      );
    }
  }
  skirt.dispose();
  trunk.dispose();
  return [floor(), bake(), undergrowth(mode)];
}

function undergrowth(mode: Graphics) {
  const { shape, rock, bake } = batch();
  const random = randomSource(827);
  const blade = new T.ConeGeometry(1, 1, 3, 1, true);
  const pebble = new T.IcosahedronGeometry();
  for (let i = 0; i < 420; i++) {
    const z =
      (i % 2 ? 1 : -1) * (cabin.halfDepth + 0.2 + random() * (arena.halfSize - cabin.halfDepth));
    const x = trail(z) + random() * 2.9 - 1.45;
    const size = random() ** 3 * 0.42 + 0.045;
    shape(
      pebble,
      i % 5 ? 0xa5805c : 0x735946,
      x,
      -0.014,
      z,
      size,
      0.018 + random() * 0.022,
      size * 0.64,
      i,
    );
  }
  for (let i = 0; i < quality[mode].vegetation; i++) {
    const x = (random() * 2 - 1) * arena.halfSize,
      z = (random() * 2 - 1) * arena.halfSize;
    if (
      (Math.abs(x) < cabin.halfWidth + 0.2 && Math.abs(z) < cabin.halfDepth + 0.2) ||
      Math.abs(x - trail(z)) < 1.4
    )
      continue;
    const a = random() * 6.28,
      h = random() * 0.32 + 0.16;
    if (i % 31 === 0) {
      shape(pebble, 0xdfc79a, x, 0.08, z, 0.06, 0.11, 0.06);
      shape(rock, 0xc6582c, x, 0.17, z, 0.15, 0.075, 0.15);
    } else if (i % 7 === 0) {
      for (let j = 0; j < 6; j++) {
        const angle = a + j * 1.04;
        shape(
          blade,
          j % 2 ? 0x4a793a : 0x7d9940,
          x + 0.14 * Math.cos(angle),
          0.12,
          z - 0.14 * Math.sin(angle),
          0.12,
          h + 0.2,
          0.07,
          angle,
          -0.91,
        );
      }
    } else
      for (let j = -1; j <= 1; j++) {
        shape(
          blade,
          j === 0 ? 0x9ca74e : 0x668338,
          x + j * 0.08,
          h * 0.39,
          z,
          0.052,
          h,
          0.055,
          a,
          -j * 0.54,
        );
      }
  }
  blade.dispose();
  pebble.dispose();
  const plants = bake();
  plants.castShadow = false;
  return plants;
}
