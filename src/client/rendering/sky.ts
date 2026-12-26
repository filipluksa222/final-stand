import * as T from "three";
import { config } from "../../shared/config.ts";
import { comicEnabled } from "./comic.ts";
import { type Graphics, quality } from "./quality.ts";

const ease = (t: number) => t * t * (3 - 2 * t);

// Only replicated active time drives the sky, including on the first frame after Continue.
export function daylight(ticks: number) {
  const seconds = (ticks / config.targetHz) % 900;
  const phase = seconds < 300 ? "day" : seconds < 420 ? "sunset" : seconds < 780 ? "night" : "dawn";
  const day =
    seconds < 300
      ? 1
      : seconds < 420
        ? 1 - ease((seconds - 300) / 120)
        : seconds < 780
          ? 0
          : ease((seconds - 780) / 120);
  return { phase, day, twilight: 4 * day * (1 - day), angle: (seconds * Math.PI) / 450 };
}

export function sky(scene: T.Scene, mode: Graphics) {
  const pixel = comicEnabled();
  const fog = new T.FogExp2(0, 0.03);
  scene.fog = fog;
  const sun = new T.DirectionalLight();
  const fill = new T.HemisphereLight();
  scene.add(sun, fill);
  const { shadow, distance } = quality[mode];
  sun.castShadow = !!shadow;
  sun.shadow.mapSize.set(shadow, shadow);
  Object.assign(sun.shadow.camera, {
    left: -distance,
    right: distance,
    top: distance,
    bottom: -distance,
    far: 120,
  });
  sun.shadow.normalBias = 0.035;
  sun.shadow.bias = -0.00025;
  sun.shadow.autoUpdate = false;
  const uniforms = {
    horizon: { value: fog.color },
    zenith: { value: new T.Color() },
    direction: { value: new T.Vector3() },
    disk: { value: new T.Color() },
  };
  const dome = new T.Mesh(
    new T.SphereGeometry(85, 32, 18),
    new T.ShaderMaterial({
      uniforms,
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `
      varying vec3 ray;
      void main(){
        ray = position;
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix)*position,1.);
      }`,
      fragmentShader: `
      varying vec3 ray;
      uniform vec3 horizon, zenith, direction, disk;
      void main(){
        vec3 n = normalize(ray);
        float dist = length(n-direction);
        vec3 sky = mix(horizon, zenith, smoothstep(0., .72, n.y));
        sky += disk * (.42*exp(-10.*dist)+1.-smoothstep(.043,.046,dist));
        gl_FragColor = vec4(sky,1.);
        #include <colorspace_fragment>
      }`,
    }),
  );
  dome.frustumCulled = false;
  scene.add(dome);
  const color = new T.Color();
  let lastShadow = -1;
  function update(ticks: number, blackout = false) {
    const { day, twilight, angle } = daylight(ticks);
    function mix(out: T.Color, night: number, noon: number, dusk: number) {
      out.setHex(night).lerp(color.setHex(noon), day).lerp(color.setHex(dusk), twilight);
    }
    mix(fog.color, pixel ? 0x295862 : 0x111f31, 0xb6d5d6, 0xf79869);
    fog.density = 0.043 - 0.016 * day;
    mix(uniforms.zenith.value, 0x030916, 0x418ec1, 0x483964);
    mix(uniforms.disk.value, 0x809bbd, 0xfff9d1, 0xffbd66);
    mix(sun.color, 0x85bcff, 0xffe6b2, 0xff8a4d);
    mix(fill.color, pixel ? 0xb3dedb : 0x8db6eb, 0xd2eeff, 0xffc7ba);
    mix(fill.groundColor, 0x6a728b, 0xb8a789, 0x987285);
    fill.intensity = pixel ? 1.24 + day * 0.43 : 0.16 + day * 1.51;
    sun.intensity = 0.29 + day * 2.14;
    if (blackout) {
      fill.intensity = sun.intensity = 0;
      fog.color.setHex(0x000001);
      uniforms.zenith.value.setHex(0);
      uniforms.disk.value.setHex(0);
    }
    sun.position
      .set(
        Math.cos(angle + 0.69),
        1.15 + 0.38 * Math.sin(angle) - 0.58 * twilight,
        Math.sin(angle + 0.69),
      )
      .normalize();
    uniforms.direction.value.copy(sun.position);
    sun.position.multiplyScalar(62);
    // Cache the static forest depth pass. Moving actors use contact shadows.
    const bucket = Math.floor(ticks / (config.targetHz * 3));
    if (lastShadow !== bucket) sun.shadow.needsUpdate = true;
    lastShadow = bucket;
  }
  update(0);
  return {
    update,
    dispose() {
      scene.remove(sun, fill, dome);
      scene.fog = null;
      dome.geometry.dispose();
      dome.material.dispose();
      sun.shadow.dispose();
    },
  };
}
