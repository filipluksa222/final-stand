import * as T from "three";

// Stamp the union of the five posed parts into stencil, then draw eight
// screen-space offsets outside that union. No scene copy or per-part seams.
export function silhouette(
  scene: T.Scene,
  body: T.BufferGeometry,
  legs: T.BufferGeometry,
  arms: T.BufferGeometry,
) {
  const mask = new T.MeshBasicMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    colorWrite: false,
    stencilWrite: true,
    stencilRef: 1,
    stencilZPass: T.ReplaceStencilOp,
  });
  const pixel = new T.Vector2();
  const edge = new T.ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    stencilWrite: true,
    stencilRef: 1,
    stencilFunc: T.NotEqualStencilFunc,
    uniforms: { offset: { value: pixel } },
    vertexShader: `
      uniform vec2 offset;
      void main(){
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.0);
        float a=float(gl_InstanceID%8)*0.7853981634;
        gl_Position.xy+=gl_Position.w*offset*vec2(cos(a),sin(a));
      }`,
    fragmentShader: "void main(){gl_FragColor=vec4(1.,0.38,0.16,1.);}",
  });
  const size = new T.Vector2();
  function layer(geometry: T.BufferGeometry, count: number) {
    const fill = new T.InstancedMesh(geometry, mask, count);
    const line = new T.InstancedMesh(geometry, edge, count * 8);
    fill.renderOrder = 90;
    line.renderOrder = 91;
    line.onBeforeRender = (renderer) => {
      renderer.getDrawingBufferSize(size);
      pixel.set(4 / size.x, 4 / size.y);
    };
    for (const mesh of [fill, line]) {
      mesh.frustumCulled = false;
      mesh.visible = false;
      scene.add(mesh);
    }
    return { fill, line };
  }
  const layers = [layer(body, 1), layer(legs, 2), layer(arms, 2)];
  const matrix = new T.Matrix4();
  return {
    show(torso: T.InstancedMesh, legs: T.InstancedMesh, arms: T.InstancedMesh) {
      // The sole live target precedes any fading corpses in the instance buffers.
      layers.forEach(({ fill, line }, index) => {
        const source = index === 0 ? torso : index === 1 ? legs : arms;
        fill.geometry = line.geometry = source.geometry;
        for (let i = 0; i < fill.count; i++) {
          source.getMatrixAt(i, matrix);
          fill.setMatrixAt(i, matrix);
          for (let j = 0; j < 8; j++) line.setMatrixAt(i * 8 + j, matrix);
        }
        fill.instanceMatrix.needsUpdate = line.instanceMatrix.needsUpdate = true;
        fill.visible = line.visible = true;
      });
    },
    hide() {
      for (const { fill, line } of layers) fill.visible = line.visible = false;
    },
    dispose() {
      for (const { fill, line } of layers) {
        scene.remove(fill, line);
        fill.dispose();
        line.dispose();
      }
      mask.dispose();
      edge.dispose();
    },
  };
}
