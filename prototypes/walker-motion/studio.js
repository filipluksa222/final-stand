import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

export async function studio() {
  const renderer = new T.WebGLRenderer({ antialias: true });
  renderer.setSize(960, 640);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const canvas = document.createElement("canvas");
  canvas.width = 960;
  canvas.height = 640;
  const ctx = canvas.getContext("2d");
  const scene = new T.Scene();
  scene.background = new T.Color(0x1b242e);
  scene.fog = new T.Fog(0x1b242e, 6, 12);
  const camera = new T.OrthographicCamera(-1.69, 1.69, 1.127, -1.127, 0.1, 30);
  camera.position.set(0, 1.65, 6);
  camera.lookAt(0, 0.94, 0);
  scene.add(new T.HemisphereLight(0xfffaf3, 0x8995ac, 1.7));
  function light(color, power, x, y, z, shadow = false) {
    const l = new T.DirectionalLight(color, power);
    l.position.set(x, y, z);
    l.castShadow = shadow;
    l.shadow.mapSize.set(1024, 1024);
    Object.assign(l.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2 });
    l.shadow.normalBias = 0.007;
    l.shadow.bias = -0.0002;
    scene.add(l);
  }
  light(0xffddbe, 3.2, -4, 5, 4, true);
  light(0xa6d7ff, 5, 2, 3, -4);
  light(0x91bde6, 0.94, 4, 1, 2);
  const floor = new T.Mesh(
    new T.PlaneGeometry(60, 60),
    new T.MeshStandardMaterial({ color: 0x36414c, roughness: 1 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const models = [];
  for (const [index, name] of ["ordinary", "elite"].entries()) {
    const asset = await new GLTFLoader().loadAsync("./" + name + ".glb");
    asset.scene.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.frustumCulled = false;
      }
    });
    const wrapper = new T.Group();
    wrapper.position.x = index === 0 ? -0.79 : 0.79;
    wrapper.add(asset.scene);
    scene.add(wrapper);
    const grid = new T.GridHelper(12, 24, 0x677587, 0x677587);
    grid.material.transparent = true;
    grid.material.opacity = 0.26;
    grid.position.y = 0.002;
    if (!index) scene.add(grid);
    const mixer = new T.AnimationMixer(asset.scene);
    const actions = Object.fromEntries(
      asset.animations.map((clip) => [clip.name, mixer.clipAction(clip)]),
    );
    models.push({ wrapper, mixer, actions, grid, index });
  }

  window.shot = (clip, frame, still = false) => {
    const speed = clip === "Walk" ? 1.8 : clip === "Run" ? 3 : 0;
    for (const { wrapper, mixer, actions, grid, index } of models) {
      mixer.stopAllAction();
      const action = actions[clip];
      action.reset().setLoop(T.LoopOnce, 1).play();
      action.clampWhenFinished = true;
      mixer.setTime(Math.min(frame / 24, action.getClip().duration));
      wrapper.rotation.y = still
        ? -0.38
        : speed
          ? -0.82
          : clip === "Death"
            ? -0.58
            : index === 0
              ? 0.35
              : -0.58;
      wrapper.position.x = (index === 0 ? -0.79 : 0.79) - (clip === "Death" ? 0.25 : 0);
      grid.visible = !!speed;
      grid.rotation.y = wrapper.rotation.y;
      const distance = ((frame / 24) * speed) % 0.5;
      grid.position.x = -Math.sin(wrapper.rotation.y) * distance;
      grid.position.z = -Math.cos(wrapper.rotation.y) * distance;
    }
    renderer.render(scene, camera);
    ctx.drawImage(renderer.domElement, 0, 0);
    ctx.fillStyle = "rgba(9,14,19,.84)";
    ctx.fillRect(0, 0, 960, 49);
    ctx.fillRect(0, 595, 960, 45);
    ctx.textAlign = "left";
    ctx.font = "bold 17px sans-serif";
    ctx.fillStyle = "#e9e9de";
    ctx.fillText("FINAL STAND   /   WALKER", 24, 31);
    ctx.textAlign = "right";
    ctx.fillStyle = "#f1af84";
    ctx.fillText(
      still ? "MODEL COMPARISON" : clip === "Hit" ? "HIT REACTION" : clip.toUpperCase(),
      936,
      31,
    );
    ctx.textAlign = "center";
    ctx.font = "bold 15px sans-serif";
    ctx.fillStyle = "#d4e0ea";
    ctx.fillText("ORDINARY", 256, 623);
    ctx.fillText("ELITE", 704, 623);
    return canvas.toDataURL(still ? "image/png" : "image/jpeg", 0.94).split(",")[1];
  };
}
