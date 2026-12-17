import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

// Pre-sample the exported clips once. Each row stores a full palette of
// mesh-space skin matrices. Neighboring frames are interpolated on the GPU.
export async function crowd(variant, actors, scene) {
  const { scene: root, animations } = await new GLTFLoader().loadAsync("./" + variant + ".glb");
  const parts = [];
  root.traverse((o) => {
    if (o.isSkinnedMesh) parts.push(o);
  });
  const first = parts[0];
  const bones = first.skeleton.bones.length;
  const mixer = new T.AnimationMixer(root);
  const clips = {};
  const rows = [];
  const matrix = new T.Matrix4();
  for (const clip of animations) {
    const action = mixer.clipAction(clip).setLoop(T.LoopOnce, 1);
    action.clampWhenFinished = true;
    action.play();
    const frames = Math.round(clip.duration * 24);
    clips[clip.name] = { offset: rows.length, frames };
    for (let i = 0; i <= frames; ++i) {
      mixer.setTime((i * clip.duration) / frames);
      root.updateMatrixWorld(true);
      first.skeleton.update();
      const row = new Float32Array(16 * bones);
      for (let j = 0; j < bones; j++) {
        matrix
          .fromArray(first.skeleton.boneMatrices, 16 * j)
          .multiply(first.bindMatrix)
          .premultiply(first.bindMatrixInverse)
          .toArray(row, j * 16);
      }
      rows.push(row);
    }
    action.stop();
  }
  mixer.uncacheRoot(root);
  const data = new Float32Array(rows.length * 16 * bones);
  for (const [i, row] of rows.entries()) data.set(row, i * 16 * bones);
  const palette = new T.DataTexture(data, 4 * bones, rows.length, T.RGBAFormat, T.FloatType);
  palette.needsUpdate = true;
  const times = new T.InstancedBufferAttribute(new Float32Array(actors.length), 1);
  times.setUsage(T.DynamicDrawUsage);
  const groups = parts.map((part) => {
    const mat = part.material;
    mat.defines = { ...mat.defines, USE_SKINNING: 1 };
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.poseTable = { value: palette };
      shader.vertexShader = shader.vertexShader.replace(
        "#include <skinning_pars_vertex>",
        `
        uniform highp sampler2D poseTable;
        attribute float poseRow;
        const mat4 bindMatrix=mat4(1.0), bindMatrixInverse=mat4(1.0);
        vec4 columnAt(int x){
          int y=int(poseRow);
          return mix(texelFetch(poseTable,ivec2(x,y),0),
                     texelFetch(poseTable,ivec2(x,y+1),0),fract(poseRow));
        }
        mat4 getBoneMatrix(float i){
          int x=4*int(i);
          return mat4(columnAt(x),columnAt(x+1),columnAt(x+2),columnAt(x+3));
        }`,
      );
    };
    part.geometry.setAttribute("poseRow", times);
    const group = new T.InstancedMesh(part.geometry, mat, actors.length);
    group.frustumCulled = false;
    scene.add(group);
    return group;
  });
  const base = first.matrixWorld.clone();
  function update(seconds, clip = "Walk") {
    const { offset, frames } = clips[clip];
    for (let i = 0; i < actors.length; i++) {
      const a = actors[i];
      matrix
        .makeRotationY(Math.PI - a.yaw)
        .setPosition(a.x, 0, a.z)
        .multiply(base);
      for (const group of groups) group.setMatrixAt(i, matrix);
      times.setX(i, offset + ((seconds * 24 + i * 0.618034 * frames) % frames));
    }
    times.needsUpdate = true;
    for (const group of groups) group.instanceMatrix.needsUpdate = true;
  }
  return {
    update,
    palette,
    dispose() {
      palette.dispose();
      for (const p of parts) p.skeleton.dispose();
    },
  };
}
