import * as T from "three";
import type { GLTF } from "three/addons/loaders/GLTFLoader.js";
import { activeCaps } from "../../shared/enemies.ts";
import { comicEnabled } from "./comic.ts";
import { type Action, EnemyAssets, type Part, type Variant } from "./enemyAssets.ts";
import { infectedArt } from "./infectedArt.ts";
import { silhouette } from "./outline.ts";

export const corpseLimit = 12;
// Release Three's old WebGL binding before replacing a fixed-size attribute.
export function grow(mesh: T.InstancedMesh, capacity: number) {
  mesh.dispose();
  mesh.instanceMatrix = new T.InstancedBufferAttribute(
    new Float32Array(capacity * 16),
    16,
  ).setUsage(mesh.instanceMatrix.usage);
}

type Range = { offset: number; frames: number; duration: number };
export function sampleRow(range: Range, seconds: number, loop: boolean) {
  const time = Math.max(0, seconds) / range.duration;
  return range.offset + range.frames * (loop ? time % 1 : Math.min(1, time));
}

function bake(asset: GLTF, first: Part, limit: number) {
  const clips = {} as Record<Action, Range>;
  let rows = 0;
  for (const clip of asset.animations) {
    // Walker and Runner exports begin at frame one. Exclude the leading hold.
    const start = clip.tracks[0]?.times[0] ?? 0;
    const duration = clip.duration - start;
    const frames = Math.round(duration * 24);
    if (frames < 1) throw Error("Empty clip");
    clips[clip.name as Action] = { offset: rows, frames, duration };
    rows += frames + 1;
  }
  const bones = first.skeleton.bones.length;
  if (rows > limit || bones * 3 > limit) throw Error("Pose texture exceeds device limit");
  const data = new Float32Array(rows * bones * 12);
  const mixer = new T.AnimationMixer(asset.scene);
  const matrix = new T.Matrix4();
  for (const clip of asset.animations) {
    const action = mixer.clipAction(clip).setLoop(T.LoopOnce, 1);
    action.clampWhenFinished = true;
    action.play();
    const { frames, offset, duration } = clips[clip.name as Action];
    for (let i = 0; i <= frames; i++) {
      mixer.setTime(clip.duration - duration + (i * duration) / frames);
      asset.scene.updateMatrixWorld(true);
      first.skeleton.update();
      if (!first.skeleton.boneMatrices) throw Error("Missing joint matrices");
      for (let j = 0; j < bones; j++) {
        matrix
          .fromArray(first.skeleton.boneMatrices, j * 16)
          .multiply(first.bindMatrix)
          .premultiply(first.bindMatrixInverse)
          .transpose();
        // Affine transforms have an implicit last row (0,0,0,1).
        const p = ((offset + i) * bones + j) * 12;
        for (let k = 0; k < 12; k++) data[p + k] = matrix.elements[k] as number;
      }
    }
    action.stop();
  }
  mixer.uncacheRoot(asset.scene);
  const palette = new T.DataTexture(data, 3 * bones, rows, T.RGBAFormat, T.FloatType);
  palette.needsUpdate = true;
  return { clips, palette };
}

// The same vertex deformation is used by PBR, stencil mask and offset passes.
// Clamp the second row on the last key, including the final clip in the texture.
const skin = `
  uniform highp sampler2D poseTable;
  attribute vec4 skinIndex, skinWeight;
  mat4 bone(float index,float row){
    int x=int(index)*3, y=int(row);
    int next=min(y+1,textureSize(poseTable,0).y-1);
    mat4 m=mat4(0.);
    for(int k=0;k<3;k++){
      m[k]=mix(texelFetch(poseTable,ivec2(x+k,y),0),texelFetch(poseTable,ivec2(x+k,next),0),fract(row));
    }
    m[3].w=1.;
    return transpose(m);
  }
  mat4 poseAt(float row){
    mat4 m=skinWeight.x*bone(skinIndex.x,row);
    if(skinWeight.y>0.)m+=skinWeight.y*bone(skinIndex.y,row);
    if(skinWeight.z>0.)m+=skinWeight.z*bone(skinIndex.z,row);
    if(skinWeight.w>0.)m+=skinWeight.w*bone(skinIndex.w,row);
    return m;
  }
`;

function batch(
  key: Variant,
  scene: T.Scene,
  asset: GLTF,
  parts: Part[],
  limit: number,
  capacity: number,
) {
  const first = parts[0];
  if (!first) throw Error("Missing enemy geometry");
  asset.scene.updateMatrixWorld(true);
  const base = first.matrixWorld.clone();
  const { clips, palette } = bake(asset, first, limit);
  let poses = new T.InstancedBufferAttribute(new Float32Array(2 * capacity), 2).setUsage(
    T.DynamicDrawUsage,
  );
  const groups = parts.map(({ geometry, material }) => {
    geometry.setAttribute("poseFlash", poses);
    const cloth = comicEnabled() && /cotton|canvas|jersey/.test(material.name);
    const pattern = material.name.includes("jersey") ? 1 : key.endsWith("walker") ? 0 : 2;
    material.customProgramCacheKey = () => (cloth ? `crowd-cloth-${pattern}` : "crowd");
    material.onBeforeCompile = (shader) => {
      shader.uniforms.poseTable = { value: palette };
      shader.vertexShader =
        skin +
        `
        attribute vec2 poseFlash;
        varying float flash;
      ` +
        shader.vertexShader
          .replace(
            "#include <beginnormal_vertex>",
            `
        mat4 pose=poseAt(poseFlash.x);
        flash=poseFlash.y;
        vec3 objectNormal=mat3(pose)*normal;
        #ifdef USE_TANGENT
          vec3 objectTangent=mat3(pose)*tangent.xyz;
        #endif
      `,
          )
          .replace("#include <begin_vertex>", "vec3 transformed=(pose*vec4(position,1.)).xyz;");
      shader.fragmentShader =
        "varying float flash;\n" +
        shader.fragmentShader.replace(
          "#include <emissivemap_fragment>",
          `
        #include <emissivemap_fragment>
        totalEmissiveRadiance+=vec3(.65,.09,.06)*flash;
      `,
        );
      if (cloth) {
        shader.vertexShader =
          "varying vec3 cloth;\n" +
          shader.vertexShader.replace("void main() {", "void main() { cloth=position;");
        shader.fragmentShader =
          "varying vec3 cloth;\n" +
          shader.fragmentShader.replace(
            "#include <map_fragment>",
            `
          #include <map_fragment>
          vec2 uvInk=cloth.xy+vec2(cloth.z*.65,0.);
          vec2 lines=abs(fract(uvInk*9.)-.5);
          float seam=min(lines.x,lines.y);
          float plaid=.48+.25*step(.14,lines.x)+.27*step(.14,lines.y);
          plaid*=smoothstep(.01,.055,seam);
          float fade=1.-smoothstep(.15,.55,length(fwidth(uvInk*9.)));
          vec3 dye=vec3(.045,.076,.103);
          #if ${pattern} == 0
            if(cloth.y>.93 && cloth.y<1.6) dye=vec3(.62,.042,.026);
            else plaid=.88;
          #elif ${pattern} == 1
            dye=vec3(.045,.29,.34);
            plaid=mix(.85,1.8,step(.425,lines.y));
          #else
            dye=vec3(.23,.135,.068);
            plaid=.84;
          #endif
          diffuseColor.rgb=mix(diffuseColor.rgb,dye*(.5+diffuseColor.g)*mix(.76,plaid,fade),.89);
        `,
          );
      }
    };
    const mesh = new T.InstancedMesh(geometry, material, capacity);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.count = 0;
    scene.add(mesh);
    return mesh;
  });
  const matrix = new T.Matrix4();
  let outline: ReturnType<typeof silhouette> | undefined;
  const row = { value: 0 };
  let count = 0;
  return {
    clips,
    palette,
    expand(size: number) {
      if (size <= capacity) return;
      capacity = size;
      poses = new T.InstancedBufferAttribute(new Float32Array(2 * size), 2).setUsage(
        T.DynamicDrawUsage,
      );
      for (const group of groups) {
        grow(group, size);
        group.geometry.dispose();
        group.geometry.setAttribute("poseFlash", poses);
      }
    },
    count: () => count,
    bytes() {
      let geometry = 0;
      for (const group of groups) {
        geometry += group.geometry.index?.array.byteLength ?? 0;
        for (const a of Object.values(group.geometry.attributes))
          if (a !== poses) geometry += a.array.byteLength;
      }
      return {
        geometry,
        poses: palette.image.data?.byteLength ?? 0,
        instances: poses.array.byteLength + groups.length * capacity * 64,
      };
    },
    begin() {
      count = 0;
      outline?.hide();
    },
    add(
      x: number,
      z: number,
      yaw: number,
      action: Action,
      time: number,
      flash = 0,
      highlight = false,
    ) {
      if (count >= capacity) return;
      const sample = sampleRow(
        clips[action],
        time,
        action !== "Hit" && action !== "Attack" && action !== "Death",
      );
      poses.setXY(count, sample, flash);
      matrix
        .makeRotationY(Math.PI - yaw)
        .setPosition(x, 0, z)
        .multiply(base);
      for (const group of groups) group.setMatrixAt(count, matrix);
      if (highlight) {
        outline ??= silhouette(scene, groups, { skin, palette, row });
        row.value = sample;
        outline.show(groups, count);
      }
      count++;
    },
    end() {
      if (count) poses.needsUpdate = true;
      for (const group of groups) {
        group.count = count;
        group.visible = count > 0;
        if (count) group.instanceMatrix.needsUpdate = true;
      }
    },
    dispose() {
      outline?.dispose();
      palette.dispose();
      for (const group of groups) {
        group.removeFromParent();
        group.dispose();
        group.geometry.dispose();
        group.material.dispose();
      }
    },
  };
}

export function crowd(scene: T.Scene, renderer: T.WebGLRenderer, keys: readonly Variant[]) {
  let capacity = activeCaps.coop + corpseLimit;
  const assets = new EnemyAssets<ReturnType<typeof batch>>();
  const { maxTextureSize, maxVertexTextures, maxAttributes } = renderer.capabilities;
  const supported = maxTextureSize >= 512 && maxVertexTextures > 0 && maxAttributes >= 12;
  const ready = Promise.all(
    keys.map((key) =>
      assets.load(key, (asset, parts) => {
        if (!supported) throw Error("Insufficient WebGL resources");
        if (comicEnabled()) infectedArt(key, parts);
        return batch(key, scene, asset, parts, maxTextureSize, capacity);
      }),
    ),
  );
  return {
    ready,
    assets,
    expand(size: number) {
      capacity = size;
      for (const key of keys) assets.get(key)?.expand(size);
    },
    begin() {
      for (const key of keys) assets.get(key)?.begin();
    },
    end() {
      for (const key of keys) assets.get(key)?.end();
    },
    dispose() {
      assets.dispose();
    },
  };
}
